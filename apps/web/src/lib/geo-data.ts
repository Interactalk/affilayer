import type { Locale } from './i18n'

/** Country catalogue for the /geo pages: all 195 independent states
 *  (+ Taiwan) from the mledoze/countries dataset (REST Countries v3.1
 *  is dead; the dataset is the source of names, regions, currencies
 *  and languages — see ~/workspace/work/affilayer-geo-dataset.json).
 *
 *  Honesty rules for this file (non-negotiable):
 *  - The 31 featured countries carry a proper 2-sentence intro per
 *    language. Every other country has NO intro — the page renders
 *    the shared template intro (i18n key geo.page.templateIntro),
 *    which states the same global product everywhere: worldwide
 *    signup, USDT TRC20 payouts, English-first support. No local
 *    offices, teams or presence are claimed anywhere.
 *  - Currency / language facts come from the dataset, never invented.
 *    Micronesia (fm) has no currency in the source — currencyCode is
 *    null and the page omits the currency line entirely.
 *  - Zimbabwe (zw): the source lists BWP first, but ZWG is the real
 *    currency — this file uses ZWG / "Zimbabwe Gold".
 *  - The United Kingdom keeps its existing site code 'uk' (not the
 *    dataset's 'gb'), so /geo/uk, the sitemap and existing links do
 *    not break. All other codes are the dataset's ISO codes.
 */
export interface Country {
  code: string
  /** Localised country name, used for headings and links. */
  name: Record<Locale, string>
  /** Two honest sentences per language. Featured countries only —
   *  non-featured countries leave this out and get the template. */
  intro?: Partial<Record<Locale, string>>
  region: string
  subregion: string
  currencyCode: string | null
  currencyName: string | null
  languages: string[]
  /** Featured countries set this true and carry a written intro.
   *  Absent (non-featured) means false. */
  featured?: boolean
}

export const REGION_LABELS: Record<string, Record<Locale, string>> = {
  Africa: { en: 'Africa', es: 'África', pt: 'África', fr: 'Afrique', de: 'Afrika' },
  Americas: { en: 'Americas', es: 'Américas', pt: 'Américas', fr: 'Amériques', de: 'Amerika' },
  Asia: { en: 'Asia', es: 'Ásia', pt: 'Ásia', fr: 'Asie', de: 'Asien' },
  Europe: { en: 'Europe', es: 'Europa', pt: 'Europa', fr: 'Europe', de: 'Europa' },
  Oceania: { en: 'Oceania', es: 'Oceanía', pt: 'Oceania', fr: 'Océanie', de: 'Ozeanien' },
}

export const REGION_ORDER = ['Africa', 'Americas', 'Asia', 'Europe', 'Oceania']

/** The 31 featured countries: the original 11 plus 20 more. Featured
 *  countries get a written intro, es/pt prerendered pages, and the
 *  home-page country grid. */
export const FEATURED_CODES: string[] = [
  'us', 'uk', 'ca', 'au', 'de', 'fr', 'br', 'in', 'es', 'mx', 'ar',
  'ng', 'pk', 'bd', 'ph', 'id', 'vn', 'th', 'my', 'sg', 'jp',
  'kr', 'tw', 'za', 'eg', 'ke', 'tr', 'sa', 'ae', 'nl', 'pl',
]

/** The 12 countries with full SEO treatment (sitemap + prerender in all
 *  locales), chosen 21 Nov 2026 from Search Console evidence and the
 *  search-behaviour research: NG IN PK BD ID PH KE EG MA ZA are where
 *  affiliates actually ask "does it work in my country"; IN and AR had
 *  already earned clicks and UK earns impressions in GSC. Every other
 *  country's page still exists in the app and on /geo — it is simply
 *  not offered to search engines, because 195 thin templated pages
 *  were dragging the whole domain's crawl quality down (GSC: 329
 *  pages "discovered, not indexed"). Parsed by generate-sitemap.py
 *  and prerender.py — keep the format a plain string list. */
export const SEO_GEO_CODES: string[] = [
  'ng', 'in', 'pk', 'bd', 'id', 'ph', 'ke', 'eg', 'ma', 'za', 'ar', 'uk',
]

