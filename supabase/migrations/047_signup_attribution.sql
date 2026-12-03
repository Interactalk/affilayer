-- 047_signup_attribution.sql — UTM / landing-referrer capture at signup
-- (3 Dec 2026). Additive only: four nullable text columns on profiles,
-- and handle_new_user() extended to fill them from signup metadata
-- (first-touch values captured by the web app, lib/attribution.ts).
-- The function body is migration 045's, unchanged apart from the four
-- new INSERT columns. Existing rows keep NULLs; no backfill is
-- possible or attempted. Values are length-capped server-side, same
-- pattern as signup_details in 045.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS utm_source text,
  ADD COLUMN IF NOT EXISTS utm_medium text,
  ADD COLUMN IF NOT EXISTS utm_campaign text,
  ADD COLUMN IF NOT EXISTS landing_referrer text;
COMMENT ON COLUMN public.profiles.utm_source IS
  '047: first-touch utm_source at signup (NULL when unattributed).';
COMMENT ON COLUMN public.profiles.utm_medium IS
  '047: first-touch utm_medium at signup.';
COMMENT ON COLUMN public.profiles.utm_campaign IS
  '047: first-touch utm_campaign at signup.';
COMMENT ON COLUMN public.profiles.landing_referrer IS
  '047: external landing referrer (origin + path) at signup.';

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
  v_requested text;
  v_terms_at timestamptz;
BEGIN
  v_requested := CASE lower(COALESCE(NEW.raw_user_meta_data ->> 'role', ''))
                   WHEN 'advertiser' THEN 'advertiser' ELSE 'affiliate' END;
  BEGIN
    v_terms_at := NULLIF(NEW.raw_user_meta_data ->> 'terms_accepted_at', '')::timestamptz;
  EXCEPTION WHEN OTHERS THEN
    v_terms_at := NULL;
  END;
  IF v_terms_at IS NOT NULL THEN
    -- Never trust a client clock beyond the account creation time.
    v_terms_at := LEAST(v_terms_at, now());
  END IF;

  INSERT INTO public.profiles (id, email, full_name, role, status, kyc_status,
                               requested_role, signup_details, terms_accepted_at, terms_version,
                               utm_source, utm_medium, utm_campaign, landing_referrer)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NULL),
    'affiliate',
    'pending',
    'not_started',
    v_requested,
    jsonb_strip_nulls(jsonb_build_object(
      'company', NULLIF(left(NEW.raw_user_meta_data ->> 'company', 200), ''),
      'website', NULLIF(left(NEW.raw_user_meta_data ->> 'website', 300), ''),
      'country', NULLIF(left(NEW.raw_user_meta_data ->> 'country', 100), ''),
      'messenger', NULLIF(left(NEW.raw_user_meta_data ->> 'messenger', 50), ''),
      'messenger_id', NULLIF(left(NEW.raw_user_meta_data ->> 'messengerId', 200), ''),
      'traffic_source', NULLIF(left(NEW.raw_user_meta_data ->> 'traffic_source', 500), '')
    )),
    v_terms_at,
    NULLIF(left(NEW.raw_user_meta_data ->> 'terms_version', 40), ''),
    NULLIF(left(NEW.raw_user_meta_data ->> 'utm_source', 200), ''),
    NULLIF(left(NEW.raw_user_meta_data ->> 'utm_medium', 200), ''),
    NULLIF(left(NEW.raw_user_meta_data ->> 'utm_campaign', 200), ''),
    NULLIF(left(NEW.raw_user_meta_data ->> 'landing_referrer', 500), '')
  )
  ON CONFLICT (id) DO NOTHING;

  -- Team invite (migration 030) — unchanged.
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

  -- Referral (migration 040) — unchanged.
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

-- End of 047.
