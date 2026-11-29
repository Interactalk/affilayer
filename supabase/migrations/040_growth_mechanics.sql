-- ============================================================================
-- AffiLayer — supabase/migrations/040_growth_mechanics.sql
--
-- Running-Plan Phase 4 — Growth mechanics (29 Nov 2026):
--   4.1 Referral programme (page + link + count; NO rate picked — the
--       rate is Sojib's call and no rate has been set).
--   4.2 Competitions (admin-defined, leaderboard from real conversions).
--   4.3 Traffic-source integrations (UI shell, ZERO integrations claimed).
--   4.4 Domains (registration flow + SSL status; activation owed — see §4).
--   4.5 Vertical landing pages — no schema change (copy + pages only).
--   4.6 KYC documents + role/financial-info permissions (minimal).
--
-- 4.1 design:
--   * affiliate_profiles gains referred_by_affiliate_id / referred_by_code /
--     referred_at — the attribution for a referred signup. It is SEPARATE
--     from parent_affiliate_id (migration 030: the TEAM link). A profile
--     can have both a referrer and a team head; neither overwrites the
--     other.
--   * The referral link is affilayer.com/register?ref=<affiliate code>.
--     Register reads ?ref= and passes referred_by_code in the signup
--     metadata; handle_new_user() (extended below, team tail untouched)
--     resolves the code to an approved affiliate and stamps the three
--     columns. An unknown code, a non-approved referrer, or a self
--     referral is ignored — signup still succeeds as a standalone
--     affiliate.
--   * referral_settings is a single row (id = 1) holding rate_bps, NULL
--     = UNSET. No rate has been set and none is picked here. The
--     affiliate-facing page must NEVER show a percentage: affiliates
--     read only a boolean via get_referral_rate_status() (rate_set),
--     and the earnings line stays hidden until the admin sets a rate.
--     Admins read/write the row (set_referral_rate RPC, NULL unsets).
--   * get_my_referrals() returns the caller's referred signups: signup
--     date + account status only — no email, no name. The count is the
--     rows returned.
--   * NO ledger rows are created by referrals in this migration. The
--     attribution above is the mechanics; referral commission entries
--     can only exist once a rate is set, and that payout step is a
--     future, explicitly approved job — never an automatic side effect.
--
-- 4.2 design:
--   * competitions: admin-defined rows (name, period, prize_description).
--     prize_description is admin-entered free text, stored as '' until
--     the admin types it — NEVER a pre-filled amount. status is
--     draft | active | ended. Affiliates see only active/ended rows.
--   * get_competition_leaderboard(p_competition_id) counts APPROVED,
--     non-held conversions inside the competition period, grouped by
--     affiliate, ranked. It returns affiliate_code + approved-result
--     count only — no names, no emails, no revenue (conversion payout
--     is the sale value on CPS, not the commission, so it must never
--     read as earnings). No competition defined = no rows = the tab
--     says so plainly.
--
-- 4.3 design:
--   * traffic_integrations: one row per affiliate-added integration
--     (free-text name + optional destination, status 'requested' by
--     default, last_export_at NULL = never exported). The table starts
--     EMPTY: no advertiser has asked for a specific integration, so no
--     provider is named, no logo, no row claims 'connected'. A row an
--     affiliate adds stays 'requested' — it records the ask, it does
--     not claim a live connection.
--
-- 4.4 design:
--   * tracking_domains: one row per affiliate-registered hostname
--     (status pending_dns | verifying | active | failed; ssl_status
--     not_issued | pending | active | failed, default not_issued).
--     Registration stores the hostname + a verification token and
--     shows the DNS step (CNAME to go.affilayer.com). That is what
--     ships in this phase.
--   * OWED, exact missing piece: activation. The tracking Worker is
--     path-based (no hostname check in handleRequest), so no Worker
--     code change is needed — but Cloudflare only dispatches a
--     hostname to the Worker when the hostname is bound to it. That
--     binding is Cloudflare for SaaS custom hostnames on the
--     affilayer.com zone (account-level setup, outside this repo),
--     plus DNS verification of the affiliate's CNAME. Until that is
--     set up, a registered domain stays pending_dns and its SSL
--     status stays not_issued — the UI says so instead of claiming
--     a working domain. set_tracking_domain_status is the admin-only
--     RPC that flips a domain to active once the binding is verified.
--
-- 4.6 design (minimal — the team has NOT grown: one super_admin):
--   * kyc_document_requests: an admin asks a publisher for a
--     supporting document (for On-Request campaigns). Admin-only
--     insert/status change; the publisher reads only their own rows
--     (what was asked, when, status). There is no upload in this
--     phase — the publisher sends the document through a support
--     ticket, and the page says so.
--   * staff_permissions: one row per staff profile, the single flag
--     can_view_financial_info. can_view_financial_info() returns
--     true for super_admin always; a network_manager only when the
--     row grants it; everyone else false. set_staff_financial_
--     permission() is admin-only and refuses super_admin targets
--     (their access is unconditional). With one super_admin and no
--     network_manager, this never gates anyone today — it is the
--     permission, ready for the day the team grows, not an
--     enterprise role system.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 4.1 Referrals — attribution columns on affiliate_profiles
-- ---------------------------------------------------------------------------
ALTER TABLE public.affiliate_profiles
  ADD COLUMN IF NOT EXISTS referred_by_affiliate_id uuid
    REFERENCES public.profiles (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS referred_by_code text,
  ADD COLUMN IF NOT EXISTS referred_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_affiliate_profiles_referred_by
  ON public.affiliate_profiles (referred_by_affiliate_id);

-- A referrer can never be the profile itself.
ALTER TABLE public.affiliate_profiles
  ADD CONSTRAINT affiliate_profiles_referrer_not_self
  CHECK (referred_by_affiliate_id IS NULL OR referred_by_affiliate_id <> profile_id);

COMMENT ON COLUMN public.affiliate_profiles.referred_by_affiliate_id IS
  'Phase 4.1: the affiliate whose referral link this signup came through (register?ref=<code>). Separate from parent_affiliate_id (team link, migration 030). Attribution only — no ledger rows are created by referrals.';

-- ---------------------------------------------------------------------------
-- 4.1 Referral rate setting — single row, NULL = UNSET (no rate picked)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.referral_settings (
  id          integer PRIMARY KEY DEFAULT 1,
  rate_bps    integer CHECK (rate_bps IS NULL OR (rate_bps >= 0 AND rate_bps <= 10000)),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  updated_by  uuid REFERENCES public.profiles (id) ON DELETE SET NULL
);

COMMENT ON TABLE public.referral_settings IS
  'Phase 4.1: the referral programme rate in basis points. NULL = UNSET — no rate has been set (Sojib''s call) and the affiliate page shows no percentage and no earnings line until an admin sets one.';

INSERT INTO public.referral_settings (id, rate_bps)
VALUES (1, NULL)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.referral_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS referral_settings_select_admin ON public.referral_settings;
CREATE POLICY referral_settings_select_admin ON public.referral_settings
  FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS referral_settings_update_admin ON public.referral_settings;
CREATE POLICY referral_settings_update_admin ON public.referral_settings
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Affiliates never read the number — only whether a rate is set.
CREATE OR REPLACE FUNCTION public.get_referral_rate_status()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT jsonb_build_object('rate_set', (rate_bps IS NOT NULL))
    FROM public.referral_settings WHERE id = 1;
$$;

-- Admin-only: set the rate (basis points, 0–10000) or NULL to unset it.
CREATE OR REPLACE FUNCTION public.set_referral_rate(p_rate_bps integer DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'set_referral_rate: only admins may set the referral rate';
  END IF;
  IF p_rate_bps IS NOT NULL AND (p_rate_bps < 0 OR p_rate_bps > 10000) THEN
    RAISE EXCEPTION 'set_referral_rate: rate must be between 0 and 10000 basis points';
  END IF;
  UPDATE public.referral_settings
     SET rate_bps = p_rate_bps, updated_at = now(), updated_by = auth.uid()
   WHERE id = 1;
  RETURN jsonb_build_object('rate_set', (p_rate_bps IS NOT NULL));
END;
$$;

-- The caller's referred signups: signup date + account status only.
-- No email, no name — the referrer counts signups, they do not see who.
CREATE OR REPLACE FUNCTION public.get_my_referrals()
RETURNS TABLE (referred_at timestamptz, signed_up_on timestamptz, account_status text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT ap.referred_at, p.created_at, p.status
    FROM public.affiliate_profiles ap
    JOIN public.profiles p ON p.id = ap.profile_id
   WHERE ap.referred_by_affiliate_id = auth.uid()
   ORDER BY ap.referred_at DESC NULLS LAST, p.created_at DESC;
$$;

-- ---------------------------------------------------------------------------
-- 4.1 handle_new_user() — referral tail (team tail untouched).
-- Rewritten in full from the live definition (migration 030 as applied):
-- the profiles INSERT and the team-invite block are verbatim; only the
-- referral block at the end is new. An unknown code, a non-approved
-- referrer, or a self referral is ignored — signup still succeeds.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_token  text;
  v_invite public.team_invites%ROWTYPE;
  v_ref_code text;
  v_referrer uuid;
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role, status, kyc_status)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NULL),
    'affiliate',
    'pending',
    'not_started'
  )
  ON CONFLICT (id) DO NOTHING;

  -- Team invite (migration 030): link the new affiliate to the inviter
  -- when the signup carried a valid, unexpired invite for this email.
  -- A bad/expired/mismatched token is ignored — signup still succeeds
  -- as a standalone affiliate.
  v_token := NULLIF(NEW.raw_user_meta_data ->> 'team_invite', '');
  IF v_token IS NOT NULL THEN
    SELECT * INTO v_invite
      FROM public.team_invites
     WHERE token = v_token
       AND lower(invited_email) = lower(NEW.email)
       AND status = 'pending'
       AND expires_at > now()
     ORDER BY created_at DESC
     LIMIT 1;
    IF FOUND AND EXISTS (
      SELECT 1
        FROM public.profiles p
        JOIN public.affiliate_profiles ap ON ap.profile_id = p.id
       WHERE p.id = v_invite.inviter_id
         AND p.role = 'affiliate'
         AND p.status = 'approved'
         AND ap.parent_affiliate_id IS NULL
    ) THEN
      UPDATE public.affiliate_profiles
         SET parent_affiliate_id = v_invite.inviter_id,
             parent_linked_at = now()
       WHERE profile_id = NEW.id;
      UPDATE public.team_invites
         SET status = 'accepted', accepted_at = now()
       WHERE id = v_invite.id;
    END IF;
  END IF;

  -- Referral (migration 040, Phase 4.1): link the new affiliate to the
  -- referrer when the signup carried ?ref=<affiliate code>. The code
  -- must belong to an approved affiliate who is not the new account
  -- itself. Anything else is ignored — signup still succeeds.
  v_ref_code := NULLIF(TRIM(NEW.raw_user_meta_data ->> 'referred_by_code'), '');
  IF v_ref_code IS NOT NULL THEN
    SELECT ap.profile_id INTO v_referrer
      FROM public.affiliate_profiles ap
      JOIN public.profiles p ON p.id = ap.profile_id
     WHERE ap.affiliate_code = v_ref_code
       AND p.role = 'affiliate'
       AND p.status = 'approved'
       AND ap.profile_id <> NEW.id
     LIMIT 1;
    IF v_referrer IS NOT NULL THEN
      UPDATE public.affiliate_profiles
         SET referred_by_affiliate_id = v_referrer,
             referred_by_code = v_ref_code,
             referred_at = now()
       WHERE profile_id = NEW.id
         AND referred_by_affiliate_id IS NULL;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 4.2 Competitions
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.competitions (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name              text NOT NULL,
  description       text NOT NULL DEFAULT '',
  starts_at         timestamptz NOT NULL,
  ends_at           timestamptz NOT NULL,
  prize_description text NOT NULL DEFAULT '',
  status            text NOT NULL DEFAULT 'draft'
                    CHECK (status IN ('draft', 'active', 'ended')),
  created_by        uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);

COMMENT ON TABLE public.competitions IS
  'Phase 4.2: admin-defined contests. prize_description is admin-entered free text, stored empty until the admin types it — never a pre-filled amount.';
COMMENT ON COLUMN public.competitions.prize_description IS
  'Admin-entered prize text only. No money prize is invented here: the field stays empty until an admin writes it.';

ALTER TABLE public.competitions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS competitions_select_public ON public.competitions;
CREATE POLICY competitions_select_public ON public.competitions
  FOR SELECT USING (public.is_admin() OR status IN ('active', 'ended'));

DROP POLICY IF EXISTS competitions_insert_admin ON public.competitions;
CREATE POLICY competitions_insert_admin ON public.competitions
  FOR INSERT WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS competitions_update_admin ON public.competitions;
CREATE POLICY competitions_update_admin ON public.competitions
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS competitions_delete_admin ON public.competitions;
CREATE POLICY competitions_delete_admin ON public.competitions
  FOR DELETE USING (public.is_admin());

-- Leaderboard from REAL conversions only: approved, non-held, inside
-- the competition period. Affiliate code + approved-result count only.
CREATE OR REPLACE FUNCTION public.get_competition_leaderboard(p_competition_id uuid)
RETURNS TABLE (rank bigint, affiliate_code text, approved_results bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH comp AS (
    SELECT starts_at, ends_at FROM public.competitions WHERE id = p_competition_id
  ),
  counted AS (
    SELECT ap.affiliate_code AS code, count(*)::bigint AS n
      FROM public.conversions c
      JOIN public.affiliate_profiles ap ON ap.profile_id = c.affiliate_id
      JOIN comp ON c.occurred_at >= comp.starts_at AND c.occurred_at < comp.ends_at
     WHERE c.status = 'approved'
       AND COALESCE(c.held, false) = false
       AND ap.affiliate_code IS NOT NULL
     GROUP BY ap.affiliate_code
  )
  SELECT row_number() OVER (ORDER BY n DESC, code ASC), code, n
    FROM counted
   ORDER BY n DESC, code ASC
   LIMIT 50;
$$;

-- ---------------------------------------------------------------------------
-- 4.3 Traffic-source integrations (shell — starts empty, stays honest)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.traffic_integrations (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id   uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  name           text NOT NULL,
  destination    text,
  status         text NOT NULL DEFAULT 'requested'
                 CHECK (status IN ('requested', 'connected', 'error')),
  last_export_at timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.traffic_integrations IS
  'Phase 4.3: UI shell. Starts empty — no advertiser has asked for a specific integration, so no provider is named and no row claims connected. A row an affiliate adds stays requested (it records the ask) until one is actually wired.';

ALTER TABLE public.traffic_integrations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS traffic_integrations_owner ON public.traffic_integrations;
CREATE POLICY traffic_integrations_owner ON public.traffic_integrations
  FOR ALL USING (public.is_admin() OR affiliate_id = auth.uid())
  WITH CHECK (public.is_admin() OR affiliate_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 4.4 Tracking domains (registration flow; activation owed — see header)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tracking_domains (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id       uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  hostname           text NOT NULL UNIQUE
                     CHECK (hostname = lower(hostname) AND hostname ~ '^[a-z0-9]([a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$'),
  status             text NOT NULL DEFAULT 'pending_dns'
                     CHECK (status IN ('pending_dns', 'verifying', 'active', 'failed')),
  ssl_status         text NOT NULL DEFAULT 'not_issued'
                     CHECK (ssl_status IN ('not_issued', 'pending', 'active', 'failed')),
  verification_token text NOT NULL DEFAULT encode(gen_random_bytes(16), 'hex'),
  created_at         timestamptz NOT NULL DEFAULT now(),
  verified_at        timestamptz
);

COMMENT ON TABLE public.tracking_domains IS
  'Phase 4.4: custom tracking domains. Registration + DNS instructions ship now; activation needs Cloudflare for SaaS custom hostnames on the affilayer.com zone (account-level, outside this repo) — until then a domain stays pending_dns with SSL not_issued. The tracking Worker is path-based, so no Worker code change is needed for activation.';

ALTER TABLE public.tracking_domains ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tracking_domains_owner ON public.tracking_domains;
CREATE POLICY tracking_domains_owner ON public.tracking_domains
  FOR ALL USING (public.is_admin() OR affiliate_id = auth.uid())
  WITH CHECK (public.is_admin() OR affiliate_id = auth.uid());

-- Admin-only: flip a domain's status once the hostname binding is
-- verified on the Cloudflare side. Sets verified_at on activation.
CREATE OR REPLACE FUNCTION public.set_tracking_domain_status(
  p_domain_id uuid, p_status text, p_ssl_status text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_row public.tracking_domains%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'set_tracking_domain_status: only admins may change a domain status';
  END IF;
  IF p_status NOT IN ('pending_dns', 'verifying', 'active', 'failed') THEN
    RAISE EXCEPTION 'set_tracking_domain_status: unknown status';
  END IF;
  IF p_ssl_status IS NOT NULL AND p_ssl_status NOT IN ('not_issued', 'pending', 'active', 'failed') THEN
    RAISE EXCEPTION 'set_tracking_domain_status: unknown SSL status';
  END IF;
  UPDATE public.tracking_domains
     SET status = p_status,
         ssl_status = COALESCE(p_ssl_status, ssl_status),
         verified_at = CASE WHEN p_status = 'active' THEN now() ELSE verified_at END
   WHERE id = p_domain_id
  RETURNING * INTO v_row;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'set_tracking_domain_status: domain not found';
  END IF;
  RETURN jsonb_build_object('status', v_row.status, 'ssl_status', v_row.ssl_status);
END;
$$;

-- ---------------------------------------------------------------------------
-- 4.6 KYC document requests (admin asks, publisher reads their own)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.kyc_document_requests (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id    uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  requested_by  uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  document_type text NOT NULL,
  note          text NOT NULL DEFAULT '',
  status        text NOT NULL DEFAULT 'requested'
                CHECK (status IN ('requested', 'submitted', 'approved', 'declined')),
  created_at    timestamptz NOT NULL DEFAULT now(),
  resolved_at   timestamptz,
  resolved_by   uuid REFERENCES public.profiles (id) ON DELETE SET NULL
);

COMMENT ON TABLE public.kyc_document_requests IS
  'Phase 4.6 (minimal): an admin requests a supporting document from a publisher (for On-Request campaigns). No upload in this phase — the publisher sends the document through a support ticket.';

ALTER TABLE public.kyc_document_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS kyc_document_requests_select ON public.kyc_document_requests;
CREATE POLICY kyc_document_requests_select ON public.kyc_document_requests
  FOR SELECT USING (public.is_admin() OR profile_id = auth.uid());

DROP POLICY IF EXISTS kyc_document_requests_insert_admin ON public.kyc_document_requests;
CREATE POLICY kyc_document_requests_insert_admin ON public.kyc_document_requests
  FOR INSERT WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS kyc_document_requests_update_admin ON public.kyc_document_requests;
CREATE POLICY kyc_document_requests_update_admin ON public.kyc_document_requests
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ---------------------------------------------------------------------------
-- 4.6 Financial-info permission (minimal — one super_admin today)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.staff_permissions (
  profile_id             uuid PRIMARY KEY REFERENCES public.profiles (id) ON DELETE CASCADE,
  can_view_financial_info boolean NOT NULL DEFAULT false,
  updated_at             timestamptz NOT NULL DEFAULT now(),
  updated_by             uuid REFERENCES public.profiles (id) ON DELETE SET NULL
);

COMMENT ON TABLE public.staff_permissions IS
  'Phase 4.6 (minimal): who on the team may see financial information. super_admin is unconditional (no row needed); a network_manager only when the row grants it. The team is one super_admin today, so this gates nobody yet.';

ALTER TABLE public.staff_permissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS staff_permissions_admin ON public.staff_permissions;
CREATE POLICY staff_permissions_admin ON public.staff_permissions
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE OR REPLACE FUNCTION public.can_view_financial_info()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN p.role = 'super_admin' THEN true
    WHEN p.role = 'network_manager' THEN COALESCE(sp.can_view_financial_info, false)
    ELSE false
  END
  FROM public.profiles p
  LEFT JOIN public.staff_permissions sp ON sp.profile_id = p.id
  WHERE p.id = auth.uid();
$$;

-- Admin-only: grant/revoke the financial-info flag for a staff member.
-- super_admin targets are refused — their access is unconditional.
CREATE OR REPLACE FUNCTION public.set_staff_financial_permission(
  p_profile_id uuid, p_allowed boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'set_staff_financial_permission: only admins may change staff permissions';
  END IF;
  SELECT role INTO v_role FROM public.profiles WHERE id = p_profile_id;
  IF v_role IS NULL THEN
    RAISE EXCEPTION 'set_staff_financial_permission: profile not found';
  END IF;
  IF v_role = 'super_admin' THEN
    RAISE EXCEPTION 'set_staff_financial_permission: a super_admin always sees financial information';
  END IF;
  IF v_role NOT IN ('network_manager') THEN
    RAISE EXCEPTION 'set_staff_financial_permission: only team staff (network_manager) can be granted this';
  END IF;
  INSERT INTO public.staff_permissions (profile_id, can_view_financial_info, updated_at, updated_by)
  VALUES (p_profile_id, p_allowed, now(), auth.uid())
  ON CONFLICT (profile_id) DO UPDATE
    SET can_view_financial_info = EXCLUDED.can_view_financial_info,
        updated_at = now(), updated_by = auth.uid();
  RETURN jsonb_build_object('profile_id', p_profile_id, 'can_view_financial_info', p_allowed);
END;
$$;