export const COUNTRIES: Country[] = [
  {
    code: 'us',
    name: { en: 'United States', es: 'Estados Unidos', pt: 'Estados Unidos', fr: 'États-Unis', de: 'Vereinigte Staaten' },
    intro: {
      en: 'Affiliates in the United States can run direct CPA offers or route mixed traffic through one SmartLink. Every click is counted as yours, and every sale is linked back to your link — with commissions recorded in a ledger you can check.',
      es: 'Los afiliados en Estados Unidos pueden promocionar ofertas CPA directas o enviar el tráfico mixto a través de un solo SmartLink. Cada clic cuenta como tuyo y cada venta se vincula a tu enlace, con las comisiones registradas en un libro contable que puedes revisar.',
      pt: 'Os afiliados nos Estados Unidos podem promover ofertas de CPA diretas ou enviar o tráfego misto por um único SmartLink. Cada clique conta como seu e cada venda se vincula ao seu link, com as comissões registradas em um livro-razão que você pode verificar.',
      fr: 'Les affiliés aux États-Unis peuvent diffuser des offres CPA directes ou envoyer leur trafic mixte via un seul SmartLink. Chaque clic est compté comme le vôtre, et chaque vente est liée à votre lien — avec des commissions enregistrées dans un registre que vous pouvez vérifier.',
      de: 'Affiliates in den Vereinigten Staaten können direkte CPA-Angebote schalten oder gemischten Traffic über einen einzigen SmartLink leiten. Jeder Klick zählt als Ihrer, und jeder Verkauf ist mit Ihrem Link verknüpft – die Provisionen werden in einem Register erfasst, das Sie prüfen können.',
    },
    region: 'Americas',
    subregion: 'North America',
    currencyCode: 'USD',
    currencyName: 'United States dollar',
    languages: ['English'],
    featured: true,
  },
  {
    code: 'uk',
    name: { en: 'United Kingdom', es: 'Reino Unido', pt: 'Reino Unido', fr: 'Royaume-Uni', de: 'Vereinigtes Königreich' },
    intro: {
      en: 'Affiliates in the United Kingdom can promote offers across the network’s verticals and earn from the same auditable ledger as everyone else. Offers state their GEO targeting up front, so you only run traffic the advertiser actually wants from the UK.',
      es: 'Los afiliados en el Reino Unido pueden promocionar ofertas en todas las verticales de la red y ganar con el mismo libro contable auditable que todos los demás. Las ofertas indican su segmentación geográfica desde el principio, así que solo promocionas el tráfico que el anunciante realmente quiere del Reino Unido.',
      pt: 'Os afiliados no Reino Unido podem promover ofertas em todas as verticais da rede e ganhar com o mesmo livro-razão auditável de todos os demais. As ofertas indicam sua segmentação geográfica desde o início, para que você só promova o tráfego que o anunciante realmente deseja do Reino Unido.',
      fr: 'Les affiliés au Royaume-Uni peuvent promouvoir des offres dans toutes les verticales du réseau et gagner grâce au même registre vérifiable que tout le monde. Les offres indiquent leur ciblage GEO dès le départ, pour que vous ne diffusiez que le trafic que l’annonceur souhaite vraiment recevoir du Royaume-Uni.',
      de: 'Affiliates im Vereinigten Königreich können Angebote in allen Verticals des Netzwerks bewerben und mit demselben prüfbaren Register verdienen wie alle anderen. Die Angebote geben ihr GEO-Targeting von vornherein an, sodass Sie nur Traffic schalten, den der Werbetreibende aus dem Vereinigten Königreich tatsächlich will.',
    },
    region: 'Europe',
    subregion: 'Northern Europe',
    currencyCode: 'GBP',
    currencyName: 'British pound',
    languages: ['English'],
    featured: true,
  },
  {
    code: 'ca',
    name: { en: 'Canada', es: 'Canadá', pt: 'Canadá', fr: 'Canada', de: 'Kanada' },
    intro: {
      en: 'Affiliates in Canada can run direct offers or use SmartLink for mixed traffic, with full-funnel tracking on every click. Payouts are manual and admin-approved, Net30 by default — the same schedule wherever you are.',
      es: 'Los afiliados en Canadá pueden promocionar ofertas directas o usar SmartLink para el tráfico mixto, con seguimiento completo en cada clic. Los pagos son manuales y aprobados por un administrador, Net30 por defecto: el mismo calendario estés donde estés.',
      pt: 'Os afiliados no Canadá podem promover ofertas diretas ou usar o SmartLink para tráfego misto, com rastreamento completo em cada clique. Os pagamentos são manuais e aprovados por um administrador, Net30 por padrão: o mesmo cronograma onde quer que você esteja.',
      fr: 'Les affiliés au Canada peuvent diffuser des offres directes ou utiliser SmartLink pour le trafic mixte, avec un suivi complet sur chaque clic. Les paiements sont manuels et approuvés par un administrateur, Net30 par défaut — le même calendrier où que vous soyez.',
      de: 'Affiliates in Kanada können direkte Angebote schalten oder SmartLink für gemischten Traffic nutzen, mit Full-Funnel-Tracking bei jedem Klick. Auszahlungen erfolgen manuell und werden von einem Administrator genehmigt, standardmäßig Net30 – derselbe Zeitplan, wo auch immer Sie sind.',
    },
    region: 'Americas',
    subregion: 'North America',
    currencyCode: 'CAD',
    currencyName: 'Canadian dollar',
    languages: ['English', 'French'],
    featured: true,
  },
  {
    code: 'au',
    name: { en: 'Australia', es: 'Australia', pt: 'Austrália', fr: 'Australie', de: 'Australien' },
    intro: {
      en: 'Affiliates in Australia can join the network, apply to offers and earn on attributed conversions. SmartLink routes each visitor to an eligible offer for their country and device, using rules you can read — not a black box.',
      es: 'Los afiliados en Australia pueden unirse a la red, solicitar ofertas y ganar con conversiones atribuidas. SmartLink dirige a cada visitante a una oferta elegible para su país y dispositivo, con reglas que puedes leer, sin caja negra.',
      pt: 'Os afiliados na Austrália podem entrar na rede, candidatar-se a ofertas e ganhar com conversões atribuídas. O SmartLink direciona cada visitante a uma oferta elegível para seu país e dispositivo, com regras que você pode ler — sem caixa-preta.',
      fr: 'Les affiliés en Australie peuvent rejoindre le réseau, postuler à des offres et gagner sur les conversions attribuées. SmartLink dirige chaque visiteur vers une offre éligible pour son pays et son appareil, selon des règles que vous pouvez lire — pas une boîte noire.',
      de: 'Affiliates in Australien können dem Netzwerk beitreten, sich für Angebote bewerben und mit zugeordneten Conversions verdienen. SmartLink leitet jeden Besucher zu einem passenden Angebot für sein Land und sein Gerät, nach Regeln, die Sie einsehen können – keine Blackbox.',
    },
    region: 'Oceania',
    subregion: 'Australia and New Zealand',
    currencyCode: 'AUD',
    currencyName: 'Australian dollar',
    languages: ['English'],
    featured: true,
  },
  {
    code: 'de',
    name: { en: 'Germany', es: 'Alemania', pt: 'Alemanha', fr: 'Allemagne', de: 'Deutschland' },
    intro: {
      en: 'Affiliates in Germany can run offers across the network’s verticals, with each offer stating its caps, traffic rules and conversion definition up front. Tracking is full-funnel: every click gets a unique ID that stays linked to its conversion.',
      es: 'Los afiliados en Alemania pueden promocionar ofertas en todas las verticales de la red, y cada oferta indica sus límites, reglas de tráfico y definición de conversión desde el principio. El seguimiento es completo: cada clic cuenta como tuyo y se mantiene vinculado a su venta.',
      pt: 'Os afiliados na Alemanha podem promover ofertas em todas as verticais da rede, e cada oferta indica seus limites, regras de tráfego e definição de conversão desde o início. O rastreamento é completo: cada clique conta como seu e permanece vinculado à sua venda.',
      fr: 'Les affiliés en Allemagne peuvent diffuser des offres dans toutes les verticales du réseau, chaque offre indiquant dès le départ ses plafonds, ses règles de trafic et la définition de la conversion. Le suivi est complet : chaque clic reçoit un identifiant unique qui reste lié à sa conversion.',
      de: 'Affiliates in Deutschland können Angebote in allen Verticals des Netzwerks schalten, wobei jedes Angebot seine Caps, Traffic-Regeln und die Definition der Conversion von vornherein angibt. Das Tracking umfasst den gesamten Funnel: Jeder Klick erhält eine eindeutige ID, die mit seiner Conversion verknüpft bleibt.',
    },
    region: 'Europe',
    subregion: 'Western Europe',
    currencyCode: 'EUR',
    currencyName: 'Euro',
    languages: ['German'],
    featured: true,
  },
  {
    code: 'fr',
    name: { en: 'France', es: 'Francia', pt: 'França', fr: 'France', de: 'Frankreich' },
    intro: {
      en: 'Affiliates in France can promote direct CPA offers or send traffic through one SmartLink. Conversions move through pending, approved, rejected or reversed with a record of each change — and nothing becomes payable without review.',
      es: 'Los afiliados en Francia pueden promocionar ofertas CPA directas o enviar tráfico a través de un solo SmartLink. Las conversiones pasan por pendiente, aprobada, rechazada o revertida, con registro de cada cambio, y nada se vuelve pagadero sin revisión.',
      pt: 'Os afiliados na França podem promover ofertas de CPA diretas ou enviar tráfego por um único SmartLink. As conversões passam por pendente, aprovada, rejeitada ou revertida, com registro de cada mudança — e nada se torna pagável sem revisão.',
      fr: 'Les affiliés en France peuvent promouvoir des offres CPA directes ou envoyer leur trafic via un seul SmartLink. Les conversions passent par en attente, approuvée, refusée ou annulée, avec un enregistrement de chaque changement — et rien ne devient payable sans examen.',
      de: 'Affiliates in Frankreich können direkte CPA-Angebote bewerben oder Traffic über einen einzigen SmartLink senden. Conversions durchlaufen die Status ausstehend, genehmigt, abgelehnt oder storniert, mit einem Eintrag für jede Änderung – und nichts wird ohne Prüfung zahlbar.',
    },
    region: 'Europe',
    subregion: 'Western Europe',
    currencyCode: 'EUR',
    currencyName: 'Euro',
    languages: ['French'],
    featured: true,
  },
  {
    code: 'br',
    name: { en: 'Brazil', es: 'Brasil', pt: 'Brasil', fr: 'Brésil', de: 'Brasilien' },
    intro: {
      en: 'Affiliates in Brazil can join AffiLayer, apply to offers and earn commission on attributed conversions. The network is open worldwide, and each offer states the countries it accepts, so you only promote where the advertiser wants traffic.',
      es: 'Los afiliados en Brasil pueden unirse a AffiLayer, solicitar ofertas y ganar comisiones por conversiones atribuidas. La red está abierta en todo el mundo, y cada oferta indica los países que acepta, así que solo promocionas donde el anunciante quiere tráfico.',
      pt: 'Os afiliados no Brasil podem entrar na AffiLayer, candidatar-se a ofertas e ganhar comissão por conversões atribuídas. A rede está aberta no mundo todo, e cada oferta indica os países que aceita, para que você só promova onde o anunciante deseja tráfego.',
      fr: 'Les affiliés au Brésil peuvent rejoindre AffiLayer, postuler à des offres et gagner des commissions sur les conversions attribuées. Le réseau est ouvert dans le monde entier, et chaque offre indique les pays qu’elle accepte, pour que vous ne fassiez de promotion que là où l’annonceur souhaite du trafic.',
      de: 'Affiliates in Brasilien können AffiLayer beitreten, sich für Angebote bewerben und Provisionen für zugeordnete Conversions verdienen. Das Netzwerk ist weltweit offen, und jedes Angebot gibt die Länder an, die es akzeptiert, sodass Sie nur dort werben, wo der Werbetreibende Traffic will.',
    },
    region: 'Americas',
    subregion: 'South America',
    currencyCode: 'BRL',
    currencyName: 'Brazilian real',
    languages: ['Portuguese'],
    featured: true,
  },
  {
    code: 'in',
    name: { en: 'India', es: 'India', pt: 'Índia', fr: 'Inde', de: 'Indien' },
    intro: {
      en: 'Affiliates in India can run direct offers or route traffic through SmartLink, with the same tracking, ledger and manual payout review as every other country. Applications are reviewed by our team.',
      es: 'Los afiliados en la India pueden promocionar ofertas directas o enviar tráfico a través de SmartLink, con el mismo seguimiento, libro contable y revisión manual de pagos que en cualquier otro país. Nuestro equipo revisa las solicitudes.',
      pt: 'Os afiliados na Índia podem promover ofertas diretas ou enviar tráfego pelo SmartLink, com o mesmo rastreamento, livro-razão e revisão manual de pagamentos de qualquer outro país. Nossa equipe analisa as inscrições.',
      fr: 'Les affiliés en Inde peuvent diffuser des offres directes ou envoyer leur trafic via SmartLink, avec le même suivi, le même registre et le même examen manuel des paiements que dans tous les autres pays. Les candidatures sont examinées par notre équipe.',
      de: 'Affiliates in Indien können direkte Angebote schalten oder Traffic über SmartLink leiten, mit demselben Tracking, Register und derselben manuellen Prüfung der Auszahlungen wie in jedem anderen Land. Bewerbungen werden von unserem Team geprüft.',
    },
    region: 'Asia',
    subregion: 'Southern Asia',
    currencyCode: 'INR',
    currencyName: 'Indian rupee',
    languages: ['English', 'Hindi', 'Tamil'],
    featured: true,
  },
  {
    code: 'es',
    name: { en: 'Spain', es: 'España', pt: 'Espanha', fr: 'Espagne', de: 'Spanien' },
    intro: {
      en: 'Affiliates in Spain can run direct CPA offers or route mixed traffic through one SmartLink. Finance offers commonly target Spanish traffic, and each offer states the countries it accepts up front, so you only promote where the advertiser wants traffic.',
      es: 'Los afiliados en España pueden promocionar ofertas CPA directas o enviar el tráfico mixto a través de un solo SmartLink. Las ofertas de Finanzas suelen buscar tráfico español, y cada oferta indica desde el principio los países que acepta, así que solo promocionas donde el anunciante quiere tráfico.',
      pt: 'Os afiliados na Espanha podem promover ofertas de CPA diretas ou enviar o tráfego misto por um único SmartLink. As ofertas de Finanças costumam buscar tráfego espanhol, e cada oferta indica desde o início os países que aceita, para que você só promova onde o anunciante deseja tráfego.',
      fr: 'Les affiliés en Espagne peuvent diffuser des offres CPA directes ou envoyer leur trafic mixte via un seul SmartLink. Les offres Finance ciblent couramment le trafic espagnol, et chaque offre indique dès le départ les pays qu’elle accepte, pour que vous ne fassiez de promotion que là où l’annonceur souhaite du trafic.',
      de: 'Affiliates in Spanien können direkte CPA-Angebote schalten oder gemischten Traffic über einen einzigen SmartLink leiten. Finance-Angebote zielen häufig auf spanischen Traffic ab, und jedes Angebot gibt die Länder, die es akzeptiert, von vornherein an, sodass Sie nur dort werben, wo der Werbetreibende Traffic will.',
    },
    region: 'Europe',
    subregion: 'Southern Europe',
    currencyCode: 'EUR',
    currencyName: 'Euro',
    languages: ['Spanish'],
    featured: true,
  },
  {
    code: 'mx',
    name: { en: 'Mexico', es: 'México', pt: 'México', fr: 'Mexique', de: 'Mexiko' },
    intro: {
      en: 'Affiliates in Mexico can run direct CPA offers or route mixed traffic through one SmartLink. Mexico is one of the largest Spanish-speaking markets, and Finance offers commonly target it — each offer states the countries it accepts, so you only promote where the advertiser wants traffic.',
      es: 'Los afiliados en México pueden promocionar ofertas CPA directas o enviar el tráfico mixto a través de un solo SmartLink. México es uno de los mercados hispanohablantes más grandes, y las ofertas de Finanzas suelen buscarlo; cada oferta indica los países que acepta, así que solo promocionas donde el anunciante quiere tráfico.',
      pt: 'Os afiliados no México podem promover ofertas de CPA diretas ou enviar o tráfego misto por um único SmartLink. O México é um dos maiores mercados de língua espanhola, e as ofertas de Finanças costumam buscá-lo; cada oferta indica os países que aceita, para que você só promova onde o anunciante deseja tráfego.',
      fr: 'Les affiliés au Mexique peuvent diffuser des offres CPA directes ou envoyer leur trafic mixte via un seul SmartLink. Le Mexique est l’un des plus grands marchés hispanophones, et les offres Finance le ciblent couramment — chaque offre indique les pays qu’elle accepte, pour que vous ne fassiez de promotion que là où l’annonceur souhaite du trafic.',
      de: 'Affiliates in Mexiko können direkte CPA-Angebote schalten oder gemischten Traffic über einen einzigen SmartLink leiten. Mexiko ist einer der größten spanischsprachigen Märkte, und Finance-Angebote zielen häufig darauf ab – jedes Angebot gibt die Länder an, die es akzeptiert, sodass Sie nur dort werben, wo der Werbetreibende Traffic will.',
    },
    region: 'Americas',
    subregion: 'North America',
    currencyCode: 'MXN',
    currencyName: 'Mexican peso',
    languages: ['Spanish'],
    featured: true,
  },
  {
    code: 'ar',
    name: { en: 'Argentina', es: 'Argentina', pt: 'Argentina', fr: 'Argentine', de: 'Argentinien' },
    intro: {
      en: 'Affiliates in Argentina can run direct CPA offers or route mixed traffic through one SmartLink. Finance offers commonly target Argentine traffic, and commissions are recorded in USD in the ledger — each offer states the countries it accepts, so you only promote where the advertiser wants traffic.',
      es: 'Los afiliados en Argentina pueden promocionar ofertas CPA directas o enviar el tráfico mixto a través de un solo SmartLink. Las ofertas de Finanzas suelen buscar tráfico argentino, y las comisiones se registran en USD en el libro contable; cada oferta indica los países que acepta, así que solo promocionás donde el anunciante quiere tráfico.',
      pt: 'Os afiliados na Argentina podem promover ofertas de CPA diretas ou enviar o tráfego misto por um único SmartLink. As ofertas de Finanças costumam buscar tráfego argentino, e as comissões são registradas em USD no livro-razão; cada oferta indica os países que aceita, para que você só promova onde o anunciante deseja tráfego.',
      fr: 'Les affiliés en Argentine peuvent diffuser des offres CPA directes ou envoyer leur trafic mixte via un seul SmartLink. Les offres Finance ciblent couramment le trafic argentin, et les commissions sont enregistrées en USD dans le registre — chaque offre indique les pays qu’elle accepte, pour que vous ne fassiez de promotion que là où l’annonceur souhaite du trafic.',
      de: 'Affiliates in Argentinien können direkte CPA-Angebote schalten oder gemischten Traffic über einen einzigen SmartLink leiten. Finance-Angebote zielen häufig auf argentinischen Traffic ab, und Provisionen werden im Register in USD erfasst – jedes Angebot gibt die Länder an, die es akzeptiert, sodass Sie nur dort werben, wo der Werbetreibende Traffic will.',
    },
    region: 'Americas',
    subregion: 'South America',
    currencyCode: 'ARS',
    currencyName: 'Argentine peso',
    languages: ['Guaraní', 'Spanish'],
    featured: true,
  },
  {
    code: 'ng',
    name: { en: 'Nigeria', es: 'Nigeria', pt: 'Nigéria', fr: 'Nigeria', de: 'Nigeria' },
    intro: {
      en: 'Affiliates in Nigeria can run direct CPA offers or route mixed traffic through one SmartLink. Every click is counted as yours, and every sale is linked back to your link — with commissions recorded in a ledger you can check.',
      es: 'Los afiliados en Nigeria pueden promocionar ofertas CPA directas o enviar el tráfico mixto a través de un solo SmartLink. Cada clic cuenta como tuyo y cada venta se vincula a tu enlace, con las comisiones registradas en un libro contable que puedes revisar.',
      pt: 'Os afiliados na Nigéria podem promover ofertas de CPA diretas ou enviar o tráfego misto por um único SmartLink. Cada clique conta como seu e cada venda se vincula ao seu link, com as comissões registradas em um livro-razão que você pode verificar.',
      fr: 'Les affiliés au Nigeria peuvent diffuser des offres CPA directes ou envoyer leur trafic mixte via un seul SmartLink. Chaque clic est compté comme le vôtre, et chaque vente est liée à votre lien — avec des commissions enregistrées dans un registre que vous pouvez vérifier.',
      de: 'Affiliates in Nigeria können direkte CPA-Angebote schalten oder gemischten Traffic über einen einzigen SmartLink leiten. Jeder Klick zählt als Ihrer, und jeder Verkauf ist mit Ihrem Link verknüpft – die Provisionen werden in einem Register erfasst, das Sie prüfen können.',
    },
    region: 'Africa',
    subregion: 'Western Africa',
    currencyCode: 'NGN',
    currencyName: 'Nigerian naira',
    languages: ['English'],
    featured: true,
  },
  {
    code: 'pk',
    name: { en: 'Pakistan', es: 'Pakistán', pt: 'Paquistão', fr: 'Pakistan', de: 'Pakistan' },
    intro: {
      en: 'Affiliates in Pakistan can join the network, apply to offers and earn on attributed conversions. Each offer states its caps, traffic rules and conversion definition up front, so you only run traffic the advertiser actually wants from Pakistan.',
      es: 'Los afiliados en Pakistán pueden unirse a la red, solicitar ofertas y ganar con conversiones atribuidas. Cada oferta indica sus límites, reglas de tráfico y definición de conversión desde el principio, así que solo promocionas el tráfico que el anunciante realmente quiere de Pakistán.',
      pt: 'Os afiliados no Paquistão podem entrar na rede, candidatar-se a ofertas e ganhar com conversões atribuídas. Cada oferta indica seus limites, regras de tráfego e definição de conversão desde o início, para que você só promova o tráfego que o anunciante realmente deseja.',
      fr: 'Les affiliés au Pakistan peuvent rejoindre le réseau, postuler à des offres et gagner sur les conversions attribuées. Chaque offre indique dès le départ ses plafonds, ses règles de trafic et la définition de la conversion, pour que vous ne diffusiez que le trafic que l’annonceur souhaite vraiment recevoir du Pakistan.',
      de: 'Affiliates in Pakistan können dem Netzwerk beitreten, sich für Angebote bewerben und mit zugeordneten Conversions verdienen. Jedes Angebot gibt seine Caps, Traffic-Regeln und die Definition der Conversion von vornherein an, sodass Sie nur Traffic schalten, den der Werbetreibende aus Pakistan tatsächlich will.',
    },
    region: 'Asia',
    subregion: 'Southern Asia',
    currencyCode: 'PKR',
    currencyName: 'Pakistani rupee',
    languages: ['English', 'Urdu'],
    featured: true,
  },
  {
    code: 'bd',
    name: { en: 'Bangladesh', es: 'Bangladesh', pt: 'Bangladesh', fr: 'Bangladesh', de: 'Bangladesch' },
    intro: {
      en: 'Affiliates in Bangladesh can run offers across the network’s verticals, with the same tracking, ledger and manual payout review as every other country. Payouts are manual and admin-approved, Net30 by default — the same schedule wherever you are.',
      es: 'Los afiliados en Bangladesh pueden promocionar ofertas en todas las verticales de la red, con el mismo seguimiento, libro contable y revisión manual de pagos que en cualquier otro país. Los pagos son manuales y aprobados por un administrador, Net30 por defecto: el mismo calendario estés donde estés.',
      pt: 'Os afiliados em Bangladesh podem promover ofertas em todas as verticais da rede, com o mesmo rastreamento, livro-razão e revisão manual de pagamentos de qualquer outro país. Os pagamentos são manuais e aprovados por um administrador, Net30 por padrão: o mesmo cronograma onde quer que você esteja.',
      fr: 'Les affiliés au Bangladesh peuvent diffuser des offres dans toutes les verticales du réseau, avec le même suivi, le même registre et le même examen manuel des paiements que dans tous les autres pays. Les paiements sont manuels et approuvés par un administrateur, Net30 par défaut — le même calendrier où que vous soyez.',
      de: 'Affiliates in Bangladesch können Angebote in allen Verticals des Netzwerks schalten, mit demselben Tracking, Register und derselben manuellen Prüfung der Auszahlungen wie in jedem anderen Land. Auszahlungen erfolgen manuell und werden von einem Administrator genehmigt, standardmäßig Net30 – derselbe Zeitplan, wo auch immer Sie sind.',
    },
    region: 'Asia',
    subregion: 'Southern Asia',
    currencyCode: 'BDT',
    currencyName: 'Bangladeshi taka',
    languages: ['Bengali'],
    featured: true,
  },
  {
    code: 'ph',
    name: { en: 'Philippines', es: 'Filipinas', pt: 'Filipinas', fr: 'Philippines', de: 'Philippinen' },
    intro: {
      en: 'Affiliates in Philippines can promote direct CPA offers or send traffic through one SmartLink. Applications are reviewed by our team, and every conversion is reviewed before it becomes payable.',
      es: 'Los afiliados en Filipinas pueden promocionar ofertas CPA directas o enviar tráfico a través de un solo SmartLink. Nuestro equipo revisa las solicitudes, y cada conversión se revisa antes de volverse pagadera.',
      pt: 'Os afiliados nas Filipinas podem promover ofertas de CPA diretas ou enviar tráfego por um único SmartLink. Nossa equipe analisa as inscrições, e cada conversão é revisada antes de se tornar pagável.',
      fr: 'Les affiliés aux Philippines peuvent promouvoir des offres CPA directes ou envoyer leur trafic via un seul SmartLink. Les candidatures sont examinées par notre équipe, et chaque conversion est examinée avant de devenir payable.',
      de: 'Affiliates auf den Philippinen können direkte CPA-Angebote bewerben oder Traffic über einen einzigen SmartLink senden. Bewerbungen werden von unserem Team geprüft, und jede Conversion wird geprüft, bevor sie zahlbar wird.',
    },
    region: 'Asia',
    subregion: 'South-Eastern Asia',
    currencyCode: 'PHP',
    currencyName: 'Philippine peso',
    languages: ['English', 'Filipino'],
    featured: true,
  },
  {
    code: 'id',
    name: { en: 'Indonesia', es: 'Indonesia', pt: 'Indonésia', fr: 'Indonésie', de: 'Indonesien' },
    intro: {
      en: 'Affiliates in Indonesia can run direct CPA offers or route mixed traffic through one SmartLink. Every click is counted as yours, and every sale is linked back to your link — with commissions recorded in a ledger you can check.',
      es: 'Los afiliados en Indonesia pueden promocionar ofertas CPA directas o enviar el tráfico mixto a través de un solo SmartLink. Cada clic cuenta como tuyo y cada venta se vincula a tu enlace, con las comisiones registradas en un libro contable que puedes revisar.',
      pt: 'Os afiliados na Indonésia podem promover ofertas de CPA diretas ou enviar o tráfego misto por um único SmartLink. Cada clique conta como seu e cada venda se vincula ao seu link, com as comissões registradas em um livro-razão que você pode verificar.',
      fr: 'Les affiliés en Indonésie peuvent diffuser des offres CPA directes ou envoyer leur trafic mixte via un seul SmartLink. Chaque clic est compté comme le vôtre, et chaque vente est liée à votre lien — avec des commissions enregistrées dans un registre que vous pouvez vérifier.',
      de: 'Affiliates in Indonesien können direkte CPA-Angebote schalten oder gemischten Traffic über einen einzigen SmartLink leiten. Jeder Klick zählt als Ihrer, und jeder Verkauf ist mit Ihrem Link verknüpft – die Provisionen werden in einem Register erfasst, das Sie prüfen können.',
    },
    region: 'Asia',
    subregion: 'South-Eastern Asia',
    currencyCode: 'IDR',
    currencyName: 'Indonesian rupiah',
    languages: ['Indonesian'],
    featured: true,
  },
  {
    code: 'vn',
    name: { en: 'Vietnam', es: 'Vietnam', pt: 'Vietname', fr: 'Viêt Nam', de: 'Vietnam' },
    intro: {
      en: 'Affiliates in Vietnam can join the network, apply to offers and earn on attributed conversions. Each offer states its caps, traffic rules and conversion definition up front, so you only run traffic the advertiser actually wants from Vietnam.',
      es: 'Los afiliados en Vietnam pueden unirse a la red, solicitar ofertas y ganar con conversiones atribuidas. Cada oferta indica sus límites, reglas de tráfico y definición de conversión desde el principio, así que solo promocionas el tráfico que el anunciante realmente quiere de Vietnam.',
      pt: 'Os afiliados no Vietname podem entrar na rede, candidatar-se a ofertas e ganhar com conversões atribuídas. Cada oferta indica seus limites, regras de tráfego e definição de conversão desde o início, para que você só promova o tráfego que o anunciante realmente deseja.',
      fr: 'Les affiliés au Vietnam peuvent rejoindre le réseau, postuler à des offres et gagner sur les conversions attribuées. Chaque offre indique dès le départ ses plafonds, ses règles de trafic et la définition de la conversion, pour que vous ne diffusiez que le trafic que l’annonceur souhaite vraiment recevoir du Vietnam.',
      de: 'Affiliates in Vietnam können dem Netzwerk beitreten, sich für Angebote bewerben und mit zugeordneten Conversions verdienen. Jedes Angebot gibt seine Caps, Traffic-Regeln und die Definition der Conversion von vornherein an, sodass Sie nur Traffic schalten, den der Werbetreibende aus Vietnam tatsächlich will.',
    },
    region: 'Asia',
    subregion: 'South-Eastern Asia',
    currencyCode: 'VND',
    currencyName: 'Vietnamese đồng',
    languages: ['Vietnamese'],
    featured: true,
  },
  {
    code: 'th',
    name: { en: 'Thailand', es: 'Tailandia', pt: 'Tailândia', fr: 'Thaïlande', de: 'Thailand' },
    intro: {
      en: 'Affiliates in Thailand can run offers across the network’s verticals, with the same tracking, ledger and manual payout review as every other country. Payouts are manual and admin-approved, Net30 by default — the same schedule wherever you are.',
      es: 'Los afiliados en Tailandia pueden promocionar ofertas en todas las verticales de la red, con el mismo seguimiento, libro contable y revisión manual de pagos que en cualquier otro país. Los pagos son manuales y aprobados por un administrador, Net30 por defecto: el mismo calendario estés donde estés.',
      pt: 'Os afiliados na Tailândia podem promover ofertas em todas as verticais da rede, com o mesmo rastreamento, livro-razão e revisão manual de pagamentos de qualquer outro país. Os pagamentos são manuais e aprovados por um administrador, Net30 por padrão: o mesmo cronograma onde quer que você esteja.',
      fr: 'Les affiliés en Thaïlande peuvent diffuser des offres dans toutes les verticales du réseau, avec le même suivi, le même registre et le même examen manuel des paiements que dans tous les autres pays. Les paiements sont manuels et approuvés par un administrateur, Net30 par défaut — le même calendrier où que vous soyez.',
      de: 'Affiliates in Thailand können Angebote in allen Verticals des Netzwerks schalten, mit demselben Tracking, Register und derselben manuellen Prüfung der Auszahlungen wie in jedem anderen Land. Auszahlungen erfolgen manuell und werden von einem Administrator genehmigt, standardmäßig Net30 – derselbe Zeitplan, wo auch immer Sie sind.',
    },
    region: 'Asia',
    subregion: 'South-Eastern Asia',
    currencyCode: 'THB',
    currencyName: 'Thai baht',
    languages: ['Thai'],
    featured: true,
  },
  {
    code: 'my',
    name: { en: 'Malaysia', es: 'Malasia', pt: 'Malásia', fr: 'Malaisie', de: 'Malaysia' },
    intro: {
      en: 'Affiliates in Malaysia can promote direct CPA offers or send traffic through one SmartLink. Applications are reviewed by our team, and every conversion is reviewed before it becomes payable.',
      es: 'Los afiliados en Malasia pueden promocionar ofertas CPA directas o enviar tráfico a través de un solo SmartLink. Nuestro equipo revisa las solicitudes, y cada conversión se revisa antes de volverse pagadera.',
      pt: 'Os afiliados na Malásia podem promover ofertas de CPA diretas ou enviar tráfego por um único SmartLink. Nossa equipe analisa as inscrições, e cada conversão é revisada antes de se tornar pagável.',
      fr: 'Les affiliés en Malaisie peuvent promouvoir des offres CPA directes ou envoyer leur trafic via un seul SmartLink. Les candidatures sont examinées par notre équipe, et chaque conversion est examinée avant de devenir payable.',
      de: 'Affiliates in Malaysia können direkte CPA-Angebote bewerben oder Traffic über einen einzigen SmartLink senden. Bewerbungen werden von unserem Team geprüft, und jede Conversion wird geprüft, bevor sie zahlbar wird.',
    },
    region: 'Asia',
    subregion: 'South-Eastern Asia',
    currencyCode: 'MYR',
    currencyName: 'Malaysian ringgit',
    languages: ['English', 'Malay'],
    featured: true,
  },
  {
    code: 'sg',
    name: { en: 'Singapore', es: 'Singapur', pt: 'Singapura', fr: 'Singapour', de: 'Singapur' },
    intro: {
      en: 'Affiliates in Singapore can run direct CPA offers or route mixed traffic through one SmartLink. Every click is counted as yours, and every sale is linked back to your link — with commissions recorded in a ledger you can check.',
      es: 'Los afiliados en Singapur pueden promocionar ofertas CPA directas o enviar el tráfico mixto a través de un solo SmartLink. Cada clic cuenta como tuyo y cada venta se vincula a tu enlace, con las comisiones registradas en un libro contable que puedes revisar.',
      pt: 'Os afiliados em Singapura podem promover ofertas de CPA diretas ou enviar o tráfego misto por um único SmartLink. Cada clique conta como seu e cada venda se vincula ao seu link, com as comissões registradas em um livro-razão que você pode verificar.',
      fr: 'Les affiliés à Singapour peuvent diffuser des offres CPA directes ou envoyer leur trafic mixte via un seul SmartLink. Chaque clic est compté comme le vôtre, et chaque vente est liée à votre lien — avec des commissions enregistrées dans un registre que vous pouvez vérifier.',
      de: 'Affiliates in Singapur können direkte CPA-Angebote schalten oder gemischten Traffic über einen einzigen SmartLink leiten. Jeder Klick zählt als Ihrer, und jeder Verkauf ist mit Ihrem Link verknüpft – die Provisionen werden in einem Register erfasst, das Sie prüfen können.',
    },
    region: 'Asia',
    subregion: 'South-Eastern Asia',
    currencyCode: 'SGD',
    currencyName: 'Singapore dollar',
    languages: ['Chinese', 'English', 'Malay', 'Tamil'],
    featured: true,
  },
  {
    code: 'jp',
    name: { en: 'Japan', es: 'Japón', pt: 'Japão', fr: 'Japon', de: 'Japan' },
    intro: {
      en: 'Affiliates in Japan can join the network, apply to offers and earn on attributed conversions. Each offer states its caps, traffic rules and conversion definition up front, so you only run traffic the advertiser actually wants from Japan.',
      es: 'Los afiliados en Japón pueden unirse a la red, solicitar ofertas y ganar con conversiones atribuidas. Cada oferta indica sus límites, reglas de tráfico y definición de conversión desde el principio, así que solo promocionas el tráfico que el anunciante realmente quiere de Japón.',
      pt: 'Os afiliados no Japão podem entrar na rede, candidatar-se a ofertas e ganhar com conversões atribuídas. Cada oferta indica seus limites, regras de tráfego e definição de conversão desde o início, para que você só promova o tráfego que o anunciante realmente deseja.',
      fr: 'Les affiliés au Japon peuvent rejoindre le réseau, postuler à des offres et gagner sur les conversions attribuées. Chaque offre indique dès le départ ses plafonds, ses règles de trafic et la définition de la conversion, pour que vous ne diffusiez que le trafic que l’annonceur souhaite vraiment recevoir du Japon.',
      de: 'Affiliates in Japan können dem Netzwerk beitreten, sich für Angebote bewerben und mit zugeordneten Conversions verdienen. Jedes Angebot gibt seine Caps, Traffic-Regeln und die Definition der Conversion von vornherein an, sodass Sie nur Traffic schalten, den der Werbetreibende aus Japan tatsächlich will.',
    },
    region: 'Asia',
    subregion: 'Eastern Asia',
    currencyCode: 'JPY',
    currencyName: 'Japanese yen',
    languages: ['Japanese'],
    featured: true,
  },
  {
    code: 'kr',
    name: { en: 'South Korea', es: 'Corea del Sur', pt: 'Coreia do Sul', fr: 'Corée du Sud', de: 'Südkorea' },
    intro: {
      en: 'Affiliates in South Korea can run offers across the network’s verticals, with the same tracking, ledger and manual payout review as every other country. Payouts are manual and admin-approved, Net30 by default — the same schedule wherever you are.',
      es: 'Los afiliados en Corea del Sur pueden promocionar ofertas en todas las verticales de la red, con el mismo seguimiento, libro contable y revisión manual de pagos que en cualquier otro país. Los pagos son manuales y aprobados por un administrador, Net30 por defecto: el mismo calendario estés donde estés.',
      pt: 'Os afiliados na Coreia do Sul podem promover ofertas em todas as verticais da rede, com o mesmo rastreamento, livro-razão e revisão manual de pagamentos de qualquer outro país. Os pagamentos são manuais e aprovados por um administrador, Net30 por padrão: o mesmo cronograma onde quer que você esteja.',
      fr: 'Les affiliés en Corée du Sud peuvent diffuser des offres dans toutes les verticales du réseau, avec le même suivi, le même registre et le même examen manuel des paiements que dans tous les autres pays. Les paiements sont manuels et approuvés par un administrateur, Net30 par défaut — le même calendrier où que vous soyez.',
      de: 'Affiliates in Südkorea können Angebote in allen Verticals des Netzwerks schalten, mit demselben Tracking, Register und derselben manuellen Prüfung der Auszahlungen wie in jedem anderen Land. Auszahlungen erfolgen manuell und werden von einem Administrator genehmigt, standardmäßig Net30 – derselbe Zeitplan, wo auch immer Sie sind.',
    },
    region: 'Asia',
    subregion: 'Eastern Asia',
    currencyCode: 'KRW',
    currencyName: 'South Korean won',
    languages: ['Korean'],
    featured: true,
  },
  {
    code: 'tw',
    name: { en: 'Taiwan', es: 'Taiwán', pt: 'Ilha Formosa', fr: 'Taïwan', de: 'Taiwan' },
    intro: {
      en: 'Affiliates in Taiwan can promote direct CPA offers or send traffic through one SmartLink. Applications are reviewed by our team, and every conversion is reviewed before it becomes payable.',
      es: 'Los afiliados en Taiwán pueden promocionar ofertas CPA directas o enviar tráfico a través de un solo SmartLink. Nuestro equipo revisa las solicitudes, y cada conversión se revisa antes de volverse pagadera.',
      pt: 'Os afiliados na Ilha Formosa podem promover ofertas de CPA diretas ou enviar tráfego por um único SmartLink. Nossa equipe analisa as inscrições, e cada conversão é revisada antes de se tornar pagável.',
      fr: 'Les affiliés à Taïwan peuvent promouvoir des offres CPA directes ou envoyer leur trafic via un seul SmartLink. Les candidatures sont examinées par notre équipe, et chaque conversion est examinée avant de devenir payable.',
      de: 'Affiliates in Taiwan können direkte CPA-Angebote bewerben oder Traffic über einen einzigen SmartLink senden. Bewerbungen werden von unserem Team geprüft, und jede Conversion wird geprüft, bevor sie zahlbar wird.',
    },
    region: 'Asia',
    subregion: 'Eastern Asia',
    currencyCode: 'TWD',
    currencyName: 'New Taiwan dollar',
    languages: ['Chinese'],
    featured: true,
  },
  {
    code: 'za',
    name: { en: 'South Africa', es: 'Sudáfrica', pt: 'África do Sul', fr: 'Afrique du Sud', de: 'Südafrika' },
    intro: {
      en: 'Affiliates in South Africa can run direct CPA offers or route mixed traffic through one SmartLink. Every click is counted as yours, and every sale is linked back to your link — with commissions recorded in a ledger you can check.',
      es: 'Los afiliados en Sudáfrica pueden promocionar ofertas CPA directas o enviar el tráfico mixto a través de un solo SmartLink. Cada clic cuenta como tuyo y cada venta se vincula a tu enlace, con las comisiones registradas en un libro contable que puedes revisar.',
      pt: 'Os afiliados na África do Sul podem promover ofertas de CPA diretas ou enviar o tráfego misto por um único SmartLink. Cada clique conta como seu e cada venda se vincula ao seu link, com as comissões registradas em um livro-razão que você pode verificar.',
      fr: 'Les affiliés en Afrique du Sud peuvent diffuser des offres CPA directes ou envoyer leur trafic mixte via un seul SmartLink. Chaque clic est compté comme le vôtre, et chaque vente est liée à votre lien — avec des commissions enregistrées dans un registre que vous pouvez vérifier.',
      de: 'Affiliates in Südafrika können direkte CPA-Angebote schalten oder gemischten Traffic über einen einzigen SmartLink leiten. Jeder Klick zählt als Ihrer, und jeder Verkauf ist mit Ihrem Link verknüpft – die Provisionen werden in einem Register erfasst, das Sie prüfen können.',
    },
    region: 'Africa',
    subregion: 'Southern Africa',
    currencyCode: 'ZAR',
    currencyName: 'South African rand',
    languages: ['Afrikaans', 'English', 'Northern Sotho', 'Southern Ndebele', 'Southern Sotho', 'Swazi', 'Tsonga', 'Tswana', 'Venda', 'Xhosa', 'Zulu'],
    featured: true,
  },
  {
    code: 'eg',
    name: { en: 'Egypt', es: 'Egipto', pt: 'Egito', fr: 'Égypte', de: 'Ägypten' },
    intro: {
      en: 'Affiliates in Egypt can join the network, apply to offers and earn on attributed conversions. Each offer states its caps, traffic rules and conversion definition up front, so you only run traffic the advertiser actually wants from Egypt.',
      es: 'Los afiliados en Egipto pueden unirse a la red, solicitar ofertas y ganar con conversiones atribuidas. Cada oferta indica sus límites, reglas de tráfico y definición de conversión desde el principio, así que solo promocionas el tráfico que el anunciante realmente quiere de Egipto.',
      pt: 'Os afiliados no Egito podem entrar na rede, candidatar-se a ofertas e ganhar com conversões atribuídas. Cada oferta indica seus limites, regras de tráfego e definição de conversão desde o início, para que você só promova o tráfego que o anunciante realmente deseja.',
      fr: 'Les affiliés en Égypte peuvent rejoindre le réseau, postuler à des offres et gagner sur les conversions attribuées. Chaque offre indique dès le départ ses plafonds, ses règles de trafic et la définition de la conversion, pour que vous ne diffusiez que le trafic que l’annonceur souhaite vraiment recevoir d’Égypte.',
      de: 'Affiliates in Ägypten können dem Netzwerk beitreten, sich für Angebote bewerben und mit zugeordneten Conversions verdienen. Jedes Angebot gibt seine Caps, Traffic-Regeln und die Definition der Conversion von vornherein an, sodass Sie nur Traffic schalten, den der Werbetreibende aus Ägypten tatsächlich will.',
    },
    region: 'Africa',
    subregion: 'Northern Africa',
    currencyCode: 'EGP',
    currencyName: 'Egyptian pound',
    languages: ['Arabic'],
    featured: true,
  },
  {
    code: 'ke',
    name: { en: 'Kenya', es: 'Kenia', pt: 'Quénia', fr: 'Kenya', de: 'Kenia' },
    intro: {
      en: 'Affiliates in Kenya can run offers across the network’s verticals, with the same tracking, ledger and manual payout review as every other country. Payouts are manual and admin-approved, Net30 by default — the same schedule wherever you are.',
      es: 'Los afiliados en Kenia pueden promocionar ofertas en todas las verticales de la red, con el mismo seguimiento, libro contable y revisión manual de pagos que en cualquier otro país. Los pagos son manuales y aprobados por un administrador, Net30 por defecto: el mismo calendario estés donde estés.',
      pt: 'Os afiliados no Quénia podem promover ofertas em todas as verticais da rede, com o mesmo rastreamento, livro-razão e revisão manual de pagamentos de qualquer outro país. Os pagamentos são manuais e aprovados por um administrador, Net30 por padrão: o mesmo cronograma onde quer que você esteja.',
      fr: 'Les affiliés au Kenya peuvent diffuser des offres dans toutes les verticales du réseau, avec le même suivi, le même registre et le même examen manuel des paiements que dans tous les autres pays. Les paiements sont manuels et approuvés par un administrateur, Net30 par défaut — le même calendrier où que vous soyez.',
      de: 'Affiliates in Kenia können Angebote in allen Verticals des Netzwerks schalten, mit demselben Tracking, Register und derselben manuellen Prüfung der Auszahlungen wie in jedem anderen Land. Auszahlungen erfolgen manuell und werden von einem Administrator genehmigt, standardmäßig Net30 – derselbe Zeitplan, wo auch immer Sie sind.',
    },
    region: 'Africa',
    subregion: 'Eastern Africa',
    currencyCode: 'KES',
    currencyName: 'Kenyan shilling',
    languages: ['English', 'Swahili'],
    featured: true,
  },
  {
    code: 'tr',
    name: { en: 'Türkiye', es: 'Turquía', pt: 'Turquia', fr: 'Turquie', de: 'Türkei' },
    intro: {
      en: 'Affiliates in Türkiye can promote direct CPA offers or send traffic through one SmartLink. Applications are reviewed by our team, and every conversion is reviewed before it becomes payable.',
      es: 'Los afiliados en Turquía pueden promocionar ofertas CPA directas o enviar tráfico a través de un solo SmartLink. Nuestro equipo revisa las solicitudes, y cada conversión se revisa antes de volverse pagadera.',
      pt: 'Os afiliados na Turquia podem promover ofertas de CPA diretas ou enviar tráfego por um único SmartLink. Nossa equipe analisa as inscrições, e cada conversão é revisada antes de se tornar pagável.',
      fr: 'Les affiliés en Turquie peuvent promouvoir des offres CPA directes ou envoyer leur trafic via un seul SmartLink. Les candidatures sont examinées par notre équipe, et chaque conversion est examinée avant de devenir payable.',
      de: 'Affiliates in der Türkei können direkte CPA-Angebote bewerben oder Traffic über einen einzigen SmartLink senden. Bewerbungen werden von unserem Team geprüft, und jede Conversion wird geprüft, bevor sie zahlbar wird.',
    },
    region: 'Asia',
    subregion: 'Western Asia',
    currencyCode: 'TRY',
    currencyName: 'Turkish lira',
    languages: ['Turkish'],
    featured: true,
  },
  {
    code: 'sa',
    name: { en: 'Saudi Arabia', es: 'Arabia Saudí', pt: 'Arábia Saudita', fr: 'Arabie saoudite', de: 'Saudi-Arabien' },
    intro: {
      en: 'Affiliates in Saudi Arabia can run direct CPA offers or route mixed traffic through one SmartLink. Every click is counted as yours, and every sale is linked back to your link — with commissions recorded in a ledger you can check.',
      es: 'Los afiliados en Arabia Saudí pueden promocionar ofertas CPA directas o enviar el tráfico mixto a través de un solo SmartLink. Cada clic cuenta como tuyo y cada venta se vincula a tu enlace, con las comisiones registradas en un libro contable que puedes revisar.',
      pt: 'Os afiliados na Arábia Saudita podem promover ofertas de CPA diretas ou enviar o tráfego misto por um único SmartLink. Cada clique conta como seu e cada venda se vincula ao seu link, com as comissões registradas em um livro-razão que você pode verificar.',
      fr: 'Les affiliés en Arabie saoudite peuvent diffuser des offres CPA directes ou envoyer leur trafic mixte via un seul SmartLink. Chaque clic est compté comme le vôtre, et chaque vente est liée à votre lien — avec des commissions enregistrées dans un registre que vous pouvez vérifier.',
      de: 'Affiliates in Saudi-Arabien können direkte CPA-Angebote schalten oder gemischten Traffic über einen einzigen SmartLink leiten. Jeder Klick zählt als Ihrer, und jeder Verkauf ist mit Ihrem Link verknüpft – die Provisionen werden in einem Register erfasst, das Sie prüfen können.',
    },
    region: 'Asia',
    subregion: 'Western Asia',
    currencyCode: 'SAR',
    currencyName: 'Saudi riyal',
    languages: ['Arabic'],
    featured: true,
  },
  {
    code: 'ae',
    name: { en: 'United Arab Emirates', es: 'Emiratos Árabes Unidos', pt: 'Emirados Árabes Unidos', fr: 'Émirats arabes unis', de: 'Vereinigte Arabische Emirate' },
    intro: {
      en: 'Affiliates in the United Arab Emirates can join the network, apply to offers and earn on attributed conversions. Each offer states its caps, traffic rules and conversion definition up front, so you only run traffic the advertiser actually wants from the United Arab Emirates.',
      es: 'Los afiliados en Emiratos Árabes Unidos pueden unirse a la red, solicitar ofertas y ganar con conversiones atribuidas. Cada oferta indica sus límites, reglas de tráfico y definición de conversión desde el principio, así que solo promocionas el tráfico que el anunciante realmente quiere de Emiratos Árabes Unidos.',
      pt: 'Os afiliados nos Emirados Árabes Unidos podem entrar na rede, candidatar-se a ofertas e ganhar com conversões atribuídas. Cada oferta indica seus limites, regras de tráfego e definição de conversão desde o início, para que você só promova o tráfego que o anunciante realmente deseja.',
      fr: 'Les affiliés aux Émirats arabes unis peuvent rejoindre le réseau, postuler à des offres et gagner sur les conversions attribuées. Chaque offre indique dès le départ ses plafonds, ses règles de trafic et la définition de la conversion, pour que vous ne diffusiez que le trafic que l’annonceur souhaite vraiment recevoir des Émirats arabes unis.',
      de: 'Affiliates in den Vereinigten Arabischen Emiraten können dem Netzwerk beitreten, sich für Angebote bewerben und mit zugeordneten Conversions verdienen. Jedes Angebot gibt seine Caps, Traffic-Regeln und die Definition der Conversion von vornherein an, sodass Sie nur Traffic schalten, den der Werbetreibende aus den Vereinigten Arabischen Emiraten tatsächlich will.',
    },
    region: 'Asia',
    subregion: 'Western Asia',
    currencyCode: 'AED',
    currencyName: 'United Arab Emirates dirham',
    languages: ['Arabic'],
    featured: true,
  },
  {
    code: 'nl',
    name: { en: 'Netherlands', es: 'Países Bajos', pt: 'Holanda', fr: 'Pays-Bas', de: 'Niederlande' },
    intro: {
      en: 'Affiliates in the Netherlands can run offers across the network’s verticals, with the same tracking, ledger and manual payout review as every other country. Payouts are manual and admin-approved, Net30 by default — the same schedule wherever you are.',
      es: 'Los afiliados en Países Bajos pueden promocionar ofertas en todas las verticales de la red, con el mismo seguimiento, libro contable y revisión manual de pagos que en cualquier otro país. Los pagos son manuales y aprobados por un administrador, Net30 por defecto: el mismo calendario estés donde estés.',
      pt: 'Os afiliados na Holanda podem promover ofertas em todas as verticais da rede, com o mesmo rastreamento, livro-razão e revisão manual de pagamentos de qualquer outro país. Os pagamentos são manuais e aprovados por um administrador, Net30 por padrão: o mesmo cronograma onde quer que você esteja.',
      fr: 'Les affiliés aux Pays-Bas peuvent diffuser des offres dans toutes les verticales du réseau, avec le même suivi, le même registre et le même examen manuel des paiements que dans tous les autres pays. Les paiements sont manuels et approuvés par un administrateur, Net30 par défaut — le même calendrier où que vous soyez.',
      de: 'Affiliates in den Niederlanden können Angebote in allen Verticals des Netzwerks schalten, mit demselben Tracking, Register und derselben manuellen Prüfung der Auszahlungen wie in jedem anderen Land. Auszahlungen erfolgen manuell und werden von einem Administrator genehmigt, standardmäßig Net30 – derselbe Zeitplan, wo auch immer Sie sind.',
    },
    region: 'Europe',
    subregion: 'Western Europe',
    currencyCode: 'EUR',
    currencyName: 'Euro',
    languages: ['Dutch'],
    featured: true,
  },
  {
    code: 'pl',
    name: { en: 'Poland', es: 'Polonia', pt: 'Polónia', fr: 'Pologne', de: 'Polen' },
    intro: {
      en: 'Affiliates in Poland can promote direct CPA offers or send traffic through one SmartLink. Applications are reviewed by our team, and every conversion is reviewed before it becomes payable.',
      es: 'Los afiliados en Polonia pueden promocionar ofertas CPA directas o enviar tráfico a través de un solo SmartLink. Nuestro equipo revisa las solicitudes, y cada conversión se revisa antes de volverse pagadera.',
      pt: 'Os afiliados na Polónia podem promover ofertas de CPA diretas ou enviar tráfego por um único SmartLink. Nossa equipe analisa as inscrições, e cada conversão é revisada antes de se tornar pagável.',
      fr: 'Les affiliés en Pologne peuvent promouvoir des offres CPA directes ou envoyer leur trafic via un seul SmartLink. Les candidatures sont examinées par notre équipe, et chaque conversion est examinée avant de devenir payable.',
      de: 'Affiliates in Polen können direkte CPA-Angebote bewerben oder Traffic über einen einzigen SmartLink senden. Bewerbungen werden von unserem Team geprüft, und jede Conversion wird geprüft, bevor sie zahlbar wird.',
    },
    region: 'Europe',
    subregion: 'Central Europe',
    currencyCode: 'PLN',
    currencyName: 'Polish złoty',
    languages: ['Polish'],
    featured: true,
  },
  // Non-featured countries: names, region, currency and languages from
  // the dataset; no written intro — the page renders the shared template.
  { code: 'af', name: { en: 'Afghanistan', es: 'Afganistán', pt: 'Afeganistão', fr: 'Afghanistan', de: 'Afghanistan' }, region: 'Asia', subregion: 'Southern Asia', currencyCode: 'AFN', currencyName: 'Afghan afghani', languages: ['Dari', 'Pashto', 'Turkmen'] },
  { code: 'al', name: { en: 'Albania', es: 'Albania', pt: 'Albânia', fr: 'Albanie', de: 'Albanien' }, region: 'Europe', subregion: 'Southeast Europe', currencyCode: 'ALL', currencyName: 'Albanian lek', languages: ['Albanian'] },
  { code: 'dz', name: { en: 'Algeria', es: 'Argelia', pt: 'Argélia', fr: 'Algérie', de: 'Algerien' }, region: 'Africa', subregion: 'Northern Africa', currencyCode: 'DZD', currencyName: 'Algerian dinar', languages: ['Arabic'] },
  { code: 'ad', name: { en: 'Andorra', es: 'Andorra', pt: 'Andorra', fr: 'Andorre', de: 'Andorra' }, region: 'Europe', subregion: 'Southern Europe', currencyCode: 'EUR', currencyName: 'Euro', languages: ['Catalan'] },
  { code: 'ao', name: { en: 'Angola', es: 'Angola', pt: 'Angola', fr: 'Angola', de: 'Angola' }, region: 'Africa', subregion: 'Middle Africa', currencyCode: 'AOA', currencyName: 'Angolan kwanza', languages: ['Portuguese'] },
  { code: 'ag', name: { en: 'Antigua and Barbuda', es: 'Antigua y Barbuda', pt: 'Antígua e Barbuda', fr: 'Antigua-et-Barbuda', de: 'Antigua und Barbuda' }, region: 'Americas', subregion: 'Caribbean', currencyCode: 'XCD', currencyName: 'Eastern Caribbean dollar', languages: ['English'] },
  { code: 'am', name: { en: 'Armenia', es: 'Armenia', pt: 'Arménia', fr: 'Arménie', de: 'Armenien' }, region: 'Asia', subregion: 'Western Asia', currencyCode: 'AMD', currencyName: 'Armenian dram', languages: ['Armenian'] },
  { code: 'at', name: { en: 'Austria', es: 'Austria', pt: 'Áustria', fr: 'Autriche', de: 'Österreich' }, region: 'Europe', subregion: 'Central Europe', currencyCode: 'EUR', currencyName: 'Euro', languages: ['Austro-Bavarian German'] },
  { code: 'az', name: { en: 'Azerbaijan', es: 'Azerbaiyán', pt: 'Azerbeijão', fr: 'Azerbaïdjan', de: 'Aserbaidschan' }, region: 'Asia', subregion: 'Western Asia', currencyCode: 'AZN', currencyName: 'Azerbaijani manat', languages: ['Azerbaijani', 'Russian'] },
  { code: 'bs', name: { en: 'Bahamas', es: 'Bahamas', pt: 'Bahamas', fr: 'Bahamas', de: 'Bahamas' }, region: 'Americas', subregion: 'Caribbean', currencyCode: 'BSD', currencyName: 'Bahamian dollar', languages: ['English'] },
  { code: 'bh', name: { en: 'Bahrain', es: 'Bahrein', pt: 'Bahrein', fr: 'Bahreïn', de: 'Bahrain' }, region: 'Asia', subregion: 'Western Asia', currencyCode: 'BHD', currencyName: 'Bahraini dinar', languages: ['Arabic'] },
  { code: 'bb', name: { en: 'Barbados', es: 'Barbados', pt: 'Barbados', fr: 'Barbade', de: 'Barbados' }, region: 'Americas', subregion: 'Caribbean', currencyCode: 'BBD', currencyName: 'Barbadian dollar', languages: ['English'] },
  { code: 'by', name: { en: 'Belarus', es: 'Bielorrusia', pt: 'Bielorússia', fr: 'Biélorussie', de: 'Belarus' }, region: 'Europe', subregion: 'Eastern Europe', currencyCode: 'BYN', currencyName: 'Belarusian ruble', languages: ['Belarusian', 'Russian'] },
  { code: 'be', name: { en: 'Belgium', es: 'Bélgica', pt: 'Bélgica', fr: 'Belgique', de: 'Belgien' }, region: 'Europe', subregion: 'Western Europe', currencyCode: 'EUR', currencyName: 'Euro', languages: ['Dutch', 'French', 'German'] },
  { code: 'bz', name: { en: 'Belize', es: 'Belice', pt: 'Belize', fr: 'Belize', de: 'Belize' }, region: 'Americas', subregion: 'Central America', currencyCode: 'BZD', currencyName: 'Belize dollar', languages: ['Belizean Creole', 'English', 'Spanish'] },
  { code: 'bj', name: { en: 'Benin', es: 'Benín', pt: 'Benin', fr: 'Bénin', de: 'Benin' }, region: 'Africa', subregion: 'Western Africa', currencyCode: 'XOF', currencyName: 'West African CFA franc', languages: ['French'] },
  { code: 'bt', name: { en: 'Bhutan', es: 'Bután', pt: 'Butão', fr: 'Bhoutan', de: 'Bhutan' }, region: 'Asia', subregion: 'Southern Asia', currencyCode: 'BTN', currencyName: 'Bhutanese ngultrum', languages: ['Dzongkha'] },
  { code: 'bo', name: { en: 'Bolivia', es: 'Bolivia', pt: 'Bolívia', fr: 'Bolivie', de: 'Bolivien' }, region: 'Americas', subregion: 'South America', currencyCode: 'BOB', currencyName: 'Bolivian boliviano', languages: ['Aymara', 'Guaraní', 'Quechua', 'Spanish'] },
  { code: 'ba', name: { en: 'Bosnia and Herzegovina', es: 'Bosnia y Herzegovina', pt: 'Bósnia e Herzegovina', fr: 'Bosnie-Herzégovine', de: 'Bosnien und Herzegowina' }, region: 'Europe', subregion: 'Southeast Europe', currencyCode: 'BAM', currencyName: 'Bosnia and Herzegovina convertible mark', languages: ['Bosnian', 'Croatian', 'Serbian'] },
  { code: 'bw', name: { en: 'Botswana', es: 'Botswana', pt: 'Botswana', fr: 'Botswana', de: 'Botswana' }, region: 'Africa', subregion: 'Southern Africa', currencyCode: 'BWP', currencyName: 'Botswana pula', languages: ['English', 'Tswana'] },
  { code: 'bn', name: { en: 'Brunei', es: 'Brunei', pt: 'Brunei', fr: 'Brunéi', de: 'Brunei' }, region: 'Asia', subregion: 'South-Eastern Asia', currencyCode: 'BND', currencyName: 'Brunei dollar', languages: ['Malay'] },
  { code: 'bg', name: { en: 'Bulgaria', es: 'Bulgaria', pt: 'Bulgária', fr: 'Bulgarie', de: 'Bulgarien' }, region: 'Europe', subregion: 'Southeast Europe', currencyCode: 'EUR', currencyName: 'Euro', languages: ['Bulgarian'] },
  { code: 'bf', name: { en: 'Burkina Faso', es: 'Burkina Faso', pt: 'Burkina Faso', fr: 'Burkina Faso', de: 'Burkina Faso' }, region: 'Africa', subregion: 'Western Africa', currencyCode: 'XOF', currencyName: 'West African CFA franc', languages: ['French'] },
  { code: 'bi', name: { en: 'Burundi', es: 'Burundi', pt: 'Burundi', fr: 'Burundi', de: 'Burundi' }, region: 'Africa', subregion: 'Eastern Africa', currencyCode: 'BIF', currencyName: 'Burundian franc', languages: ['French', 'Kirundi'] },
  { code: 'kh', name: { en: 'Cambodia', es: 'Camboya', pt: 'Camboja', fr: 'Cambodge', de: 'Kambodscha' }, region: 'Asia', subregion: 'South-Eastern Asia', currencyCode: 'KHR', currencyName: 'Cambodian riel', languages: ['Khmer'] },
  { code: 'cm', name: { en: 'Cameroon', es: 'Camerún', pt: 'Camarões', fr: 'Cameroun', de: 'Kamerun' }, region: 'Africa', subregion: 'Middle Africa', currencyCode: 'XAF', currencyName: 'Central African CFA franc', languages: ['English', 'French'] },
  { code: 'cv', name: { en: 'Cape Verde', es: 'Cabo Verde', pt: 'Cabo Verde', fr: 'Cap-Vert', de: 'Kap Verde' }, region: 'Africa', subregion: 'Western Africa', currencyCode: 'CVE', currencyName: 'Cape Verdean escudo', languages: ['Portuguese'] },
  { code: 'cf', name: { en: 'Central African Republic', es: 'República Centroafricana', pt: 'República Centro-Africana', fr: 'République centrafricaine', de: 'Zentralafrikanische Republik' }, region: 'Africa', subregion: 'Middle Africa', currencyCode: 'XAF', currencyName: 'Central African CFA franc', languages: ['French', 'Sango'] },
  { code: 'td', name: { en: 'Chad', es: 'Chad', pt: 'Chade', fr: 'Tchad', de: 'Tschad' }, region: 'Africa', subregion: 'Middle Africa', currencyCode: 'XAF', currencyName: 'Central African CFA franc', languages: ['Arabic', 'French'] },
  { code: 'cl', name: { en: 'Chile', es: 'Chile', pt: 'Chile', fr: 'Chili', de: 'Chile' }, region: 'Americas', subregion: 'South America', currencyCode: 'CLP', currencyName: 'Chilean peso', languages: ['Spanish'] },
  { code: 'cn', name: { en: 'China', es: 'China', pt: 'China', fr: 'Chine', de: 'China' }, region: 'Asia', subregion: 'Eastern Asia', currencyCode: 'CNY', currencyName: 'Chinese yuan', languages: ['Chinese'] },
  { code: 'co', name: { en: 'Colombia', es: 'Colombia', pt: 'Colômbia', fr: 'Colombie', de: 'Kolumbien' }, region: 'Americas', subregion: 'South America', currencyCode: 'COP', currencyName: 'Colombian peso', languages: ['Spanish'] },
  { code: 'km', name: { en: 'Comoros', es: 'Comoras', pt: 'Comores', fr: 'Comores', de: 'Komoren' }, region: 'Africa', subregion: 'Eastern Africa', currencyCode: 'KMF', currencyName: 'Comorian franc', languages: ['Arabic', 'Comorian', 'French'] },
  { code: 'cg', name: { en: 'Congo', es: 'Congo', pt: 'Congo', fr: 'Congo', de: 'Kongo' }, region: 'Africa', subregion: 'Middle Africa', currencyCode: 'XAF', currencyName: 'Central African CFA franc', languages: ['French', 'Kikongo', 'Lingala'] },
  { code: 'cr', name: { en: 'Costa Rica', es: 'Costa Rica', pt: 'Costa Rica', fr: 'Costa Rica', de: 'Costa Rica' }, region: 'Americas', subregion: 'Central America', currencyCode: 'CRC', currencyName: 'Costa Rican colón', languages: ['Spanish'] },
  { code: 'hr', name: { en: 'Croatia', es: 'Croacia', pt: 'Croácia', fr: 'Croatie', de: 'Kroatien' }, region: 'Europe', subregion: 'Southeast Europe', currencyCode: 'EUR', currencyName: 'Euro', languages: ['Croatian'] },
  { code: 'cu', name: { en: 'Cuba', es: 'Cuba', pt: 'Cuba', fr: 'Cuba', de: 'Kuba' }, region: 'Americas', subregion: 'Caribbean', currencyCode: 'CUP', currencyName: 'Cuban peso', languages: ['Spanish'] },
  { code: 'cy', name: { en: 'Cyprus', es: 'Chipre', pt: 'Chipre', fr: 'Chypre', de: 'Zypern' }, region: 'Europe', subregion: 'Southern Europe', currencyCode: 'EUR', currencyName: 'Euro', languages: ['Greek', 'Turkish'] },
  { code: 'cz', name: { en: 'Czechia', es: 'Chequia', pt: 'Chéquia', fr: 'Tchéquie', de: 'Tschechien' }, region: 'Europe', subregion: 'Central Europe', currencyCode: 'CZK', currencyName: 'Czech koruna', languages: ['Czech', 'Slovak'] },
  { code: 'cd', name: { en: 'DR Congo', es: 'Congo (Rep. Dem.)', pt: 'República Democrática do Congo', fr: 'République démocratique du Congo', de: 'DR Kongo' }, region: 'Africa', subregion: 'Middle Africa', currencyCode: 'CDF', currencyName: 'Congolese franc', languages: ['French', 'Kikongo', 'Lingala', 'Swahili', 'Tshiluba'] },
  { code: 'dk', name: { en: 'Denmark', es: 'Dinamarca', pt: 'Dinamarca', fr: 'Danemark', de: 'Dänemark' }, region: 'Europe', subregion: 'Northern Europe', currencyCode: 'DKK', currencyName: 'Danish krone', languages: ['Danish'] },
  { code: 'dj', name: { en: 'Djibouti', es: 'Djibouti', pt: 'Djibouti', fr: 'Djibouti', de: 'Dschibuti' }, region: 'Africa', subregion: 'Eastern Africa', currencyCode: 'DJF', currencyName: 'Djiboutian franc', languages: ['Arabic', 'French'] },
  { code: 'dm', name: { en: 'Dominica', es: 'Dominica', pt: 'Dominica', fr: 'Dominique', de: 'Dominica' }, region: 'Americas', subregion: 'Caribbean', currencyCode: 'XCD', currencyName: 'Eastern Caribbean dollar', languages: ['English'] },
  { code: 'do', name: { en: 'Dominican Republic', es: 'República Dominicana', pt: 'República Dominicana', fr: 'République dominicaine', de: 'Dominikanische Republik' }, region: 'Americas', subregion: 'Caribbean', currencyCode: 'DOP', currencyName: 'Dominican peso', languages: ['Spanish'] },
  { code: 'ec', name: { en: 'Ecuador', es: 'Ecuador', pt: 'Equador', fr: 'Équateur', de: 'Ecuador' }, region: 'Americas', subregion: 'South America', currencyCode: 'USD', currencyName: 'United States dollar', languages: ['Spanish'] },
  { code: 'sv', name: { en: 'El Salvador', es: 'El Salvador', pt: 'El Salvador', fr: 'Salvador', de: 'El Salvador' }, region: 'Americas', subregion: 'Central America', currencyCode: 'USD', currencyName: 'United States dollar', languages: ['Spanish'] },
  { code: 'gq', name: { en: 'Equatorial Guinea', es: 'Guinea Ecuatorial', pt: 'Guiné Equatorial', fr: 'Guinée équatoriale', de: 'Äquatorialguinea' }, region: 'Africa', subregion: 'Middle Africa', currencyCode: 'XAF', currencyName: 'Central African CFA franc', languages: ['French', 'Portuguese', 'Spanish'] },
  { code: 'er', name: { en: 'Eritrea', es: 'Eritrea', pt: 'Eritreia', fr: 'Érythrée', de: 'Eritrea' }, region: 'Africa', subregion: 'Eastern Africa', currencyCode: 'ERN', currencyName: 'Eritrean nakfa', languages: ['Arabic', 'English', 'Tigrinya'] },
  { code: 'ee', name: { en: 'Estonia', es: 'Estonia', pt: 'Estónia', fr: 'Estonie', de: 'Estland' }, region: 'Europe', subregion: 'Northern Europe', currencyCode: 'EUR', currencyName: 'Euro', languages: ['Estonian'] },
  { code: 'sz', name: { en: 'Eswatini', es: 'Esuatini', pt: 'Essuatíni', fr: 'Eswatini', de: 'Eswatini' }, region: 'Africa', subregion: 'Southern Africa', currencyCode: 'SZL', currencyName: 'Swazi lilangeni', languages: ['English', 'Swazi'] },
  { code: 'et', name: { en: 'Ethiopia', es: 'Etiopía', pt: 'Etiópia', fr: 'Éthiopie', de: 'Äthiopien' }, region: 'Africa', subregion: 'Eastern Africa', currencyCode: 'ETB', currencyName: 'Ethiopian birr', languages: ['Amharic'] },
  { code: 'fj', name: { en: 'Fiji', es: 'Fiyi', pt: 'Fiji', fr: 'Fidji', de: 'Fidschi' }, region: 'Oceania', subregion: 'Melanesia', currencyCode: 'FJD', currencyName: 'Fijian dollar', languages: ['English', 'Fiji Hindi', 'Fijian'] },
  { code: 'fi', name: { en: 'Finland', es: 'Finlandia', pt: 'Finlândia', fr: 'Finlande', de: 'Finnland' }, region: 'Europe', subregion: 'Northern Europe', currencyCode: 'EUR', currencyName: 'Euro', languages: ['Finnish', 'Swedish'] },
  { code: 'ga', name: { en: 'Gabon', es: 'Gabón', pt: 'Gabão', fr: 'Gabon', de: 'Gabun' }, region: 'Africa', subregion: 'Middle Africa', currencyCode: 'XAF', currencyName: 'Central African CFA franc', languages: ['French'] },
  { code: 'gm', name: { en: 'Gambia', es: 'Gambia', pt: 'Gâmbia', fr: 'Gambie', de: 'Gambia' }, region: 'Africa', subregion: 'Western Africa', currencyCode: 'GMD', currencyName: 'dalasi', languages: ['English'] },
  { code: 'ge', name: { en: 'Georgia', es: 'Georgia', pt: 'Geórgia', fr: 'Géorgie', de: 'Georgien' }, region: 'Asia', subregion: 'Western Asia', currencyCode: 'GEL', currencyName: 'lari', languages: ['Georgian'] },
  { code: 'gh', name: { en: 'Ghana', es: 'Ghana', pt: 'Gana', fr: 'Ghana', de: 'Ghana' }, region: 'Africa', subregion: 'Western Africa', currencyCode: 'GHS', currencyName: 'Ghanaian cedi', languages: ['English'] },
  { code: 'gr', name: { en: 'Greece', es: 'Grecia', pt: 'Grécia', fr: 'Grèce', de: 'Griechenland' }, region: 'Europe', subregion: 'Southern Europe', currencyCode: 'EUR', currencyName: 'Euro', languages: ['Greek'] },
  { code: 'gd', name: { en: 'Grenada', es: 'Grenada', pt: 'Granada', fr: 'Grenade', de: 'Grenada' }, region: 'Americas', subregion: 'Caribbean', currencyCode: 'XCD', currencyName: 'Eastern Caribbean dollar', languages: ['English'] },
  { code: 'gt', name: { en: 'Guatemala', es: 'Guatemala', pt: 'Guatemala', fr: 'Guatemala', de: 'Guatemala' }, region: 'Americas', subregion: 'Central America', currencyCode: 'GTQ', currencyName: 'Guatemalan quetzal', languages: ['Spanish'] },
  { code: 'gn', name: { en: 'Guinea', es: 'Guinea', pt: 'Guiné', fr: 'Guinée', de: 'Guinea' }, region: 'Africa', subregion: 'Western Africa', currencyCode: 'GNF', currencyName: 'Guinean franc', languages: ['French'] },
  { code: 'gw', name: { en: 'Guinea-Bissau', es: 'Guinea-Bisáu', pt: 'Guiné-Bissau', fr: 'Guinée-Bissau', de: 'Guinea-Bissau' }, region: 'Africa', subregion: 'Western Africa', currencyCode: 'XOF', currencyName: 'West African CFA franc', languages: ['Portuguese', 'Upper Guinea Creole'] },
  { code: 'gy', name: { en: 'Guyana', es: 'Guyana', pt: 'Guiana', fr: 'Guyana', de: 'Guyana' }, region: 'Americas', subregion: 'South America', currencyCode: 'GYD', currencyName: 'Guyanese dollar', languages: ['English'] },
  { code: 'ht', name: { en: 'Haiti', es: 'Haití', pt: 'Haiti', fr: 'Haïti', de: 'Haiti' }, region: 'Americas', subregion: 'Caribbean', currencyCode: 'HTG', currencyName: 'Haitian gourde', languages: ['French', 'Haitian Creole'] },
  { code: 'hn', name: { en: 'Honduras', es: 'Honduras', pt: 'Honduras', fr: 'Honduras', de: 'Honduras' }, region: 'Americas', subregion: 'Central America', currencyCode: 'HNL', currencyName: 'Honduran lempira', languages: ['Spanish'] },
  { code: 'hu', name: { en: 'Hungary', es: 'Hungría', pt: 'Hungria', fr: 'Hongrie', de: 'Ungarn' }, region: 'Europe', subregion: 'Central Europe', currencyCode: 'HUF', currencyName: 'Hungarian forint', languages: ['Hungarian'] },
  { code: 'is', name: { en: 'Iceland', es: 'Islandia', pt: 'Islândia', fr: 'Islande', de: 'Island' }, region: 'Europe', subregion: 'Northern Europe', currencyCode: 'ISK', currencyName: 'Icelandic króna', languages: ['Icelandic'] },
  { code: 'ir', name: { en: 'Iran', es: 'Iran', pt: 'Irão', fr: 'Iran', de: 'Iran' }, region: 'Asia', subregion: 'Southern Asia', currencyCode: 'IRR', currencyName: 'Iranian rial', languages: ['Persian (Farsi)'] },
  { code: 'iq', name: { en: 'Iraq', es: 'Irak', pt: 'Iraque', fr: 'Irak', de: 'Irak' }, region: 'Asia', subregion: 'Western Asia', currencyCode: 'IQD', currencyName: 'Iraqi dinar', languages: ['Arabic', 'Aramaic', 'Sorani'] },
  { code: 'ie', name: { en: 'Ireland', es: 'Irlanda', pt: 'Irlanda', fr: 'Irlande', de: 'Irland' }, region: 'Europe', subregion: 'Northern Europe', currencyCode: 'EUR', currencyName: 'Euro', languages: ['English', 'Irish'] },
  { code: 'il', name: { en: 'Israel', es: 'Israel', pt: 'Israel', fr: 'Israël', de: 'Israel' }, region: 'Asia', subregion: 'Western Asia', currencyCode: 'ILS', currencyName: 'Israeli new shekel', languages: ['Arabic', 'Hebrew'] },
  { code: 'it', name: { en: 'Italy', es: 'Italia', pt: 'Itália', fr: 'Italie', de: 'Italien' }, region: 'Europe', subregion: 'Southern Europe', currencyCode: 'EUR', currencyName: 'Euro', languages: ['Italian'] },
  { code: 'ci', name: { en: 'Ivory Coast', es: 'Costa de Marfil', pt: 'Costa do Marfim', fr: "Côte d'Ivoire", de: 'Elfenbeinküste' }, region: 'Africa', subregion: 'Western Africa', currencyCode: 'XOF', currencyName: 'West African CFA franc', languages: ['French'] },
  { code: 'jm', name: { en: 'Jamaica', es: 'Jamaica', pt: 'Jamaica', fr: 'Jamaïque', de: 'Jamaika' }, region: 'Americas', subregion: 'Caribbean', currencyCode: 'JMD', currencyName: 'Jamaican dollar', languages: ['English', 'Jamaican Patois'] },
  { code: 'jo', name: { en: 'Jordan', es: 'Jordania', pt: 'Jordânia', fr: 'Jordanie', de: 'Jordanien' }, region: 'Asia', subregion: 'Western Asia', currencyCode: 'JOD', currencyName: 'Jordanian dinar', languages: ['Arabic'] },
  { code: 'kz', name: { en: 'Kazakhstan', es: 'Kazajistán', pt: 'Cazaquistão', fr: 'Kazakhstan', de: 'Kasachstan' }, region: 'Asia', subregion: 'Central Asia', currencyCode: 'KZT', currencyName: 'Kazakhstani tenge', languages: ['Kazakh', 'Russian'] },
  { code: 'ki', name: { en: 'Kiribati', es: 'Kiribati', pt: 'Kiribati', fr: 'Kiribati', de: 'Kiribati' }, region: 'Oceania', subregion: 'Micronesia', currencyCode: 'AUD', currencyName: 'Australian dollar', languages: ['English', 'Gilbertese'] },
  { code: 'kw', name: { en: 'Kuwait', es: 'Kuwait', pt: 'Kuwait', fr: 'Koweït', de: 'Kuwait' }, region: 'Asia', subregion: 'Western Asia', currencyCode: 'KWD', currencyName: 'Kuwaiti dinar', languages: ['Arabic'] },
  { code: 'kg', name: { en: 'Kyrgyzstan', es: 'Kirguizistán', pt: 'Quirguistão', fr: 'Kirghizistan', de: 'Kirgisistan' }, region: 'Asia', subregion: 'Central Asia', currencyCode: 'KGS', currencyName: 'Kyrgyzstani som', languages: ['Kyrgyz', 'Russian'] },
  { code: 'la', name: { en: 'Laos', es: 'Laos', pt: 'Laos', fr: 'Laos', de: 'Laos' }, region: 'Asia', subregion: 'South-Eastern Asia', currencyCode: 'LAK', currencyName: 'Lao kip', languages: ['Lao'] },
  { code: 'lv', name: { en: 'Latvia', es: 'Letonia', pt: 'Letónia', fr: 'Lettonie', de: 'Lettland' }, region: 'Europe', subregion: 'Northern Europe', currencyCode: 'EUR', currencyName: 'Euro', languages: ['Latvian'] },
  { code: 'lb', name: { en: 'Lebanon', es: 'Líbano', pt: 'Líbano', fr: 'Liban', de: 'Libanon' }, region: 'Asia', subregion: 'Western Asia', currencyCode: 'LBP', currencyName: 'Lebanese pound', languages: ['Arabic', 'French'] },
  { code: 'ls', name: { en: 'Lesotho', es: 'Lesotho', pt: 'Lesoto', fr: 'Lesotho', de: 'Lesotho' }, region: 'Africa', subregion: 'Southern Africa', currencyCode: 'LSL', currencyName: 'Lesotho loti', languages: ['English', 'Sotho'] },
  { code: 'lr', name: { en: 'Liberia', es: 'Liberia', pt: 'Libéria', fr: 'Liberia', de: 'Liberia' }, region: 'Africa', subregion: 'Western Africa', currencyCode: 'LRD', currencyName: 'Liberian dollar', languages: ['English'] },
  { code: 'ly', name: { en: 'Libya', es: 'Libia', pt: 'Líbia', fr: 'Libye', de: 'Libyen' }, region: 'Africa', subregion: 'Northern Africa', currencyCode: 'LYD', currencyName: 'Libyan dinar', languages: ['Arabic'] },
  { code: 'li', name: { en: 'Liechtenstein', es: 'Liechtenstein', pt: 'Liechtenstein', fr: 'Liechtenstein', de: 'Liechtenstein' }, region: 'Europe', subregion: 'Western Europe', currencyCode: 'CHF', currencyName: 'Swiss franc', languages: ['German'] },
  { code: 'lt', name: { en: 'Lithuania', es: 'Lituania', pt: 'Lituânia', fr: 'Lituanie', de: 'Litauen' }, region: 'Europe', subregion: 'Northern Europe', currencyCode: 'EUR', currencyName: 'Euro', languages: ['Lithuanian'] },
  { code: 'lu', name: { en: 'Luxembourg', es: 'Luxemburgo', pt: 'Luxemburgo', fr: 'Luxembourg', de: 'Luxemburg' }, region: 'Europe', subregion: 'Western Europe', currencyCode: 'EUR', currencyName: 'Euro', languages: ['French', 'German', 'Luxembourgish'] },
  { code: 'mg', name: { en: 'Madagascar', es: 'Madagascar', pt: 'Madagáscar', fr: 'Madagascar', de: 'Madagaskar' }, region: 'Africa', subregion: 'Eastern Africa', currencyCode: 'MGA', currencyName: 'Malagasy ariary', languages: ['French', 'Malagasy'] },
  { code: 'mw', name: { en: 'Malawi', es: 'Malawi', pt: 'Malawi', fr: 'Malawi', de: 'Malawi' }, region: 'Africa', subregion: 'Eastern Africa', currencyCode: 'MWK', currencyName: 'Malawian kwacha', languages: ['Chewa', 'English'] },
  { code: 'mv', name: { en: 'Maldives', es: 'Maldivas', pt: 'Maldivas', fr: 'Maldives', de: 'Malediven' }, region: 'Asia', subregion: 'Southern Asia', currencyCode: 'MVR', currencyName: 'Maldivian rufiyaa', languages: ['Maldivian'] },
  { code: 'ml', name: { en: 'Mali', es: 'Mali', pt: 'Mali', fr: 'Mali', de: 'Mali' }, region: 'Africa', subregion: 'Western Africa', currencyCode: 'XOF', currencyName: 'West African CFA franc', languages: ['French'] },
  { code: 'mt', name: { en: 'Malta', es: 'Malta', pt: 'Malta', fr: 'Malte', de: 'Malta' }, region: 'Europe', subregion: 'Southern Europe', currencyCode: 'EUR', currencyName: 'Euro', languages: ['English', 'Maltese'] },
  { code: 'mh', name: { en: 'Marshall Islands', es: 'Islas Marshall', pt: 'Ilhas Marshall', fr: 'Îles Marshall', de: 'Marshallinseln' }, region: 'Oceania', subregion: 'Micronesia', currencyCode: 'USD', currencyName: 'United States dollar', languages: ['English', 'Marshallese'] },
  { code: 'mr', name: { en: 'Mauritania', es: 'Mauritania', pt: 'Mauritânia', fr: 'Mauritanie', de: 'Mauretanien' }, region: 'Africa', subregion: 'Western Africa', currencyCode: 'MRU', currencyName: 'Mauritanian ouguiya', languages: ['Arabic'] },
  { code: 'mu', name: { en: 'Mauritius', es: 'Mauricio', pt: 'Maurício', fr: 'Maurice', de: 'Mauritius' }, region: 'Africa', subregion: 'Eastern Africa', currencyCode: 'MUR', currencyName: 'Mauritian rupee', languages: ['English', 'French', 'Mauritian Creole'] },
  { code: 'fm', name: { en: 'Micronesia', es: 'Micronesia', pt: 'Micronésia', fr: 'Micronésie', de: 'Mikronesien' }, region: 'Oceania', subregion: 'Micronesia', currencyCode: null, currencyName: null, languages: ['English'] },
  { code: 'md', name: { en: 'Moldova', es: 'Moldavia', pt: 'Moldávia', fr: 'Moldavie', de: 'Moldau' }, region: 'Europe', subregion: 'Eastern Europe', currencyCode: 'MDL', currencyName: 'Moldovan leu', languages: ['Moldavian'] },
  { code: 'mc', name: { en: 'Monaco', es: 'Mónaco', pt: 'Mónaco', fr: 'Monaco', de: 'Monaco' }, region: 'Europe', subregion: 'Western Europe', currencyCode: 'EUR', currencyName: 'Euro', languages: ['French'] },
  { code: 'mn', name: { en: 'Mongolia', es: 'Mongolia', pt: 'Mongólia', fr: 'Mongolie', de: 'Mongolei' }, region: 'Asia', subregion: 'Eastern Asia', currencyCode: 'MNT', currencyName: 'Mongolian tögrög', languages: ['Mongolian'] },
  { code: 'me', name: { en: 'Montenegro', es: 'Montenegro', pt: 'Montenegro', fr: 'Monténégro', de: 'Montenegro' }, region: 'Europe', subregion: 'Southeast Europe', currencyCode: 'EUR', currencyName: 'Euro', languages: ['Montenegrin'] },
  { code: 'ma', name: { en: 'Morocco', es: 'Marruecos', pt: 'Marrocos', fr: 'Maroc', de: 'Marokko' }, region: 'Africa', subregion: 'Northern Africa', currencyCode: 'MAD', currencyName: 'Moroccan dirham', languages: ['Arabic', 'Berber'] },
  { code: 'mz', name: { en: 'Mozambique', es: 'Mozambique', pt: 'Moçambique', fr: 'Mozambique', de: 'Mosambik' }, region: 'Africa', subregion: 'Eastern Africa', currencyCode: 'MZN', currencyName: 'Mozambican metical', languages: ['Portuguese'] },
  { code: 'mm', name: { en: 'Myanmar', es: 'Myanmar', pt: 'Myanmar', fr: 'Birmanie', de: 'Myanmar' }, region: 'Asia', subregion: 'South-Eastern Asia', currencyCode: 'MMK', currencyName: 'Burmese kyat', languages: ['Burmese'] },
  { code: 'na', name: { en: 'Namibia', es: 'Namibia', pt: 'Namíbia', fr: 'Namibie', de: 'Namibia' }, region: 'Africa', subregion: 'Southern Africa', currencyCode: 'NAD', currencyName: 'Namibian dollar', languages: ['Afrikaans', 'English', 'German', 'Herero', 'Khoekhoe', 'Kwangali', 'Lozi', 'Ndonga', 'Tswana'] },
  { code: 'nr', name: { en: 'Nauru', es: 'Nauru', pt: 'Nauru', fr: 'Nauru', de: 'Nauru' }, region: 'Oceania', subregion: 'Micronesia', currencyCode: 'AUD', currencyName: 'Australian dollar', languages: ['English', 'Nauru'] },
  { code: 'np', name: { en: 'Nepal', es: 'Nepal', pt: 'Nepal', fr: 'Népal', de: 'Nepal' }, region: 'Asia', subregion: 'Southern Asia', currencyCode: 'NPR', currencyName: 'Nepalese rupee', languages: ['Nepali'] },
  { code: 'nz', name: { en: 'New Zealand', es: 'Nueva Zelanda', pt: 'Nova Zelândia', fr: 'Nouvelle-Zélande', de: 'Neuseeland' }, region: 'Oceania', subregion: 'Australia and New Zealand', currencyCode: 'NZD', currencyName: 'New Zealand dollar', languages: ['English', 'Māori', 'New Zealand Sign Language'] },
  { code: 'ni', name: { en: 'Nicaragua', es: 'Nicaragua', pt: 'Nicarágua', fr: 'Nicaragua', de: 'Nicaragua' }, region: 'Americas', subregion: 'Central America', currencyCode: 'NIO', currencyName: 'Nicaraguan córdoba', languages: ['Spanish'] },
  { code: 'ne', name: { en: 'Niger', es: 'Níger', pt: 'Níger', fr: 'Niger', de: 'Niger' }, region: 'Africa', subregion: 'Western Africa', currencyCode: 'XOF', currencyName: 'West African CFA franc', languages: ['French'] },
  { code: 'kp', name: { en: 'North Korea', es: 'Corea del Norte', pt: 'Coreia do Norte', fr: 'Corée du Nord', de: 'Nordkorea' }, region: 'Asia', subregion: 'Eastern Asia', currencyCode: 'KPW', currencyName: 'North Korean won', languages: ['Korean'] },
  { code: 'mk', name: { en: 'North Macedonia', es: 'Macedonia del Norte', pt: 'Macedónia do Norte', fr: 'Macédoine du Nord', de: 'Nordmazedonien' }, region: 'Europe', subregion: 'Southeast Europe', currencyCode: 'MKD', currencyName: 'denar', languages: ['Macedonian'] },
  { code: 'no', name: { en: 'Norway', es: 'Noruega', pt: 'Noruega', fr: 'Norvège', de: 'Norwegen' }, region: 'Europe', subregion: 'Northern Europe', currencyCode: 'NOK', currencyName: 'Norwegian krone', languages: ['Norwegian Bokmål', 'Norwegian Nynorsk', 'Sami'] },
  { code: 'om', name: { en: 'Oman', es: 'Omán', pt: 'Omã', fr: 'Oman', de: 'Oman' }, region: 'Asia', subregion: 'Western Asia', currencyCode: 'OMR', currencyName: 'Omani rial', languages: ['Arabic'] },
  { code: 'pw', name: { en: 'Palau', es: 'Palau', pt: 'Palau', fr: 'Palaos', de: 'Palau' }, region: 'Oceania', subregion: 'Micronesia', currencyCode: 'USD', currencyName: 'United States dollar', languages: ['English', 'Palauan'] },
  { code: 'pa', name: { en: 'Panama', es: 'Panamá', pt: 'Panamá', fr: 'Panama', de: 'Panama' }, region: 'Americas', subregion: 'Central America', currencyCode: 'PAB', currencyName: 'Panamanian balboa', languages: ['Spanish'] },
  { code: 'pg', name: { en: 'Papua New Guinea', es: 'Papúa Nueva Guinea', pt: 'Papua Nova Guiné', fr: 'Papouasie-Nouvelle-Guinée', de: 'Papua-Neuguinea' }, region: 'Oceania', subregion: 'Melanesia', currencyCode: 'PGK', currencyName: 'Papua New Guinean kina', languages: ['English', 'Hiri Motu', 'Tok Pisin'] },
  { code: 'py', name: { en: 'Paraguay', es: 'Paraguay', pt: 'Paraguai', fr: 'Paraguay', de: 'Paraguay' }, region: 'Americas', subregion: 'South America', currencyCode: 'PYG', currencyName: 'Paraguayan guaraní', languages: ['Guaraní', 'Spanish'] },
  { code: 'pe', name: { en: 'Peru', es: 'Perú', pt: 'Perú', fr: 'Pérou', de: 'Peru' }, region: 'Americas', subregion: 'South America', currencyCode: 'PEN', currencyName: 'Peruvian sol', languages: ['Aymara', 'Quechua', 'Spanish'] },
  { code: 'pt', name: { en: 'Portugal', es: 'Portugal', pt: 'Portugal', fr: 'Portugal', de: 'Portugal' }, region: 'Europe', subregion: 'Southern Europe', currencyCode: 'EUR', currencyName: 'Euro', languages: ['Portuguese'] },
  { code: 'qa', name: { en: 'Qatar', es: 'Catar', pt: 'Catar', fr: 'Qatar', de: 'Katar' }, region: 'Asia', subregion: 'Western Asia', currencyCode: 'QAR', currencyName: 'Qatari riyal', languages: ['Arabic'] },
  { code: 'ro', name: { en: 'Romania', es: 'Rumania', pt: 'Roménia', fr: 'Roumanie', de: 'Rumänien' }, region: 'Europe', subregion: 'Southeast Europe', currencyCode: 'RON', currencyName: 'Romanian leu', languages: ['Romanian'] },
  { code: 'ru', name: { en: 'Russia', es: 'Rusia', pt: 'Rússia', fr: 'Russie', de: 'Russland' }, region: 'Europe', subregion: 'Eastern Europe', currencyCode: 'RUB', currencyName: 'Russian ruble', languages: ['Russian'] },
  { code: 'rw', name: { en: 'Rwanda', es: 'Ruanda', pt: 'Ruanda', fr: 'Rwanda', de: 'Ruanda' }, region: 'Africa', subregion: 'Eastern Africa', currencyCode: 'RWF', currencyName: 'Rwandan franc', languages: ['English', 'French', 'Kinyarwanda'] },
  { code: 'kn', name: { en: 'Saint Kitts and Nevis', es: 'San Cristóbal y Nieves', pt: 'São Cristóvão e Nevis', fr: 'Saint-Christophe-et-Niévès', de: 'St. Kitts und Nevis' }, region: 'Americas', subregion: 'Caribbean', currencyCode: 'XCD', currencyName: 'Eastern Caribbean dollar', languages: ['English'] },
  { code: 'lc', name: { en: 'Saint Lucia', es: 'Santa Lucía', pt: 'Santa Lúcia', fr: 'Sainte-Lucie', de: 'St. Lucia' }, region: 'Americas', subregion: 'Caribbean', currencyCode: 'XCD', currencyName: 'Eastern Caribbean dollar', languages: ['English'] },
  { code: 'vc', name: { en: 'Saint Vincent and the Grenadines', es: 'San Vicente y Granadinas', pt: 'São Vincente e Granadinas', fr: 'Saint-Vincent-et-les-Grenadines', de: 'St. Vincent und die Grenadinen' }, region: 'Americas', subregion: 'Caribbean', currencyCode: 'XCD', currencyName: 'Eastern Caribbean dollar', languages: ['English'] },
  { code: 'ws', name: { en: 'Samoa', es: 'Samoa', pt: 'Samoa', fr: 'Samoa', de: 'Samoa' }, region: 'Oceania', subregion: 'Polynesia', currencyCode: 'WST', currencyName: 'Samoan tālā', languages: ['English', 'Samoan'] },
  { code: 'sm', name: { en: 'San Marino', es: 'San Marino', pt: 'San Marino', fr: 'Saint-Marin', de: 'San Marino' }, region: 'Europe', subregion: 'Southern Europe', currencyCode: 'EUR', currencyName: 'Euro', languages: ['Italian'] },
  { code: 'sn', name: { en: 'Senegal', es: 'Senegal', pt: 'Senegal', fr: 'Sénégal', de: 'Senegal' }, region: 'Africa', subregion: 'Western Africa', currencyCode: 'XOF', currencyName: 'West African CFA franc', languages: ['French'] },
  { code: 'rs', name: { en: 'Serbia', es: 'Serbia', pt: 'Sérvia', fr: 'Serbie', de: 'Serbien' }, region: 'Europe', subregion: 'Southeast Europe', currencyCode: 'RSD', currencyName: 'Serbian dinar', languages: ['Serbian'] },
  { code: 'sc', name: { en: 'Seychelles', es: 'Seychelles', pt: 'Seicheles', fr: 'Seychelles', de: 'Seychellen' }, region: 'Africa', subregion: 'Eastern Africa', currencyCode: 'SCR', currencyName: 'Seychellois rupee', languages: ['English', 'French', 'Seychellois Creole'] },
  { code: 'sl', name: { en: 'Sierra Leone', es: 'Sierra Leone', pt: 'Serra Leoa', fr: 'Sierra Leone', de: 'Sierra Leone' }, region: 'Africa', subregion: 'Western Africa', currencyCode: 'SLE', currencyName: 'Sierra Leonean leone', languages: ['English'] },
  { code: 'sk', name: { en: 'Slovakia', es: 'Eslovaquia', pt: 'Eslováquia', fr: 'Slovaquie', de: 'Slowakei' }, region: 'Europe', subregion: 'Central Europe', currencyCode: 'EUR', currencyName: 'Euro', languages: ['Slovak'] },
  { code: 'si', name: { en: 'Slovenia', es: 'Eslovenia', pt: 'Eslovénia', fr: 'Slovénie', de: 'Slowenien' }, region: 'Europe', subregion: 'Central Europe', currencyCode: 'EUR', currencyName: 'Euro', languages: ['Slovene'] },
  { code: 'sb', name: { en: 'Solomon Islands', es: 'Islas Salomón', pt: 'Ilhas Salomão', fr: 'Îles Salomon', de: 'Salomonen' }, region: 'Oceania', subregion: 'Melanesia', currencyCode: 'SBD', currencyName: 'Solomon Islands dollar', languages: ['English'] },
  { code: 'so', name: { en: 'Somalia', es: 'Somalia', pt: 'Somália', fr: 'Somalie', de: 'Somalia' }, region: 'Africa', subregion: 'Eastern Africa', currencyCode: 'SOS', currencyName: 'Somali shilling', languages: ['Arabic', 'Somali'] },
  { code: 'ss', name: { en: 'South Sudan', es: 'Sudán del Sur', pt: 'Sudão do Sul', fr: 'Soudan du Sud', de: 'Südsudan' }, region: 'Africa', subregion: 'Middle Africa', currencyCode: 'SSP', currencyName: 'South Sudanese pound', languages: ['English'] },
  { code: 'lk', name: { en: 'Sri Lanka', es: 'Sri Lanka', pt: 'Sri Lanka', fr: 'Sri Lanka', de: 'Sri Lanka' }, region: 'Asia', subregion: 'Southern Asia', currencyCode: 'LKR', currencyName: 'Sri Lankan rupee', languages: ['Sinhala', 'Tamil'] },
  { code: 'sd', name: { en: 'Sudan', es: 'Sudán', pt: 'Sudão', fr: 'Soudan', de: 'Sudan' }, region: 'Africa', subregion: 'Northern Africa', currencyCode: 'SDG', currencyName: 'Sudanese pound', languages: ['Arabic', 'English'] },
  { code: 'sr', name: { en: 'Suriname', es: 'Surinam', pt: 'Suriname', fr: 'Suriname', de: 'Suriname' }, region: 'Americas', subregion: 'South America', currencyCode: 'SRD', currencyName: 'Surinamese dollar', languages: ['Dutch'] },
  { code: 'se', name: { en: 'Sweden', es: 'Suecia', pt: 'Suécia', fr: 'Suède', de: 'Schweden' }, region: 'Europe', subregion: 'Northern Europe', currencyCode: 'SEK', currencyName: 'Swedish krona', languages: ['Swedish'] },
  { code: 'ch', name: { en: 'Switzerland', es: 'Suiza', pt: 'Suíça', fr: 'Suisse', de: 'Schweiz' }, region: 'Europe', subregion: 'Western Europe', currencyCode: 'CHF', currencyName: 'Swiss franc', languages: ['French', 'Italian', 'Romansh', 'Swiss German'] },
  { code: 'sy', name: { en: 'Syria', es: 'Siria', pt: 'Síria', fr: 'Syrie', de: 'Syrien' }, region: 'Asia', subregion: 'Western Asia', currencyCode: 'SYP', currencyName: 'Syrian pound', languages: ['Arabic'] },
  { code: 'st', name: { en: 'São Tomé and Príncipe', es: 'Santo Tomé y Príncipe', pt: 'São Tomé e Príncipe', fr: 'Sao Tomé-et-Principe', de: 'São Tomé und Príncipe' }, region: 'Africa', subregion: 'Middle Africa', currencyCode: 'STN', currencyName: 'São Tomé and Príncipe dobra', languages: ['Portuguese'] },
  { code: 'tj', name: { en: 'Tajikistan', es: 'Tayikistán', pt: 'Tajiquistão', fr: 'Tadjikistan', de: 'Tadschikistan' }, region: 'Asia', subregion: 'Central Asia', currencyCode: 'TJS', currencyName: 'Tajikistani somoni', languages: ['Russian', 'Tajik'] },
  { code: 'tz', name: { en: 'Tanzania', es: 'Tanzania', pt: 'Tanzânia', fr: 'Tanzanie', de: 'Tansania' }, region: 'Africa', subregion: 'Eastern Africa', currencyCode: 'TZS', currencyName: 'Tanzanian shilling', languages: ['English', 'Swahili'] },
  { code: 'tl', name: { en: 'Timor-Leste', es: 'Timor Oriental', pt: 'Timor-Leste', fr: 'Timor-Leste', de: 'Timor-Leste' }, region: 'Asia', subregion: 'South-Eastern Asia', currencyCode: 'USD', currencyName: 'United States dollar', languages: ['Portuguese', 'Tetum'] },
  { code: 'tg', name: { en: 'Togo', es: 'Togo', pt: 'Togo', fr: 'Togo', de: 'Togo' }, region: 'Africa', subregion: 'Western Africa', currencyCode: 'XOF', currencyName: 'West African CFA franc', languages: ['French'] },
  { code: 'to', name: { en: 'Tonga', es: 'Tonga', pt: 'Tonga', fr: 'Tonga', de: 'Tonga' }, region: 'Oceania', subregion: 'Polynesia', currencyCode: 'TOP', currencyName: 'Tongan paʻanga', languages: ['English', 'Tongan'] },
  { code: 'tt', name: { en: 'Trinidad and Tobago', es: 'Trinidad y Tobago', pt: 'Trinidade e Tobago', fr: 'Trinité-et-Tobago', de: 'Trinidad und Tobago' }, region: 'Americas', subregion: 'Caribbean', currencyCode: 'TTD', currencyName: 'Trinidad and Tobago dollar', languages: ['English'] },
  { code: 'tn', name: { en: 'Tunisia', es: 'Túnez', pt: 'Tunísia', fr: 'Tunisie', de: 'Tunesien' }, region: 'Africa', subregion: 'Northern Africa', currencyCode: 'TND', currencyName: 'Tunisian dinar', languages: ['Arabic'] },
  { code: 'tm', name: { en: 'Turkmenistan', es: 'Turkmenistán', pt: 'Turquemenistão', fr: 'Turkménistan', de: 'Turkmenistan' }, region: 'Asia', subregion: 'Central Asia', currencyCode: 'TMT', currencyName: 'Turkmenistan manat', languages: ['Russian', 'Turkmen'] },
  { code: 'tv', name: { en: 'Tuvalu', es: 'Tuvalu', pt: 'Tuvalu', fr: 'Tuvalu', de: 'Tuvalu' }, region: 'Oceania', subregion: 'Polynesia', currencyCode: 'AUD', currencyName: 'Australian dollar', languages: ['English', 'Tuvaluan'] },
  { code: 'ug', name: { en: 'Uganda', es: 'Uganda', pt: 'Uganda', fr: 'Ouganda', de: 'Uganda' }, region: 'Africa', subregion: 'Eastern Africa', currencyCode: 'UGX', currencyName: 'Ugandan shilling', languages: ['English', 'Swahili'] },
  { code: 'ua', name: { en: 'Ukraine', es: 'Ucrania', pt: 'Ucrânia', fr: 'Ukraine', de: 'Ukraine' }, region: 'Europe', subregion: 'Eastern Europe', currencyCode: 'UAH', currencyName: 'Ukrainian hryvnia', languages: ['Ukrainian'] },
  { code: 'uy', name: { en: 'Uruguay', es: 'Uruguay', pt: 'Uruguai', fr: 'Uruguay', de: 'Uruguay' }, region: 'Americas', subregion: 'South America', currencyCode: 'UYU', currencyName: 'Uruguayan peso', languages: ['Spanish'] },
  { code: 'uz', name: { en: 'Uzbekistan', es: 'Uzbekistán', pt: 'Uzbequistão', fr: 'Ouzbékistan', de: 'Usbekistan' }, region: 'Asia', subregion: 'Central Asia', currencyCode: 'UZS', currencyName: 'Uzbekistani soʻm', languages: ['Russian', 'Uzbek'] },
  { code: 'vu', name: { en: 'Vanuatu', es: 'Vanuatu', pt: 'Vanuatu', fr: 'Vanuatu', de: 'Vanuatu' }, region: 'Oceania', subregion: 'Melanesia', currencyCode: 'VUV', currencyName: 'Vanuatu vatu', languages: ['Bislama', 'English', 'French'] },
  { code: 'va', name: { en: 'Vatican City', es: 'Ciudad del Vaticano', pt: 'Cidade do Vaticano', fr: 'Cité du Vatican', de: 'Vatikanstadt' }, region: 'Europe', subregion: 'Southern Europe', currencyCode: 'EUR', currencyName: 'Euro', languages: ['Italian', 'Latin'] },
  { code: 've', name: { en: 'Venezuela', es: 'Venezuela', pt: 'Venezuela', fr: 'Venezuela', de: 'Venezuela' }, region: 'Americas', subregion: 'South America', currencyCode: 'VES', currencyName: 'Venezuelan bolívar soberano', languages: ['Spanish'] },
  { code: 'ye', name: { en: 'Yemen', es: 'Yemen', pt: 'Iémen', fr: 'Yémen', de: 'Jemen' }, region: 'Asia', subregion: 'Western Asia', currencyCode: 'YER', currencyName: 'Yemeni rial', languages: ['Arabic'] },
  { code: 'zm', name: { en: 'Zambia', es: 'Zambia', pt: 'Zâmbia', fr: 'Zambie', de: 'Sambia' }, region: 'Africa', subregion: 'Eastern Africa', currencyCode: 'ZMW', currencyName: 'Zambian kwacha', languages: ['English'] },
  { code: 'zw', name: { en: 'Zimbabwe', es: 'Zimbabue', pt: 'Zimbabwe', fr: 'Zimbabwe', de: 'Simbabwe' }, region: 'Africa', subregion: 'Eastern Africa', currencyCode: 'ZWG', currencyName: 'Zimbabwe Gold', languages: ['Chewa', 'Chibarwe', 'English', 'Kalanga', 'Khoisan', 'Ndau', 'Northern Ndebele', 'Shona', 'Sotho', 'Tonga', 'Tsonga', 'Tswana', 'Venda', 'Xhosa', 'Zimbabwean Sign Language'] },
]

