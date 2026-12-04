import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { FAQ_GROUPS, HOME_FAQS, PAGE_FAQS, PAGE_FAQS_LOCALIZED, PRICING_FAQS } from './faq-data'
import { publishedPosts } from './blog-data'
import { COUNTRIES, SEO_GEO_CODES } from './geo-data'
import { DICT } from './i18n-dict'
import { localeFromPath, basePath, alternatesFor } from './i18n'
import type { Locale } from './i18n'
import { countryByCode } from './geo-data'
import { geoSeoByCode } from './geo-seo-data'
import { verticalBySlug } from './vertical-data'

const SITE_URL = 'https://affilayer.com'
const OG_IMAGE = `${SITE_URL}/og-image.png`

export type SeoMeta = {
  title: string
  description: string
  ogType?: 'website' | 'article'
  /** Per-page og:image / twitter:image; defaults to the site OG image. */
  ogImage?: string
  jsonLd?: Record<string, unknown> | Record<string, unknown>[]
  /** True for pages search engines must not index (app/auth routes, 404). */
  noindex?: boolean
}

const ORGANIZATION = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: 'AffiLayer',
  url: `${SITE_URL}/`,
  sameAs: [
    'https://www.youtube.com/@affilayer',
    'https://medium.com/@affilayer',
    'https://t.me/Affilayer',
  ],
  email: 'support@affilayer.com',
  description:
    'A global CPA affiliate network. Direct offers and SmartLink routing, with full-funnel tracking and an auditable commission ledger.',
  address: {
    '@type': 'PostalAddress',
    addressCountry: 'US',
    addressRegion: 'New Mexico',
  },
  logo: `${SITE_URL}/logo.svg`,
  image: OG_IMAGE,
  foundingDate: '2026-11-07',
  parentOrganization: { '@type': 'Organization', name: 'MarketSync Global LLC' },
  areaServed: 'Worldwide',
  knowsAbout: ['CPA marketing', 'CPL', 'CPS', 'CPC', 'affiliate marketing', 'SmartLink'],
  contactPoint: {
    '@type': 'ContactPoint',
    email: 'support@affilayer.com',
    contactType: 'customer support',
    availableLanguage: ['en', 'es', 'pt', 'fr', 'de'],
  },
}

const WEBSITE = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: 'AffiLayer',
  url: `${SITE_URL}/`,
  inLanguage: ['en', 'es', 'pt', 'fr', 'de'],
}

function webPage(path: string, name: string, description: string, lang: Locale = 'en') {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name,
    url: `${SITE_URL}${path}`,
    description,
    inLanguage: lang,
    isPartOf: { '@type': 'WebSite', name: 'AffiLayer', url: `${SITE_URL}/` },
  }
}

function breadcrumb(items: { name: string; path: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: it.name,
      item: `${SITE_URL}${it.path}`,
    })),
  }
}

const HOME_NAME: Record<Locale, string> = { en: 'Home', es: 'Inicio', pt: 'Início', fr: 'Accueil', de: 'Startseite' }

const FAQ_JSONLD = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: FAQ_GROUPS.flatMap((g) =>
    g.items.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  ),
}

function blogPostingJsonLd(slug: string) {
  const post = publishedPosts().find((p) => p.slug === slug)
  if (!post) return undefined
  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.description,
    datePublished: post.date,
    dateModified: post.updated ?? post.date,
    image: post.heroImage ? `${SITE_URL}${post.heroImage}` : OG_IMAGE,
    articleSection: post.category,
    inLanguage: 'en',
    author: { '@type': 'Organization', name: 'AffiLayer', url: `${SITE_URL}/` },
    publisher: { '@type': 'Organization', name: 'AffiLayer', url: `${SITE_URL}/` },
    mainEntityOfPage: `${SITE_URL}/blog/${slug}`,
  }
}

/** FAQPage JSON-LD from a visible Q&A list (single source with the page). */
function faqLd(items: { q: string; a: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  }
}

/** HowTo for /how-it-works. Steps match the visible steps exactly (same
 *  titles and text as the page). No totalTime — no honest duration exists. */
const HOWTO = {
  '@context': 'https://schema.org',
  '@type': 'HowTo',
  name: 'How AffiLayer works',
  description:
    'Create an account, get approved, publish or promote offers, track clicks, review conversions, and get paid — manual, admin-approved, paid weekly (some offers take up to a month), Net30 by default.',
  inLanguage: 'en',
  step: [
    { '@type': 'HowToStep', name: '1. Create an account', text: 'Register as an advertiser or an affiliate and complete onboarding: profile, traffic source, vertical, GEO, volume and payment profile.' },
    { '@type': 'HowToStep', name: '2. Get approved', text: 'Our team reviews every application. You can check your status on the approval page.' },
    { '@type': 'HowToStep', name: '3. Offers and links', text: 'Advertisers publish offers. Affiliates apply where required, then generate a tracking link — or use a SmartLink for mixed traffic.' },
    { '@type': 'HowToStep', name: '4. Clicks are tracked', text: 'A visitor clicking a tracking link is sent to the offer page. The click is counted as yours.' },
    { '@type': 'HowToStep', name: '5. Conversions are attributed', text: 'When a visitor buys or registers, the sale is linked to your link and recorded as pending.' },
    { '@type': 'HowToStep', name: '6. Review and payout', text: 'Conversions are approved, rejected or reversed by review. Approved commissions enter the ledger and become payable; payouts are manual and admin-approved, paid weekly, Net30 by default. VPN and software offers can take up to a month after they become payable.' },
  ],
}

