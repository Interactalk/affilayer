// Signup attribution (3 Dec 2026): first-touch UTM parameters and the
// landing referrer, captured when a visitor arrives and passed through
// signup metadata so handle_new_user() (migration 047) can store them
// on the profile. Without this, no channel can be credited with a
// signup. Session-scoped only; nothing is sent anywhere until the
// visitor actually registers.
const KEY = 'affilayer_attribution'
const FIELDS = ['utm_source', 'utm_medium', 'utm_campaign'] as const

export type Attribution = Partial<Record<(typeof FIELDS)[number] | 'landing_referrer', string>>

function clean(value: string | null, max = 200): string | undefined {
  const v = value?.trim().slice(0, max)
  return v ? v : undefined
}

/** Referrer as origin + path only — never its query string. */
function cleanReferrer(): string | undefined {
  if (!document.referrer) return undefined
  try {
    const u = new URL(document.referrer)
    if (u.origin === window.location.origin) return undefined
    return clean(u.origin + u.pathname, 500)
  } catch {
    return undefined
  }
}

/** Record first-touch attribution for this session. Later page views
 *  in the same session never overwrite it. */
export function captureAttribution(): void {
  try {
    if (sessionStorage.getItem(KEY)) return
    const params = new URLSearchParams(window.location.search)
    const data: Attribution = {}
    for (const f of FIELDS) {
      const v = clean(params.get(f))
      if (v) data[f] = v
    }
    const ref = cleanReferrer()
    if (ref) data.landing_referrer = ref
    if (Object.keys(data).length) sessionStorage.setItem(KEY, JSON.stringify(data))
  } catch {
    // Storage unavailable (private mode etc.) — attribution is
    // best-effort and must never break the page.
  }
}

/** Attribution for the signup call: parameters on the register URL
 *  itself win over the stored first touch. */
export function readAttribution(searchParams: URLSearchParams): Attribution {
  let stored: Attribution = {}
  try {
    stored = JSON.parse(sessionStorage.getItem(KEY) ?? '{}') as Attribution
  } catch {
    stored = {}
  }
  const data: Attribution = { ...stored }
  for (const f of FIELDS) {
    const v = clean(searchParams.get(f))
    if (v) data[f] = v
  }
  if (!data.landing_referrer) {
    const ref = cleanReferrer()
    if (ref) data.landing_referrer = ref
  }
  return data
}
