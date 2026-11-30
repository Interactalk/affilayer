import { createContext, useContext } from 'react'
import type { ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { DICT } from './i18n-dict'
import type { DictKey } from './i18n-dict'
import { COUNTRIES } from './geo-data'

export type Locale = 'en' | 'es' | 'pt' | 'fr' | 'de'

export const LOCALES: { code: Locale; label: string; short: string }[] = [
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'es', label: 'Español', short: 'ES' },
  { code: 'pt', label: 'Português', short: 'PT' },
  { code: 'fr', label: 'Français', short: 'FR' },
  { code: 'de', label: 'Deutsch', short: 'DE' },
]

/** Base public paths that exist in English, Spanish, Portuguese, French and German.
 *  Everything else on the public site is English-only for now.
 *  Geo country paths are derived from geo-data.ts, so every country
 *  page gets hreflang alternates — not just the featured ones. */
export const LOCALIZED_BASE_PATHS: string[] = [
  '/', '/affiliates', '/advertisers', '/how-it-works', '/geo', '/brand', '/blog', '/academy',
  ...COUNTRIES.map((c) => `/geo/${c.code}`),
]

/** Region codes for the geo pages whose Spanish copy is written for one
 *  country (Spain / Mexico / Argentina). Every other geo page uses
 *  generic Spanish, so its hreflang stays language-only ("es"). */
export const GEO_REGION_HREFLANG: Record<string, string> = {
  es: 'es-ES',
  mx: 'es-MX',
  ar: 'es-AR',
}

/** Locale from the first URL segment: /es/geo/us -> 'es', /pt -> 'pt', /fr -> 'fr', /de -> 'de', anything else -> 'en'. */
export function localeFromPath(pathname: string): Locale {
  const seg = pathname.split('/')[1]
  if (seg === 'es' || seg === 'pt' || seg === 'fr' || seg === 'de') return seg
  return 'en'
}

/** Strip the locale prefix: /es/geo/us -> /geo/us, /es -> /, /about -> /about. */
export function basePath(pathname: string): string {
  if (localeFromPath(pathname) === 'en') return pathname
  const rest = pathname.slice(3)
  return rest === '' ? '/' : rest
}

/** Prefix a base path for a locale: /affiliates + 'es' -> /es/affiliates, 'en' -> /affiliates; a page with no localised route (/pricing) stays English. */
export function localizePath(base: string, locale: Locale): string {
  if (locale === 'en') return base
  // Only prefix routes that exist in that locale (audit FM7: /es/pricing,
  // /es/offers, /es/blog/<slug> rendered "Page not found"). Anything
  // else links the English page.
  if (!LOCALIZED_BASE_PATHS.includes(base)) return base
  // The language roots are canonical with a trailing slash (/es/, /pt/),
  // matching the sitemap and the canonical tags.
  return base === '/' ? `/${locale}/` : `/${locale}${base}`
}

/** hreflang alternates for a base path. Localised pages get the full
 *  en/es/pt/fr/de set; English-only pages get a self-referencing English
 *  alternate, so every public page carries hreflang instead of none.
 *  Geo pages whose Spanish copy is written for one country (es/mx/ar) get
 *  the language-region code (es-ES / es-MX / es-AR) on the Spanish
 *  alternate; every other page keeps the language-only code. */
export function alternatesFor(base: string): { locale: string; href: string }[] {
  if (!LOCALIZED_BASE_PATHS.includes(base)) {
    return [{ locale: 'en', href: `https://affilayer.com${base}` }]
  }
  const geo = base.match(/^\/geo\/([a-z]{2})$/)
  const esCode = geo && GEO_REGION_HREFLANG[geo[1]] ? GEO_REGION_HREFLANG[geo[1]] : 'es'
  return (['en', 'es', 'pt', 'fr', 'de'] as Locale[]).map((l) => ({
    locale: l === 'es' ? esCode : l,
    href: `https://affilayer.com${localizePath(base, l)}`,
  }))
}

const LocaleContext = createContext<Locale>('en')

/** Derives the locale from the URL on every render, so the prerendered
 *  dump of /es/... renders Spanish, /pt/... Portuguese, /fr/... French and /de/... German. */
export function LocaleProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  return <LocaleContext.Provider value={localeFromPath(pathname)}>{children}</LocaleContext.Provider>
}

export function useLocale(): Locale {
  return useContext(LocaleContext)
}

/** Translation lookup with {var} interpolation; falls back to English,
 *  then to the key itself, so a missing translation never renders blank. */
export function useT() {
  const locale = useLocale()
  return (key: DictKey, vars?: Record<string, string>): string => {
    let s: string = DICT[locale][key] ?? DICT.en[key] ?? key
    if (vars) {
      for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, v)
    }
    return s
  }
}