/** ItemList of the indexable country pages (SEO_GEO_CODES), for /geo.
 *  The other country pages are noindex, so they are not advertised here. */
function geoItemListLd(locale: Locale) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: COUNTRIES.filter((c) => SEO_GEO_CODES.includes(c.code)).map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: c.name[locale],
      item: `${SITE_URL}${locale === 'en' ? '' : `/${locale}`}/geo/${c.code}`,
    })),
  }
}

/** Blog + ItemList of all posts, for /blog. */
function blogItemListLd() {
  const sorted = [...publishedPosts()].sort((a, b) => +new Date(b.date) - +new Date(a.date))
  return {
    '@context': 'https://schema.org',
    '@type': 'Blog',
    name: 'AffiLayer blog',
    url: `${SITE_URL}/blog`,
    blogPost: sorted.map((p, i) => ({
      '@type': 'BlogPosting',
      position: i + 1,
      headline: p.title,
      url: `${SITE_URL}/blog/${p.slug}`,
      datePublished: p.date,
    })),
  }
}

const BLOG_CATEGORY_NAMES: Record<string, string> = {
  'launch-notes': 'Launch Notes',
  'adtech-insights': 'AdTech Insights',
  guides: 'Guides',
  news: 'News',
}

const PAGES: Record<string, SeoMeta> = {
  '/': {
    title: 'AffiLayer — Global CPA Affiliate Network',
    description:
      'AffiLayer is a global CPA network. Direct offers and SmartLink routing, full-funnel tracking, and an auditable commission ledger.',
    jsonLd: [ORGANIZATION, WEBSITE, faqLd(HOME_FAQS)],
  },
  '/about': {
    title: 'About AffiLayer | Global CPA Affiliate Network',
    description:
      'AffiLayer is a global CPA affiliate network operated by MarketSync Global LLC, New Mexico, USA. Tracking you can audit, a ledger you can trust.',
    jsonLd: webPage('/about', 'About AffiLayer', 'About AffiLayer, a global CPA affiliate network.'),
  },
  '/advantages': {
    title: 'Why AffiLayer | Advantages of a Transparent CPA Network',
    description:
      'Auditable tracking, an append-only commission ledger, and approval flows on both sides. What AffiLayer does differently — and what it does not promise.',
    jsonLd: webPage('/advantages', 'What AffiLayer does differently', 'The advantages of AffiLayer: auditable tracking and an append-only commission ledger.'),
  },
  '/advertisers': {
    title: 'For Advertisers | Publish CPA Offers on AffiLayer',
    description:
      'Publish CPA, CPL, CPS or CPC offers with your own caps and traffic rules, approve affiliates, and pay only for conversions you have reviewed.',
    jsonLd: [webPage('/advertisers', 'For advertisers', 'Publish offers on AffiLayer and pay only for conversions you have reviewed.'), faqLd(PAGE_FAQS.advertisers)],
  },
  '/affiliates': {
    title: 'For Affiliates | Earn with CPA Offers & SmartLink',
    description:
      'Run direct CPA offers or send traffic through one SmartLink. Every click tracked, every conversion attributed, payouts from an auditable ledger.',
    jsonLd: [webPage('/affiliates', 'For affiliates', 'Earn on AffiLayer with direct CPA offers or one SmartLink.'), faqLd(PAGE_FAQS.affiliates)],
  },
  '/how-it-works': {
    title: 'How AffiLayer Works | From Signup to Payout',
    description:
      'Create an account, get approved, publish or promote offers, track clicks, review conversions, and get paid — manual, admin-approved, paid weekly (some offers take up to a month), Net30 by default.',
    jsonLd: [webPage('/how-it-works', 'How AffiLayer works', 'How AffiLayer works, from signup to payout.'), HOWTO, faqLd(PAGE_FAQS.how)],
  },
  '/faq': {
    title: 'FAQ | AffiLayer CPA Affiliate Network',
    description:
      'Straight answers about joining AffiLayer, running traffic, SmartLink, and getting paid. Manual admin-approved payouts, $50 minimum, paid weekly (some offers take up to a month), Net30 by default.',
    jsonLd: [webPage('/faq', 'Frequently asked questions', 'Frequently asked questions about AffiLayer.'), FAQ_JSONLD],
  },
  '/geo': {
    title: 'AffiLayer by Country | Global CPA Affiliate Network',
    description:
      'AffiLayer is open worldwide. Choose a country to see how affiliates and advertisers work with the network there.',
    jsonLd: [webPage('/geo', 'AffiLayer by country', 'AffiLayer by country: global CPA affiliate network.'), geoIndexFaqLd('en'), geoItemListLd('en')],
  },
  '/blog': {
    title: 'Blog | AffiLayer',
    description:
      'Launch notes and plain notes on affiliate marketing — what we built, what changed, and what we learned running the network.',
    jsonLd: [webPage('/blog', 'AffiLayer blog', 'Launch notes and plain notes on affiliate marketing.'), blogItemListLd()],
  },
  '/academy': {
    title: 'AffiLayer Academy | Learn affiliate marketing',
    description:
      'AffiLayer Academy: step-by-step guides for beginners, honest comparisons, learning paths and one playbook per country — free, open, and honest.',
    jsonLd: [
      webPage('/academy', 'AffiLayer Academy', 'AffiLayer Academy: step-by-step guides, learning paths and verticals for beginner affiliates.'),
      breadcrumb([
        { name: 'Home', path: '/' },
        { name: 'Academy', path: '/academy' },
      ]),
    ],
  },
  '/news': {
    title: 'News | AffiLayer',
    description:
      'AffiLayer news: product updates, offer launches, network milestones and policy changes — dated announcements, nothing else.',
    jsonLd: webPage('/news', 'AffiLayer news', 'AffiLayer news: product updates, offer launches and policy changes.'),
  },
  '/brand': {
    title: 'Brand | AffiLayer — Logos, Boilerplate & Press Kit',
    description:
      'The AffiLayer brand: open books, not big promises. Logos, boilerplate, brand rules and the press kit — plus the three principles.',
    jsonLd: webPage('/brand', 'AffiLayer brand', 'The AffiLayer brand: logos, boilerplate and press kit.'),
  },
  '/contact': {
    title: 'Contact AffiLayer | Support & Enquiries',
    description:
      'Questions about an offer, a payout, or running traffic? Email support@affilayer.com or send a message — our team replies to the email you give.',
    jsonLd: webPage('/contact', 'Contact AffiLayer', 'Contact AffiLayer support.'),
  },
  '/terms': {
    title: 'Terms of Service | AffiLayer',
    description:
      'AffiLayer Terms of Service. Operated by MarketSync Global LLC, New Mexico, USA. Tracking, commissions, payouts and prohibited traffic.',
    jsonLd: webPage('/terms', 'Terms of Service', 'AffiLayer Terms of Service.'),
  },
  '/privacy': {
    title: 'Privacy Policy | AffiLayer',
    description:
      'AffiLayer Privacy Policy. What data we collect, how we use it, and how to contact us. Operated by MarketSync Global LLC, New Mexico, USA.',
    jsonLd: webPage('/privacy', 'Privacy Policy', 'AffiLayer Privacy Policy.'),
  },
  '/partner': {
    title: 'Become a Partner | AffiLayer',
    description:
      'Partner with AffiLayer: bring your audience or your offers to a CPA network you can audit. Partnerships are agreed one by one and reviewed by hand.',
    jsonLd: webPage('/partner', 'Become an AffiLayer partner', 'Partner with AffiLayer: bring your audience or your offers to a network you can audit.'),
  },
  '/white-label': {
    title: 'White Label | Run Your Own Network on AffiLayer',
    description:
      'White-label AffiLayer: your brand on the front, our tracking engine underneath. Managed setup, arranged one by one — pricing agreed per setup.',
    jsonLd: webPage('/white-label', 'White label AffiLayer', 'White-label AffiLayer: your brand, our tracking engine, managed setup.'),
  },
  '/advertise': {
    title: 'Advertise with AffiLayer | Pay for Reviewed Conversions',
    description:
      'Advertise with AffiLayer: set your payout, caps and traffic rules, approve affiliates, and pay only for conversions you have reviewed.',
    jsonLd: webPage('/advertise', 'Advertise with AffiLayer', 'Advertise with AffiLayer and pay only for conversions you have reviewed.'),
  },
  '/pricing': {
    title: 'Pricing | AffiLayer — Free to Join, Pay for Reviewed Conversions',
    description:
      'AffiLayer pricing: free to join for affiliates and advertisers, no monthly fee — advertisers pay only for conversions they have reviewed. White-label pricing agreed per setup.',
    jsonLd: [webPage('/pricing', 'AffiLayer pricing', 'AffiLayer pricing: free to join, no monthly fee, advertisers pay only for conversions they have reviewed.'), faqLd(PRICING_FAQS)],
  },
  '/offers': {
    title: 'Live CPA Offers | AffiLayer — Real Rates, No Login Needed',
    description:
      'AffiLayer’s live offer catalogue: NordVPN, Surfshark, NordPass, Sucuri and NOWPayments, with the real affiliate rate on each. USDT or bank transfer payouts, $50 minimum, paid weekly (some offers take up to a month), Net-30.',
    jsonLd: webPage('/offers', 'AffiLayer live offers', 'AffiLayer’s live offer catalogue with the real affiliate rate on every offer.'),
  },
  '/trust': {
    title: 'Trust & Audits | AffiLayer — The CPA Network You Can Audit',
    description:
      'AffiLayer publishes its forensic audit trail, its append-only ledger rules and its reconciliation — including the open items. Latest published audit: 0 Critical, 1 High, 1 Medium, 3 Low.',
    jsonLd: webPage('/trust', 'Trust and audits', 'AffiLayer\u2019s published forensic audit trail, ledger rules and reconciliation.'),
  },
  '/verticals': {
    title: 'CPA Offers by Vertical | AffiLayer',
    description:
      'Featured AffiLayer vertical guides — VPN & Security, Crypto Payments and Web Security, 5 featured offers — with tips, allowed sources and answers. Full public catalogue: 117 offers.',
    jsonLd: webPage('/verticals', 'AffiLayer offers by vertical', 'AffiLayer offers by vertical, with tips, allowed sources and answers.'),
  },
}

