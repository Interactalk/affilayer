-- ============================================================================
-- AffiLayer — supabase/migrations/034_support_presence_chat.sql
--
-- New-System Phase 1 — Live support presence (29 Nov 2026).
-- Items 1.1 / 1.2 / 1.5. Item 1.3 (Ticket -> Telegram bridge) is NOT
-- wired here: no AffiLayer support bot exists. The two Telegram bots
-- already connected to this workspace are Fredeem bots
-- (Fredeem_telegram_bot, FredeemBot) — they belong to other products
-- and their tokens cannot be copied into a Worker secret (surrogate
-- only). The bridge needs a dedicated AffiLayer bot token from
-- @BotFather plus the admin chat id; until then the two nullable
-- columns below stay NULL and telegram_bridge_enabled stays false.
-- Item 1.4 is NOT done: no response-time promise is published anywhere
-- (nothing is measured yet).
--
--  1. support_settings — single row (id = 1). The admin-controlled
--     availability flag the dashboard reads live. Default unavailable:
--     the dashboard must never show a green dot nobody set.
--     No support hours exist on record anywhere (checked 29 Nov 2026),
--     so there is deliberately NO hours column and no hours claim in
--     the UI — the toggle + offline state ship without one.
--  2. support_messages — the conversation inside a ticket. The
--     tickets table holds one description only, so a chat needs this.
--     sender is 'affiliate' | 'admin' | 'system'. Telegram replies
--     (1.3) will insert here as sender 'admin' once the bridge exists.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. support_settings
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.support_settings (
  id integer PRIMARY KEY,
  is_available boolean NOT NULL DEFAULT false,
  -- Item 1.3 hook points. NULL / false until a dedicated AffiLayer
  -- support bot token + admin chat id are provisioned by Sojib.
  telegram_bot_username text,
  telegram_admin_chat_id text,
  telegram_bridge_enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL
);

COMMENT ON TABLE public.support_settings IS
  'New-System Phase 1 (1.1): admin-controlled support availability. One row (id=1), default unavailable. No hours column: no support hours exist on record.';
COMMENT ON COLUMN public.support_settings.telegram_bot_username IS
  'Phase 1 item 1.3: dedicated AffiLayer support bot username, NULL until provisioned. Never a Fredeem bot.';
COMMENT ON COLUMN public.support_settings.telegram_admin_chat_id IS
  'Phase 1 item 1.3: Telegram chat id the bridge pings on a new ticket, NULL until provisioned.';

INSERT INTO public.support_settings (id, is_available)
VALUES (1, false)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.support_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS support_settings_select ON public.support_settings;
CREATE POLICY support_settings_select ON public.support_settings
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS support_settings_update_admin ON public.support_settings;
CREATE POLICY support_settings_update_admin ON public.support_settings
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ---------------------------------------------------------------------------
-- 2. support_messages
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.support_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.support_tickets (id) ON DELETE CASCADE,
  sender text NOT NULL CHECK (sender IN ('affiliate', 'admin', 'system')),
  body text NOT NULL CHECK (char_length(body) > 0 AND char_length(body) <= 4000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS support_messages_ticket_created_idx
  ON public.support_messages (ticket_id, created_at);

COMMENT ON TABLE public.support_messages IS
  'New-System Phase 1 (1.2): messages inside a support ticket — the in-app chat thread. support_tickets holds one description only.';

ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS support_messages_select ON public.support_messages;
CREATE POLICY support_messages_select ON public.support_messages
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.support_tickets t
      WHERE t.id = support_messages.ticket_id
        AND t.profile_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS support_messages_insert ON public.support_messages;
CREATE POLICY support_messages_insert ON public.support_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_admin()
    OR (
      sender = 'affiliate'
      AND EXISTS (
        SELECT 1 FROM public.support_tickets t
        WHERE t.id = support_messages.ticket_id
          AND t.profile_id = auth.uid()
      )
    )
  );