export const COUNTRY_CODES: string[] = COUNTRIES.map((c) => c.code)

export function countryByCode(code: string): Country | undefined {
  return COUNTRIES.find((c) => c.code === code)
}

/** Countries in a region, featured first then alphabetical by English
 *  name — used by the /geo hub grouping. */
export function countriesByRegion(region: string): Country[] {
  return COUNTRIES.filter((c) => c.region === region).sort(
    (a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || a.name.en.localeCompare(b.name.en),
  )
}

/** Related countries for a country page: same region, featured first,
 *  alphabetical after that, never the country itself. */
export function relatedCountries(code: string, count = 6): Country[] {
  const self = countryByCode(code)
  if (!self) return []
  return countriesByRegion(self.region)
    .filter((c) => c.code !== code)
    .slice(0, count)
}

/** Flag emoji for a country — a regional-indicator pair computed from
 *  the ISO code, so flags cost zero image weight (Sojib's lightweight
 *  rule, 13 Nov). The site code 'uk' maps to the ISO code GB for the
 *  flag only; URLs keep using 'uk'. */
export function countryFlag(code: string): string {
  const iso = (code === 'uk' ? 'gb' : code).toUpperCase()
  if (!/^[A-Z]{2}$/.test(iso)) return ''
  return String.fromCodePoint(
    ...[...iso].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65),
  )
}