function metaFor(pathname: string): SeoMeta {
  const locale = localeFromPath(pathname)
  const path = basePath(pathname)
  if (locale !== 'en') {
    const localized = LOCALIZED_SEO[path]?.[locale]
    if (localized) return localized
    const geo = geoCountryMeta(path, locale)
    if (geo) return geo
  }
  if (PAGES[path]) return PAGES[path]
  const geo = geoCountryMeta(path, locale)
  if (geo) return geo
  // Phase 4.5: /verticals/:slug — one page per served vertical, from
  // the same data file as the visible page, so markup and text cannot drift.
  const vert = path.match(/^\/verticals\/([\w-]+)$/)
  if (vert) {
    const v = verticalBySlug(vert[1])
    if (v) {
      const title = `${v.name} CPA Offers | AffiLayer`
      const description = `${v.name} offers on AffiLayer: ${v.tagline} ${v.liveOffers} live ${v.liveOffers === 1 ? 'offer' : 'offers'} today.`
      return {
        title,
        description,
        jsonLd: [
          webPage(path, `${v.name} offers`, description, locale),
          breadcrumb([{ name: 'Home', path: '/' }, { name: 'Verticals', path: '/verticals' }, { name: v.name, path }]),
        ],
      }
    }
  }
  const cat = path.match(/^\/blog\/category\/([\w-]+)$/)
  if (cat && BLOG_CATEGORY_NAMES[cat[1]]) {
    const name = BLOG_CATEGORY_NAMES[cat[1]]
    return {
      title: `${name} | AffiLayer Blog`,
      description: `AffiLayer blog posts in ${name} — launch notes and plain notes on affiliate marketing.`,
      jsonLd: [webPage(path, `${name} — AffiLayer blog`, `AffiLayer blog posts in ${name}.`), breadcrumb([{ name: 'Home', path: '/' }, { name: 'Blog', path: '/blog' }, { name, path }])],
    }
  }
  const blog = path.match(/^\/blog\/([\w-]+)$/)
  if (blog) {
    const post = publishedPosts().find((p) => p.slug === blog[1])
    if (post) {
      const posting = blogPostingJsonLd(post.slug)
      if (!posting) return PAGES['/blog']
      return {
        title: `${post.title} | AffiLayer Blog`,
        description: post.description,
        ogType: 'article',
        ogImage: post.heroImage ? `${SITE_URL}${post.heroImage}` : undefined,
        jsonLd: [
          posting,
          breadcrumb([
            { name: 'Home', path: '/' },
            { name: 'Blog', path: '/blog' },
            { name: post.title, path: `/blog/${post.slug}` },
          ]),
        ],
      }
    }
  }
  // App and auth routes are not public pages: never indexed. Auth routes
  // get their own title (matching their H1) instead of the homepage title.
  const AUTH_TITLES: Record<string, string> = {
    '/login': 'Log in | AffiLayer',
    '/register': 'Create an account | AffiLayer',
    '/onboarding': 'Onboarding | AffiLayer',
    '/pending': 'Approval status | AffiLayer',
    '/forgot-password': 'Forgot password | AffiLayer',
    '/reset-password': 'Set a new password | AffiLayer',
  }
  if (
    path === '/app' ||
    path.startsWith('/app/') ||
    path in AUTH_TITLES
  ) {
    return {
      title: AUTH_TITLES[path] ?? 'AffiLayer — Global CPA Affiliate Network',
      description:
        'AffiLayer is a global CPA network. Direct offers and SmartLink routing, full-funnel tracking, and an auditable commission ledger.',
      noindex: true,
    }
  }
  // Anything else unmatched is a real 404: its own title, never indexed.
  return {
    title: 'Page not found | AffiLayer',
    description:
      'This page does not exist on affilayer.com. Go back to the AffiLayer home page or use the navigation to find what you were looking for.',
    noindex: true,
  }
}

/** Spanish / Portuguese / French / German titles and descriptions for the localised pages.
 *  English comes from PAGES above; geo country pages are generated. */
const LOCALIZED_SEO: Record<string, Partial<Record<'es' | 'pt' | 'fr' | 'de', SeoMeta>>> = {
  '/': {
    es: {
      title: 'AffiLayer — Red global de afiliados CPA',
      description:
        'AffiLayer es una red CPA global. Ofertas directas y enrutamiento SmartLink, seguimiento completo y un libro contable de comisiones auditable.',
      jsonLd: [ORGANIZATION, WEBSITE],
    },
    fr: {
      title: 'AffiLayer — Réseau mondial d’affiliation CPA',
      description:
        'AffiLayer est un réseau CPA mondial. Offres directes et routage SmartLink, suivi complet et registre des commissions vérifiable.',
      jsonLd: [ORGANIZATION, WEBSITE],
    },
    de: {
      title: 'AffiLayer — Globales CPA-Affiliate-Netzwerk',
      description:
        'AffiLayer ist ein globales CPA-Netzwerk. Direktangebote und SmartLink-Routing, vollständiges Tracking und ein prüfbares Provisionsbuch.',
      jsonLd: [ORGANIZATION, WEBSITE],
    },
    pt: {
      title: 'AffiLayer — Rede global de afiliados CPA',
      description:
        'A AffiLayer é uma rede CPA global. Ofertas diretas e roteamento SmartLink, rastreamento completo e um livro-razão de comissões auditável.',
      jsonLd: [ORGANIZATION, WEBSITE],
    },
  },
  '/affiliates': {
    es: {
      title: 'Para afiliados | Gana con ofertas CPA y SmartLink',
      description:
        'Promociona ofertas CPA directas o envía tráfico por un solo SmartLink. Cada clic registrado, cada conversión atribuida y pagos desde un libro contable auditable.',
      jsonLd: [webPage('/es/affiliates', 'Para afiliados', 'Gana en AffiLayer con ofertas CPA directas o un SmartLink.', 'es'), faqLd(PAGE_FAQS_LOCALIZED.es.affiliates)],
    },
    fr: {
      title: 'Pour les affiliés | Gagnez avec les offres CPA et SmartLink',
      description:
        'Promouvez des offres CPA directes ou envoyez votre trafic via un seul SmartLink. Chaque clic enregistré, chaque conversion attribuée, et des paiements issus d’un registre vérifiable.',
      jsonLd: [webPage('/fr/affiliates', 'Pour les affiliés', 'Gagnez sur AffiLayer avec des offres CPA directes ou un SmartLink.', 'fr'), faqLd(PAGE_FAQS_LOCALIZED.fr.affiliates)],
    },
    de: {
      title: 'Für Affiliates | Mit CPA-Angeboten & SmartLink verdienen',
      description:
        'Bewerben Sie direkte CPA-Angebote oder leiten Sie Ihren Traffic über einen einzigen SmartLink. Jeder Klick erfasst, jede Conversion zugeordnet, und Auszahlungen aus einem prüfbaren Provisionsbuch.',
      jsonLd: [webPage('/de/affiliates', 'Für Affiliates', 'Verdienen Sie bei AffiLayer mit direkten CPA-Angeboten oder einem SmartLink.', 'de'), faqLd(PAGE_FAQS_LOCALIZED.de.affiliates)],
    },
    pt: {
      title: 'Para afiliados | Ganhe com ofertas de CPA e SmartLink',
      description:
        'Promova ofertas de CPA diretas ou envie tráfego por um único SmartLink. Cada clique registrado, cada conversão atribuída e pagamentos a partir de um livro-razão auditável.',
      jsonLd: [webPage('/pt/affiliates', 'Para afiliados', 'Ganhe na AffiLayer com ofertas de CPA diretas ou um SmartLink.', 'pt'), faqLd(PAGE_FAQS_LOCALIZED.pt.affiliates)],
    },
  },
  '/advertisers': {
    es: {
      title: 'Para anunciantes | Publica ofertas CPA en AffiLayer',
      description:
        'Publica ofertas CPA, CPL, CPS o CPC con tus propios límites y reglas de tráfico, aprueba afiliados y paga solo por conversiones revisadas.',
      jsonLd: [webPage('/es/advertisers', 'Para anunciantes', 'Publica ofertas en AffiLayer y paga solo por conversiones revisadas.', 'es'), faqLd(PAGE_FAQS_LOCALIZED.es.advertisers)],
    },
    fr: {
      title: 'Pour les annonceurs | Publiez des offres CPA sur AffiLayer',
      description:
        'Publiez des offres CPA, CPL, CPS ou CPC avec vos propres plafonds et règles de trafic, approuvez les affiliés et payez uniquement les conversions examinées.',
      jsonLd: [webPage('/fr/advertisers', 'Pour les annonceurs', 'Publiez des offres sur AffiLayer et payez uniquement les conversions examinées.', 'fr'), faqLd(PAGE_FAQS_LOCALIZED.fr.advertisers)],
    },
    de: {
      title: 'Für Werbetreibende | CPA-Angebote auf AffiLayer veröffentlichen',
      description:
        'Veröffentlichen Sie CPA-, CPL-, CPS- oder CPC-Angebote mit eigenen Caps und Traffic-Regeln, genehmigen Sie Affiliates und zahlen Sie nur für geprüfte Conversions.',
      jsonLd: [webPage('/de/advertisers', 'Für Werbetreibende', 'Veröffentlichen Sie Angebote auf AffiLayer und zahlen Sie nur für geprüfte Conversions.', 'de'), faqLd(PAGE_FAQS_LOCALIZED.de.advertisers)],
    },
    pt: {
      title: 'Para anunciantes | Publique ofertas de CPA na AffiLayer',
      description:
        'Publique ofertas de CPA, CPL, CPS ou CPC com seus próprios limites e regras de tráfego, aprove afiliados e pague apenas por conversões revisadas.',
      jsonLd: [webPage('/pt/advertisers', 'Para anunciantes', 'Publique ofertas na AffiLayer e pague apenas por conversões revisadas.', 'pt'), faqLd(PAGE_FAQS_LOCALIZED.pt.advertisers)],
    },
  },
  '/how-it-works': {
    es: {
      title: 'Cómo funciona AffiLayer | Del registro al pago',
      description:
        'Crea una cuenta, obtén la aprobación, publica o promociona ofertas, sigue los clics, revisa las conversiones y cobra: manual, aprobado por un administrador, pago semanal (algunas ofertas tardan hasta un mes), Net30 por defecto.',
      jsonLd: [webPage('/es/how-it-works', 'Cómo funciona AffiLayer', 'Cómo funciona AffiLayer, del registro al pago.', 'es'), faqLd(PAGE_FAQS_LOCALIZED.es.how)],
    },
    fr: {
      title: 'Comment fonctionne AffiLayer | De l’inscription au paiement',
      description:
        'Créez un compte, obtenez l’approbation, publiez ou promouvez des offres, suivez les clics, examinez les conversions et soyez payé : manuel, approuvé par un administrateur, paiement hebdomadaire (certaines offres prennent jusqu’à un mois), Net30 par défaut.',
      jsonLd: [webPage('/fr/how-it-works', 'Comment fonctionne AffiLayer', 'Comment fonctionne AffiLayer, de l’inscription au paiement.', 'fr'), faqLd(PAGE_FAQS_LOCALIZED.fr.how)],
    },
    de: {
      title: 'So funktioniert AffiLayer | Von der Anmeldung bis zur Auszahlung',
      description:
        'Erstellen Sie ein Konto, erhalten Sie die Genehmigung, veröffentlichen oder bewerben Sie Angebote, verfolgen Sie Klicks, prüfen Sie Conversions und lassen Sie sich auszahlen: manuell, von einem Administrator genehmigt, wöchentliche Auszahlung (manche Angebote dauern bis zu einem Monat), standardmäßig Net30.',
      jsonLd: [webPage('/de/how-it-works', 'So funktioniert AffiLayer', 'So funktioniert AffiLayer, von der Anmeldung bis zur Auszahlung.', 'de'), faqLd(PAGE_FAQS_LOCALIZED.de.how)],
    },
    pt: {
      title: 'Como funciona a AffiLayer | Do cadastro ao pagamento',
      description:
        'Crie uma conta, obtenha aprovação, publique ou promova ofertas, acompanhe os cliques, revise as conversões e receba: manual, aprovado por um administrador, pagamento semanal (algumas ofertas levam até um mês), Net30 por padrão.',
      jsonLd: [webPage('/pt/how-it-works', 'Como funciona a AffiLayer', 'Como funciona a AffiLayer, do cadastro ao pagamento.', 'pt'), faqLd(PAGE_FAQS_LOCALIZED.pt.how)],
    },
  },
  '/geo': {
    es: {
      title: 'AffiLayer por país | Red global de afiliados CPA',
      description:
        'AffiLayer está abierta en todo el mundo. Elige un país y descubre cómo trabajan afiliados y anunciantes con la red allí.',
      jsonLd: [webPage('/es/geo', 'AffiLayer por país', 'AffiLayer por país: red global de afiliados CPA.', 'es'), geoIndexFaqLd('es'), geoItemListLd('es')],
    },
    fr: {
      title: 'AffiLayer par pays | Réseau mondial d’affiliation CPA',
      description:
        'AffiLayer est ouvert dans le monde entier. Choisissez un pays pour découvrir comment les affiliés et les annonceurs travaillent avec le réseau sur place.',
      jsonLd: [webPage('/fr/geo', 'AffiLayer par pays', 'AffiLayer par pays : réseau mondial d’affiliation CPA.', 'fr'), geoIndexFaqLd('fr'), geoItemListLd('fr')],
    },
    de: {
      title: 'AffiLayer nach Land | Globales CPA-Affiliate-Netzwerk',
      description:
        'AffiLayer ist weltweit offen. Wählen Sie ein Land und erfahren Sie, wie Affiliates und Werbetreibende dort mit dem Netzwerk arbeiten.',
      jsonLd: [webPage('/de/geo', 'AffiLayer nach Land', 'AffiLayer nach Land: globales CPA-Affiliate-Netzwerk.', 'de'), geoIndexFaqLd('de'), geoItemListLd('de')],
    },
    pt: {
      title: 'AffiLayer por país | Rede global de afiliados CPA',
      description:
        'A AffiLayer está aberta no mundo todo. Escolha um país e descubra como afiliados e anunciantes trabalham com a rede lá.',
      jsonLd: [webPage('/pt/geo', 'AffiLayer por país', 'AffiLayer por país: rede global de afiliados CPA.', 'pt'), geoIndexFaqLd('pt'), geoItemListLd('pt')],
    },
  },
  '/brand': {
    es: {
      title: 'Marca | AffiLayer — Logotipos, texto estándar y kit de prensa',
      description:
        'La marca AffiLayer: libros abiertos, no grandes promesas. Logotipos, texto estándar, reglas de marca y el kit de prensa.',
      jsonLd: webPage('/es/brand', 'Marca AffiLayer', 'La marca AffiLayer: logotipos, texto estándar y kit de prensa.', 'es'),
    },
    fr: {
      title: 'Marque | AffiLayer — Logos, texte standard et kit de presse',
      description:
        'La marque AffiLayer : des livres ouverts, pas de grandes promesses. Logos, texte standard, règles de marque et kit de presse.',
      jsonLd: webPage('/fr/brand', 'Marque AffiLayer', 'La marque AffiLayer : logos, texte standard et kit de presse.', 'fr'),
    },
    de: {
      title: 'Marke | AffiLayer — Logos, Boilerplate & Pressekit',
      description:
        'Die Marke AffiLayer: offene Bücher, keine großen Versprechen. Logos, Boilerplate, Markenregeln und das Pressekit.',
      jsonLd: webPage('/de/brand', 'Marke AffiLayer', 'Die Marke AffiLayer: Logos, Boilerplate und Pressekit.', 'de'),
    },
    pt: {
      title: 'Marca | AffiLayer — Logotipos, texto padrão e kit de imprensa',
      description:
        'A marca AffiLayer: livros abertos, não grandes promessas. Logotipos, texto padrão, regras de marca e o kit de imprensa.',
      jsonLd: webPage('/pt/brand', 'Marca AffiLayer', 'A marca AffiLayer: logotipos, texto padrão e kit de imprensa.', 'pt'),
    },
  },
  '/blog': {
    es: {
      title: 'Blog | AffiLayer',
      description:
        'Notas de lanzamiento y notas sencillas sobre marketing de afiliados — lo que construimos, lo que cambió y lo que aprendimos.',
      jsonLd: [webPage('/es/blog', 'Blog AffiLayer', 'Notas de lanzamiento y notas sobre marketing de afiliados.', 'es'), blogItemListLd()],
    },
    fr: {
      title: 'Blog | AffiLayer',
      description:
        'Notes de lancement et notes simples sur le marketing d’affiliation — ce que nous avons construit, ce qui a changé et ce que nous avons appris.',
      jsonLd: [webPage('/fr/blog', 'Blog AffiLayer', 'Notes de lancement et notes sur le marketing d’affiliation.', 'fr'), blogItemListLd()],
    },
    de: {
      title: 'Blog | AffiLayer',
      description:
        'Launch-Notizen und einfache Notizen zum Affiliate-Marketing — was wir gebaut haben, was sich geändert hat und was wir beim Betrieb des Netzwerks gelernt haben.',
      jsonLd: [webPage('/de/blog', 'AffiLayer-Blog', 'Launch-Notizen und Notizen zum Affiliate-Marketing.', 'de'), blogItemListLd()],
    },
    pt: {
      title: 'Blog | AffiLayer',
      description:
        'Notas de lançamento e notas simples sobre marketing de afiliados — o que construímos, o que mudou e o que aprendemos.',
      jsonLd: [webPage('/pt/blog', 'Blog AffiLayer', 'Notas de lançamento e notas sobre marketing de afiliados.', 'pt'), blogItemListLd()],
    },
  },
}

/** FAQPage JSON-LD for the /geo index, from the translated geo FAQ. */
function geoIndexFaqLd(locale: Locale) {
  const d = DICT[locale]
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [1, 2, 3, 4].map((n) => ({
      '@type': 'Question',
      name: d[`geo.faq.${n}.q` as `geo.faq.${1 | 2 | 3 | 4}.q`],
      acceptedAnswer: {
        '@type': 'Answer',
        text: d[`geo.faq.${n}.a` as `geo.faq.${1 | 2 | 3 | 4}.a`],
      },
    })),
  }
}

/** Meta + JSON-LD for /geo/:country in any locale. Titles and descriptions
 *  are templated per locale; FAQPage comes from the translated Q&A templates. */
function geoCountryMeta(path: string, locale: Locale): SeoMeta | null {
  const m = path.match(/^\/geo\/([a-z]{2})$/)
  if (!m) return null
  const country = countryByCode(m[1])
  if (!country) return null
  const name = country.name[locale]
  const localizedPath = locale === 'en' ? path : `/${locale}${path}`
  const titles: Record<Locale, string> = {
    en: `CPA Affiliate Network in ${name} | AffiLayer`,
    es: `Red de afiliados CPA en ${name} | AffiLayer`,
    pt: `Rede de afiliados CPA em ${name} | AffiLayer`,
    fr: `Réseau d’affiliation CPA en ${name} | AffiLayer`,
    de: `CPA-Affiliate-Netzwerk in ${name} | AffiLayer`,
  }
  const descs: Record<Locale, string> = {
    en: `Run CPA offers in ${name} with AffiLayer: full-funnel tracking, an auditable commission ledger and manual weekly payouts, Net-30 (some offers take up to a month).`,
    es: `Promociona ofertas CPA en ${name} con AffiLayer: seguimiento completo, libro contable auditable y pagos manuales semanales, Net30 (algunas ofertas tardan hasta un mes).`,
    pt: `Promova ofertas de CPA em ${name} com a AffiLayer: rastreamento completo, livro-razão auditável e pagamentos manuais semanais, Net30 (algumas ofertas levam até um mês).`,
    fr: `Diffusez des offres CPA en ${name} avec AffiLayer : suivi complet, registre des commissions vérifiable et paiements manuels hebdomadaires, Net-30 (certaines offres prennent jusqu’à un mois).`,
    de: `Schalten Sie CPA-Angebote in ${name} mit AffiLayer: vollständiges Tracking, ein prüfbares Provisionsbuch und manuelle wöchentliche Auszahlungen, Net-30 (manche Angebote dauern bis zu einem Monat).`,
  }
  const d = DICT[locale]
  /** Spanish Finance pages (es/mx/ar) take their title, description and
   *  FAQPage from the SEO data file — single source with the visible page,
   *  so markup and text can never drift apart. */
  const seo = locale === 'es' ? geoSeoByCode(m[1]) : undefined
  const faqLd = seo
    ? {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: seo.faq.map((item) => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: { '@type': 'Answer', text: item.a },
        })),
      }
    : {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: [1, 2, 3].map((n) => ({
          '@type': 'Question',
          name: d[`geo.qa.${n}.q` as `geo.qa.${1 | 2 | 3}.q`].replaceAll('{country}', name),
          acceptedAnswer: {
            '@type': 'Answer',
            text: d[`geo.qa.${n}.a` as `geo.qa.${1 | 2 | 3}.a`].replaceAll('{country}', name),
          },
        })),
      }
  const title = seo?.seoTitle ?? titles[locale]
  const description = seo?.seoDescription ?? descs[locale]
  const crumbs = breadcrumb([
    { name: HOME_NAME[locale], path: locale === 'en' ? '/' : `/${locale}` },
    { name: d['nav.countries'], path: locale === 'en' ? '/geo' : `/${locale}/geo` },
    { name, path: localizedPath },
  ])
  return {
    title,
    description,
    // Audit FM1: only the SEO_GEO_CODES pages are prerendered and in the
    // sitemap; the other country pages render client-side and are kept
    // out of the index instead of being soft-200 thin pages.
    noindex: !SEO_GEO_CODES.includes(m[1]),
    jsonLd: [
      webPage(localizedPath, title.replace(' | AffiLayer', ''), description, locale),
      crumbs,
      faqLd,
    ],
  }
}

function setMeta(name: string, content: string, attr: 'name' | 'property' = 'name') {
  let el = document.head.querySelector(`meta[${attr}="${name}"]`) as HTMLMetaElement | null
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, name)
    document.head.appendChild(el)
  }
  el.setAttribute('content', content)
}

function setCanonical(url: string) {
  let el = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null
  if (!el) {
    el = document.createElement('link')
    el.setAttribute('rel', 'canonical')
    document.head.appendChild(el)
  }
  el.setAttribute('href', url)
}

function setJsonLd(data: SeoMeta['jsonLd']) {
  let el = document.head.querySelector('#affilayer-jsonld') as HTMLScriptElement | null
  if (!data) {
    el?.remove()
    return
  }
  if (!el) {
    el = document.createElement('script')
    el.id = 'affilayer-jsonld'
    el.type = 'application/ld+json'
    document.head.appendChild(el)
  }
  el.textContent = JSON.stringify(Array.isArray(data) ? data : [data])
}

function setHreflang(base: string) {
  document.head.querySelectorAll('link[data-hreflang]').forEach((el) => el.remove())
  const alts = alternatesFor(base)
  if (!alts) return
  const add = (hreflang: string, href: string) => {
    const el = document.createElement('link')
    el.setAttribute('rel', 'alternate')
    el.setAttribute('hreflang', hreflang)
    el.setAttribute('href', href)
    el.setAttribute('data-hreflang', '1')
    document.head.appendChild(el)
  }
  for (const a of alts) add(a.locale, a.href)
  add('x-default', `${SITE_URL}${base}`)
}

/** Applies the current route's title, meta tags, canonical URL and JSON-LD.
 *  Mount once inside the router. The prerender script captures this same
 *  DOM, so the static HTML carries the correct per-page SEO. */
export function RouteSeo() {
  const { pathname } = useLocation()
  useEffect(() => {
    const meta = metaFor(pathname)
    const locale = localeFromPath(pathname)
    const url = `${SITE_URL}${pathname === '/' ? '/' : pathname}`
    document.title = meta.title
    document.documentElement.setAttribute('lang', locale)
    setMeta('description', meta.description)
    if (meta.noindex) setMeta('robots', 'noindex')
    else document.head.querySelector('meta[name="robots"]')?.remove()
    setMeta('og:title', meta.title, 'property')
    setMeta('og:description', meta.description, 'property')
    setMeta('og:url', url, 'property')
    setMeta('og:type', meta.ogType ?? 'website', 'property')
    setMeta('og:image', meta.ogImage ?? OG_IMAGE, 'property')
    setMeta('og:locale', locale === 'es' ? 'es_ES' : locale === 'pt' ? 'pt_BR' : locale === 'fr' ? 'fr_FR' : locale === 'de' ? 'de_DE' : 'en_US', 'property')
    setMeta('twitter:title', meta.title)
    setMeta('twitter:description', meta.description)
    setMeta('twitter:image', meta.ogImage ?? OG_IMAGE)
    setCanonical(url)
    setHreflang(basePath(pathname))
    setJsonLd(meta.jsonLd)
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}
