// FAQ content shared by the FAQ page and the SEO/JSON-LD module.
export const FAQ_GROUPS: { group: string; items: { q: string; a: string }[] }[] = [
  {
    group: 'General',
    items: [
      {
        q: 'What is AffiLayer?',
        a: 'AffiLayer is a CPA affiliate network. Advertisers publish offers with a defined payout and conversion action; affiliates promote those offers and earn commission on attributed conversions. We also provide SmartLink, a single link that routes each visitor to an eligible offer for their country and device.',
      },
      {
        q: 'Which verticals do you work with?',
        a: 'Our public catalogue covers VPN, Web Security and Crypto Payments. The exact offers available depend on the advertisers currently on the network — the marketplace in your dashboard always shows the live list.',
      },
      {
        q: 'What is SmartLink?',
        a: 'SmartLink is one tracking link for all of your traffic. Each visitor is routed to an eligible offer based on their country and device, using clear deterministic rules. It does not use AI optimisation and it does not guarantee earnings — it simply matches traffic to offers it is allowed to run.',
      },
      {
        q: 'How do I join a CPA network as a beginner?',
        a: 'Create an account, complete onboarding, and wait for approval — every application is reviewed by our team, and approval is not instant. Once approved, start with one offer in a vertical and country you understand, generate a tracking link, and send a little traffic first. There is no bonus, and no payout figure is promised up front: approved commissions enter the ledger and become payable Net30 by default. You can also invite other affiliates from the Referrals page in your dashboard.',
      },
      {
        q: 'What is sub-ID tracking?',
        a: 'Sub IDs are labels you attach to your own clicks — AffiLayer tracking links carry five of them, sub1 to sub5. They travel with your click to the sale, so you can break down clicks and conversions by campaign, placement or creative and see which of your clicks earned.',
      },
      {
        q: 'How do I get access to offers?',
        a: 'Create an account, complete onboarding, and wait for approval. Once approved, you can browse the marketplace. Some offers are open; others require you to apply, and the advertiser approves you before you can generate a tracking link.',
      },
    ],
  },
  {
    group: 'About your account',
    items: [
      {
        q: 'How do I register?',
        a: 'Use the registration form and choose whether you are joining as an affiliate or an advertiser, then complete onboarding with your profile, traffic source, vertical, GEO and payment details.',
      },
      {
        q: 'How long does approval take?',
        a: 'Applications are reviewed by our team. You can check your status on the approval page at any time.',
      },
      {
        q: 'Why was my application declined?',
        a: 'Common reasons are an incomplete profile, a traffic source we cannot verify, or a mismatch with the verticals and GEOs we currently serve. The decision message on your approval page says what to fix, and you can re-apply after updating your profile.',
      },
      {
        q: 'How do I delete my account?',
        a: 'Write to support@affilayer.com and ask us to delete your account. We delete your account data once our accounting and audit duties allow it — ledger records we must keep for accounting are kept, and we will tell you what has to be kept and why.',
      },
      {
        q: 'When do my statistics and payments appear?',
        a: 'Clicks appear in your reports as they are recorded. Conversions appear as pending once attributed, and move to approved, rejected or reversed after review. Earnings become payable only from approved conversions in the commission ledger.',
      },
      {
        q: 'How does SmartLink pay out?',
        a: 'SmartLink pays exactly like the offer the visitor was routed to — same payout model, same amount, same review process. There is no separate SmartLink rate.',
      },
      {
        q: 'Are there bonuses or a referral programme?',
        a: 'Yes — the referral programme pays you 5% of your referred affiliates’ approved commissions, for as long as both accounts stay in good standing. Share your referral link from your dashboard. Referral commission is credited only when the referred affiliate’s commission is approved, is reversed if that commission is reversed, and is paid out with your normal balance. One tier only — referrals of referrals earn nothing — and self-referral is prohibited. Full terms are in section 14 of the Terms. There is no separate bonus programme.',
      },
    ],
  },
  {
    group: 'Payout models',
    items: [
      {
        q: 'What is CPA?',
        a: 'CPA (cost per action) means the advertiser pays when a defined action happens — a signup, a registration, an install. The advertiser defines the action; on AffiLayer the conversion is recorded as pending, reviewed, and paid only if approved.',
      },
      {
        q: 'What is CPL?',
        a: 'CPL (cost per lead) means the advertiser pays for a lead — usually a form submission with contact details. The lead still has to be valid; junk leads are rejected on review.',
      },
      {
        q: 'What is CPS?',
        a: 'CPS (cost per sale) means the advertiser pays when a sale completes, usually as a percentage of the sale value. The affiliate bears the most risk here, because a click that does not buy pays nothing.',
      },
      {
        q: 'What is CPC?',
        a: 'CPC (cost per click) means the advertiser pays for the click itself. The advertiser bears the risk, because clicks do not guarantee any action.',
      },
      {
        q: 'What is the difference between CPA, CPL and CPS?',
        a: 'The trigger: CPA pays on a defined action, CPL pays on a lead, CPS pays only on a completed sale. The further the trigger is from the click, the more risk sits with the affiliate. On AffiLayer every model follows the same review and the same Net30 schedule after the trigger — the model changes what triggers payment, not when it becomes payable.',
      },
      {
        q: 'What does Net-30 mean?',
        a: 'Net-30 is a payment term: approved commissions become payable 30 days after the end of the month in which they were approved. Net-7 and Net-15 work the same way with 7 or 15 days. On AffiLayer the default is Net30 — a commission approved in November becomes payable 30 days after 30 November. Payable means you can request the payout; payouts are manual and admin-approved, and go out weekly — except VPN and software offers, which can take up to a month after they become payable.',
      },
      {
        q: 'What is an offer cap?',
        a: 'A cap is the most an advertiser will accept: a daily cap resets each day, a total cap is the monthly limit. On AffiLayer a click that would exceed a cap is refused rather than sent somewhere it cannot convert, and the refusal is visible — so the affiliate knows the cap, not the traffic, is the reason.',
      },
    ],
  },
  {
    group: 'Getting started',
    items: [
      {
        q: 'Do I need a website to promote offers?',
        a: 'No. Affiliates promote offers through the audiences they can reach — a website, a mailing list, paid traffic, or a community. What matters is that your traffic source can be verified during application review, and that it is allowed by the offer.',
      },
      {
        q: 'What traffic sources can I use?',
        a: 'Any source the offer allows and the network rules permit. Fraudulent traffic, bots, misleading creatives, forced clicks, incentivised traffic and chat traffic are banned network-wide. Each offer also lists its own allowed sources — check the offer details before you promote it.',
      },
      {
        q: 'How do I get my first tracking link?',
        a: 'Create an account, complete onboarding, and wait for approval. Once approved, browse the marketplace, apply to an offer where approval is required, and generate a tracking link — or use your SmartLink for mixed traffic. The link carries up to five sub-parameters.',
      },
      {
        q: 'How do I get approved on a CPA network?',
        a: 'Complete your profile, show a traffic source we can verify, and match the verticals and GEOs the network serves. Our team reviews every application — there is no fixed approval time and no instant approval. If an application is declined, the decision message says what to fix and you can re-apply.',
      },
      {
        q: 'My link gets clicks but no results — why?',
        a: 'A result only counts when the visitor completes the action the offer pays for — a purchase, a sign-up or an install. Clicks alone pay nothing on most offers. Check that the offer fits your audience: the right country, the right device, and a traffic source the offer allows. A link shared to the wrong country or the wrong device gets clicks that can never turn into results.',
      },
    ],
  },
  {
    group: 'Finance',
    items: [
      {
        q: 'How and when do I get paid?',
        a: 'Payouts are manual and admin-approved, paid weekly in USDT (TRC20) or by bank transfer. The default schedule is Net-30: approved commissions become payable 30 days after the end of the month in which they were approved. Worked example: a commission approved in November becomes payable 30 days after 30 November. You request a payout from your dashboard once your payable balance passes $50, and our team processes it after review — payouts go out weekly. VPN and software offers can take up to a month after they become payable, because the advertiser pays us late.',
      },
      {
        q: 'Which payout methods are available?',
        a: 'USDT (TRC20) or bank transfer — those are the two payout methods, for every affiliate. There is no PayPal. You set your wallet address or bank details in your dashboard payment profile before your first payout, and payouts are manual and admin-approved.',
      },
      {
        q: 'Is there a minimum payout?',
        a: '$50. Balances below $50 stay in your account until they reach it. Payouts are paid in USDT (TRC20) or by bank transfer and become payable Net-30 — 30 days after the end of the month in which the commissions were approved. Payouts go out weekly once requested, except VPN and software offers, which can take up to a month after they become payable.',
      },
      {
        q: 'Are there fees on payouts?',
        a: 'No. AffiLayer charges no fee on either payout method — USDT (TRC20) or bank transfer — and the rate shown on an offer is the rate paid on approved conversions. Your own bank may charge its own fees for receiving a transfer; that is outside AffiLayer.',
      },
      {
        q: 'My payout is late — what do I do?',
        a: 'Payouts are paid by hand after review, once a week, so allow time for the review to happen and for the next weekly payout to run. VPN and software offers can take up to a month after they become payable. If the date your money became payable has passed and nothing has arrived, open a ticket with the payout date and amount and the team will check it.',
      },
    ],
  },
  {
    group: 'Traffic rules',
    items: [
      {
        q: 'What traffic is not allowed?',
        a: 'Fraudulent traffic of any kind is prohibited: bots, misleading creatives, forced clicks, and incentivised traffic that misrepresents the offer. Each offer also lists its own allowed traffic sources, countries and devices — those rules apply on top of the network rules.',
      },
      {
        q: 'Can I use chat or incentivised traffic?',
        a: 'No. Chat traffic and incentivised traffic are not accepted on AffiLayer, and conversions from them will be rejected on review.',
      },
      {
        q: 'Are some traffic types restricted per advertiser?',
        a: 'Yes. Advertisers can restrict traffic sources, GEOs and devices per offer. Check the offer details before you promote it — running a restricted source is grounds for conversion rejection.',
      },
    ],
  },
]

/** Per-page FAQs, shown visibly on the page and mirrored 1:1 in that
 *  page's FAQPage JSON-LD (seo.ts). Rendered in the page locale
 *  (en / es / pt) from PAGE_FAQS / PAGE_FAQS_LOCALIZED. */
export const PAGE_FAQS: Record<'advertisers' | 'affiliates' | 'how', { q: string; a: string }[]> = {
  advertisers: [
    { q: 'How do I publish an offer?', a: 'Create an advertiser account, complete onboarding, and publish from your dashboard: payout model and conversion action, caps, allowed countries and devices, and traffic rules. Offers go live once published.' },
    { q: 'How do I approve affiliates?', a: 'Affiliates apply to your offer where approval is required. You review each application — profile, traffic source, vertical and GEO — and approve or decline it before they can generate a tracking link.' },
    { q: 'What caps can I set?', a: 'A daily cap and a total cap per offer. The daily cap resets each day; the total cap is the monthly cap — it stops the offer accepting clicks when reached, and resets at the start of each month. Clicks past a cap are refused rather than sent somewhere they cannot convert.' },
    { q: 'How do I pay?', a: 'You fund your account first, then pay only for conversions you have reviewed and approved. Approved commissions enter the ledger and become payable Net30 by default; payouts to affiliates are manual and admin-approved.' },
    { q: 'What traffic can I block?', a: 'Any source, GEO or device, per offer. Fraudulent traffic, bots, misleading creatives, forced clicks, incentivised traffic and chat traffic are already banned network-wide.' },
    { q: 'What should I put in an offer brief?', a: 'The payout model and conversion action, the payout, daily and total caps, the countries and devices you accept, and the traffic rules. The brief is the record both sides point to when a conversion is questioned — write it completely and most disputes never happen.' },
  ],
  affiliates: [
    { q: 'How do I get a tracking link?', a: 'Create an account, complete onboarding, and wait for approval. Once approved, browse the marketplace, apply to an offer where required, and generate a tracking link — or use your SmartLink for mixed traffic.' },
    { q: 'What are sub-parameters (sub1–sub5)?', a: 'Five labels you attach to your own clicks — campaign, placement, creative, audience, or anything you want to test. They travel with your click to the sale, so you can see which clicks earned.' },
    { q: 'Direct offer or SmartLink — which first?', a: 'A direct link when you know the offer and the audience match. A SmartLink when your traffic is mixed — several countries or devices — and no single offer fits everyone.' },
    { q: 'When do I see my stats?', a: 'Clicks appear in your reports as they are recorded. Conversions appear as pending once attributed, and move to approved, rejected or reversed after review. Earnings become payable only from approved conversions in the commission ledger.' },
    { q: 'I am new to CPA marketing — where do I start?', a: 'Start with one offer in a vertical and country you understand, and one traffic source you can verify. Create an account, complete onboarding, wait for approval, then generate a tracking link — or use your SmartLink for mixed traffic. Send a little traffic first, label your clicks with sub-parameters, and scale what gets approved — not what gets clicked.' },
  ],
  how: [
    { q: 'How long is each step?', a: 'Steps 1, 3, 4 and 5 happen as you use the network — registration, publishing or promoting, clicks, and attribution. Step 2 (approval) and step 6 (review and payout) are done by our team by hand, so no fixed time is promised; you can check your status on the approval page.' },
    { q: 'What happens if my application is declined?', a: 'The decision message on your approval page says what to fix — usually an incomplete profile, a traffic source we cannot verify, or a mismatch with the verticals and GEOs we serve. Update your profile and re-apply.' },
    { q: 'When does a conversion become payable?', a: 'A conversion is recorded as pending, reviewed, and — if approved — entered in the commission ledger. Approved commissions become payable 30 days after the end of the month in which they were approved (Net30 by default). Once payable and requested, payouts go out weekly, except VPN and software offers, which can take up to a month after they become payable.' },
    { q: 'How does AffiLayer track conversions?', a: 'Your tracking link counts every click as yours. When a visitor buys or registers through it, the sale is linked to your link and shows up in your reports as pending, then approved once reviewed. It is counted from your link, not from the visitor’s browser, so an ad blocker or a closed tab cannot lose it.' },
  ],
}

/** Spanish / Portuguese / French / German translations of PAGE_FAQS — same questions, same
 *  order, translated only, nothing added or invented. The same list feeds
 *  the visible section (public.tsx) and the page's FAQPage JSON-LD
 *  (seo.ts), so markup and text cannot drift. */
export const PAGE_FAQS_LOCALIZED: Record<'es' | 'pt' | 'fr' | 'de', typeof PAGE_FAQS> = {
  es: {
    advertisers: [
      { q: '¿Cómo publico una oferta?', a: 'Crea una cuenta de anunciante, completa la incorporación y publica desde tu panel: modelo de pago y acción de conversión, límites, países y dispositivos permitidos, y reglas de tráfico. Las ofertas se activan una vez publicadas.' },
      { q: '¿Cómo apruebo afiliados?', a: 'Los afiliados solicitan tu oferta cuando se requiere aprobación. Revisas cada solicitud — perfil, fuente de tráfico, vertical y GEO — y la apruebas o la rechazas antes de que puedan generar un enlace de seguimiento.' },
      { q: '¿Qué límites puedo establecer?', a: 'Un límite diario y un límite total por oferta. El límite diario se reinicia cada día; el límite total es el límite mensual — detiene la aceptación de clics cuando se alcanza y se reinicia a principios de cada mes. Los clics que superan un límite se rechazan en lugar de enviarse a un lugar donde no pueden convertir.' },
      { q: '¿Cómo pago?', a: 'Primero financias tu cuenta y luego pagas solo por las conversiones que has revisado y aprobado. Las comisiones aprobadas entran en el libro contable y se vuelven pagaderas Net30 por defecto; los pagos a los afiliados son manuales y aprobados por un administrador.' },
      { q: '¿Qué tráfico puedo bloquear?', a: 'Cualquier fuente, GEO o dispositivo, por oferta. El tráfico fraudulento, los bots, las creatividades engañosas, los clics forzados, el tráfico incentivado y el tráfico de chat ya están prohibidos en toda la red.' },
      { q: '¿Qué debo poner en el resumen de una oferta?', a: 'El modelo de pago y la acción de conversión, el pago, los límites diario y total, los países y dispositivos que aceptas, y las reglas de tráfico. El resumen es el documento al que ambas partes recurren cuando se cuestiona una conversión: escríbelo completo y la mayoría de las disputas no ocurren.' },
    ],
    affiliates: [
      { q: '¿Cómo consigo un enlace de seguimiento?', a: 'Crea una cuenta, completa la incorporación y espera la aprobación. Una vez aprobado, explora el mercado, solicita una oferta cuando se requiera y genera un enlace de seguimiento — o usa tu SmartLink para tráfico mixto.' },
      { q: '¿Qué son los subparámetros (sub1–sub5)?', a: 'Cinco etiquetas que adjuntas a tus propios clics — campaña, ubicación, creatividad, audiencia o lo que quieras probar. Viajan con tu clic hasta la venta, para que puedas ver qué clics generaron ganancias.' },
      { q: '¿Oferta directa o SmartLink: qué uso primero?', a: 'Un enlace directo cuando sabes que la oferta y la audiencia coinciden. Un SmartLink cuando tu tráfico es mixto — varios países o dispositivos — y ninguna oferta se ajusta a todos.' },
      { q: '¿Cuándo veo mis estadísticas?', a: 'Los clics aparecen en tus informes a medida que se registran. Las conversiones aparecen como pendientes una vez atribuidas, y pasan a aprobadas, rechazadas o revertidas tras la revisión. Las ganancias solo se vuelven pagaderas a partir de las conversiones aprobadas en el libro contable de comisiones.' },
      { q: 'Soy nuevo en el marketing CPA — ¿por dónde empiezo?', a: 'Empieza con una oferta de una vertical y un país que entiendas, y una fuente de tráfico que puedas verificar. Crea una cuenta, completa la incorporación, espera la aprobación y genera un enlace de seguimiento — o usa tu SmartLink para el tráfico mixto. Envía un poco de tráfico primero, etiqueta tus clics con subparámetros y escala lo que se aprueba, no lo que se hace clic.' },
    ],
    how: [
      { q: '¿Cuánto dura cada paso?', a: 'Los pasos 1, 3, 4 y 5 ocurren mientras usas la red — registro, publicación o promoción, clics y atribución. El paso 2 (aprobación) y el paso 6 (revisión y pago) los realiza nuestro equipo a mano, por lo que no se promete un tiempo fijo; puedes consultar tu estado en la página de aprobación.' },
      { q: '¿Qué pasa si rechazan mi solicitud?', a: 'El mensaje de decisión en tu página de aprobación dice qué debes corregir — normalmente un perfil incompleto, una fuente de tráfico que no podemos verificar o una discrepancia con las verticales y GEOs que servimos. Actualiza tu perfil y vuelve a solicitarlo.' },
      { q: '¿Cuándo se vuelve pagadera una conversión?', a: 'Una conversión se registra como pendiente, se revisa y — si se aprueba — se registra en el libro contable de comisiones. Las comisiones aprobadas se vuelven pagaderas 30 días después del fin del mes en que fueron aprobadas (Net30 por defecto). Una vez pagaderas y solicitadas, los pagos salen semanalmente, salvo las ofertas de VPN y software, que pueden tardar hasta un mes después de volverse pagaderas.' },
      { q: '¿Cómo sigue AffiLayer las conversiones?', a: 'Tu enlace de seguimiento cuenta cada clic como tuyo. Cuando un visitante compra o se registra a través de él, la venta se vincula a tu enlace y aparece en tus informes como pendiente, y luego aprobada tras la revisión. Se cuenta desde tu enlace, no desde el navegador del visitante, así que un bloqueador de anuncios o una pestaña cerrada no puede perderla.' },
    ],
  },
  pt: {
    advertisers: [
      { q: 'Como publico uma oferta?', a: 'Crie uma conta de anunciante, conclua a integração e publique a partir do seu painel: modelo de pagamento e ação de conversão, limites, países e dispositivos permitidos e regras de tráfego. As ofertas entram no ar após a publicação.' },
      { q: 'Como aprovo afiliados?', a: 'Os afiliados se candidatam à sua oferta quando a aprovação é exigida. Você analisa cada inscrição — perfil, fonte de tráfego, vertical e GEO — e a aprova ou rejeita antes que possam gerar um link de rastreamento.' },
      { q: 'Quais limites posso definir?', a: 'Um limite diário e um limite total por oferta. O limite diário é zerado a cada dia; o limite total é o limite mensal — interrompe a aceitação de cliques quando atingido e é zerado no início de cada mês. Cliques além de um limite são recusados em vez de serem enviados para onde não podem converter.' },
      { q: 'Como pago?', a: 'Primeiro você financia sua conta e depois paga apenas pelas conversões que revisou e aprovou. As comissões aprovadas entram no livro-razão e se tornam pagáveis Net30 por padrão; os pagamentos aos afiliados são manuais e aprovados por um administrador.' },
      { q: 'Que tráfego posso bloquear?', a: 'Qualquer fonte, GEO ou dispositivo, por oferta. Tráfego fraudulento, bots, criativos enganosos, cliques forçados, tráfego incentivado e tráfego de chat já são proibidos em toda a rede.' },
      { q: 'O que devo colocar no resumo de uma oferta?', a: 'O modelo de pagamento e a ação de conversão, o pagamento, os limites diário e total, os países e dispositivos que você aceita e as regras de tráfego. O resumo é o documento ao qual ambas as partes recorrem quando uma conversão é questionada — escreva-o por completo e a maioria das disputas nunca acontece.' },
    ],
    affiliates: [
      { q: 'Como obtenho um link de rastreamento?', a: 'Crie uma conta, conclua a integração e aguarde a aprovação. Depois de aprovado, explore o mercado, candidate-se a uma oferta quando necessário e gere um link de rastreamento — ou use seu SmartLink para tráfego misto.' },
      { q: 'O que são subparâmetros (sub1–sub5)?', a: 'Cinco rótulos que você anexa aos seus próprios cliques — campanha, posicionamento, criativo, público ou o que quiser testar. Eles acompanham seu clique até a venda, para que você possa ver quais cliques geraram ganhos.' },
      { q: 'Oferta direta ou SmartLink: qual uso primeiro?', a: 'Um link direto quando você sabe que a oferta e o público combinam. Um SmartLink quando seu tráfego é misto — vários países ou dispositivos — e nenhuma oferta serve para todos.' },
      { q: 'Quando vejo minhas estatísticas?', a: 'Os cliques aparecem nos seus relatórios à medida que são registrados. As conversões aparecem como pendentes após a atribuição e passam para aprovadas, rejeitadas ou revertidas após a revisão. Os ganhos só se tornam pagáveis a partir das conversões aprovadas no livro-razão de comissões.' },
      { q: 'Sou novo no marketing de CPA — por onde começo?', a: 'Comece com uma oferta de uma vertical e um país que você entenda, e uma fonte de tráfego que possa verificar. Crie uma conta, conclua a integração, aguarde a aprovação e gere um link de rastreamento — ou use seu SmartLink para tráfego misto. Envie um pouco de tráfego primeiro, rotule seus cliques com subparâmetros e escale o que for aprovado — não o que for clicado.' },
    ],
    how: [
      { q: 'Quanto dura cada etapa?', a: 'As etapas 1, 3, 4 e 5 acontecem enquanto você usa a rede — cadastro, publicação ou promoção, cliques e atribuição. A etapa 2 (aprovação) e a etapa 6 (revisão e pagamento) são feitas pela nossa equipe à mão, por isso nenhum prazo fixo é prometido; você pode verificar seu status na página de aprovação.' },
      { q: 'O que acontece se minha inscrição for recusada?', a: 'A mensagem de decisão na sua página de aprovação diz o que corrigir — geralmente um perfil incompleto, uma fonte de tráfego que não podemos verificar ou uma incompatibilidade com as verticais e GEOs que atendemos. Atualize seu perfil e candidate-se novamente.' },
      { q: 'Quando uma conversão se torna pagável?', a: 'Uma conversão é registrada como pendente, revisada e — se aprovada — lançada no livro-razão de comissões. As comissões aprovadas se tornam pagáveis 30 dias após o fim do mês em que foram aprovadas (Net30 por padrão). Uma vez pagáveis e solicitadas, os pagamentos saem semanalmente, exceto as ofertas de VPN e software, que podem levar até um mês depois de se tornarem pagáveis.' },
      { q: 'Como a AffiLayer rastreia conversões?', a: 'Seu link de rastreamento conta cada clique como seu. Quando um visitante compra ou se registra através dele, a venda se vincula ao seu link e aparece em seus relatórios como pendente, e depois aprovada após a revisão. É contado a partir do seu link, não do navegador do visitante, então um bloqueador de anúncios ou uma aba fechada não pode perdê-la.' },
    ],
  },
  fr: {
    advertisers: [
      { q: 'Comment publier une offre ?', a: 'Créez un compte annonceur, terminez l’intégration, puis publiez depuis votre tableau de bord : modèle de paiement et action de conversion, plafonds, pays et appareils autorisés, et règles de trafic. Les offres sont mises en ligne une fois publiées.' },
      { q: 'Comment approuver des affiliés ?', a: 'Les affiliés postulent à votre offre lorsque l’approbation est requise. Vous examinez chaque candidature — profil, source de trafic, verticale et GEO — puis vous l’approuvez ou la refusez avant qu’ils puissent générer un lien de suivi.' },
      { q: 'Quels plafonds puis-je définir ?', a: 'Un plafond journalier et un plafond total par offre. Le plafond journalier est réinitialisé chaque jour ; le plafond total est le plafond mensuel — il arrête l’acceptation des clics une fois atteint, et il est réinitialisé au début de chaque mois. Les clics au-delà d’un plafond sont refusés plutôt qu’envoyés là où ils ne peuvent pas convertir.' },
      { q: 'Comment payer ?', a: 'Vous alimentez d’abord votre compte, puis vous payez uniquement les conversions que vous avez examinées et approuvées. Les commissions approuvées entrent dans le registre et deviennent payables Net30 par défaut ; les paiements aux affiliés sont manuels et approuvés par un administrateur.' },
      { q: 'Quel trafic puis-je bloquer ?', a: 'Toute source, GEO ou appareil, par offre. Le trafic frauduleux, les robots, les créations trompeuses, les clics forcés, le trafic incité et le trafic de chat sont déjà interdits sur l’ensemble du réseau.' },
      { q: 'Que dois-je mettre dans le brief d’une offre ?', a: 'Le modèle de paiement et l’action de conversion, le paiement, les plafonds journalier et total, les pays et appareils que vous acceptez, et les règles de trafic. Le brief est le document auquel les deux parties se réfèrent quand une conversion est contestée — rédigez-le complètement et la plupart des litiges n’auront jamais lieu.' },
    ],
    affiliates: [
      { q: 'Comment obtenir un lien de suivi ?', a: 'Créez un compte, terminez l’intégration et attendez l’approbation. Une fois approuvé, parcourez la place de marché, postulez à une offre si nécessaire, et générez un lien de suivi — ou utilisez votre SmartLink pour le trafic mixte.' },
      { q: 'Que sont les sous-paramètres (sub1–sub5) ?', a: 'Cinq étiquettes que vous joignez à vos propres clics — campagne, placement, création, audience, ou tout ce que vous voulez tester. Elles accompagnent votre clic jusqu’à la vente, pour que vous puissiez voir quels clics ont rapporté.' },
      { q: 'Offre directe ou SmartLink — lequel d’abord ?', a: 'Un lien direct quand vous savez que l’offre et l’audience correspondent. Un SmartLink quand votre trafic est mixte — plusieurs pays ou appareils — et qu’aucune offre ne convient à tout le monde.' },
      { q: 'Quand puis-je voir mes statistiques ?', a: 'Les clics apparaissent dans vos rapports au fur et à mesure de leur enregistrement. Les conversions apparaissent comme en attente une fois attribuées, puis passent à approuvées, refusées ou annulées après examen. Les gains ne deviennent payables qu’à partir des conversions approuvées dans le registre des commissions.' },
      { q: 'Je débute en marketing CPA — par où commencer ?', a: 'Commencez par une offre dans une verticale et un pays que vous comprenez, et une source de trafic que vous pouvez vérifier. Créez un compte, terminez l’intégration, attendez l’approbation, puis générez un lien de suivi — ou utilisez votre SmartLink pour le trafic mixte. Envoyez d’abord un peu de trafic, étiquetez vos clics avec des sous-paramètres, et développez ce qui est approuvé — pas ce qui est cliqué.' },
    ],
    how: [
      { q: 'Combien de temps dure chaque étape ?', a: 'Les étapes 1, 3, 4 et 5 se déroulent pendant que vous utilisez le réseau — inscription, publication ou promotion, clics et attribution. L’étape 2 (approbation) et l’étape 6 (examen et paiement) sont effectuées par notre équipe à la main, donc aucun délai fixe n’est promis ; vous pouvez vérifier votre statut sur la page d’approbation.' },
      { q: 'Que se passe-t-il si ma candidature est refusée ?', a: 'Le message de décision sur votre page d’approbation indique ce qu’il faut corriger — généralement un profil incomplet, une source de trafic que nous ne pouvons pas vérifier, ou une inadéquation avec les verticales et les GEO que nous servons. Mettez à jour votre profil et postulez à nouveau.' },
      { q: 'Quand une conversion devient-elle payable ?', a: 'Une conversion est enregistrée comme en attente, examinée et — si elle est approuvée — inscrite dans le registre des commissions. Les commissions approuvées deviennent payables 30 jours après la fin du mois au cours duquel elles ont été approuvées (Net30 par défaut). Une fois payables et demandées, les paiements sont effectués chaque semaine, sauf pour les offres VPN et logiciels, qui peuvent prendre jusqu’à un mois après être devenues payables.' },
      { q: 'Comment AffiLayer suit-elle les conversions ?', a: 'Votre lien de suivi compte chaque clic comme le vôtre. Quand un visiteur achète ou s’inscrit par son intermédiaire, la vente est liée à votre lien et apparaît dans vos rapports comme en attente, puis approuvée une fois examinée. Elle est comptée à partir de votre lien, et non à partir du navigateur du visiteur, donc un bloqueur de publicité ou un onglet fermé ne peut pas la faire perdre.' },
    ],
  },
  de: {
    advertisers: [
      { q: 'Wie veröffentliche ich ein Angebot?', a: 'Erstellen Sie ein Werbetreibenden-Konto, schließen Sie das Onboarding ab und veröffentlichen Sie über Ihr Dashboard: Vergütungsmodell und Conversion-Aktion, Caps, zugelassene Länder und Geräte sowie Traffic-Regeln. Angebote gehen nach der Veröffentlichung live.' },
      { q: 'Wie genehmige ich Affiliates?', a: 'Affiliates bewerben sich auf Ihr Angebot, wo eine Genehmigung erforderlich ist. Sie prüfen jede Bewerbung — Profil, Traffic-Quelle, Vertikale und GEO — und genehmigen oder lehnen sie ab, bevor sie einen Tracking-Link erstellen können.' },
      { q: 'Welche Caps kann ich festlegen?', a: 'Ein Tages-Cap und ein Gesamt-Cap pro Angebot. Das Tages-Cap wird jeden Tag zurückgesetzt; das Gesamt-Cap ist das Monats-Cap — es stoppt die Annahme von Klicks, sobald es erreicht ist, und wird zu Beginn jedes Monats zurückgesetzt. Klicks über ein Cap hinaus werden abgelehnt, statt dorthin gesendet zu werden, wo sie nicht konvertieren können.' },
      { q: 'Wie bezahle ich?', a: 'Sie laden zuerst Ihr Konto auf und zahlen dann nur für Conversions, die Sie geprüft und genehmigt haben. Genehmigte Provisionen werden ins Provisionsbuch eingetragen und sind standardmäßig nach Net30 zahlbar; Auszahlungen an Affiliates erfolgen manuell und werden von einem Administrator genehmigt.' },
      { q: 'Welchen Traffic kann ich blockieren?', a: 'Jede Quelle, jedes GEO oder Gerät, pro Angebot. Betrügerischer Traffic, Bots, irreführende Creatives, erzwungene Klicks, incentivierter Traffic und Chat-Traffic sind bereits netzwerkweit verboten.' },
      { q: 'Was gehört in ein Angebots-Briefing?', a: 'Das Vergütungsmodell und die Conversion-Aktion, die Vergütung, Tages- und Gesamt-Cap, die Länder und Geräte, die Sie akzeptieren, sowie die Traffic-Regeln. Das Briefing ist die Grundlage, auf die sich beide Seiten beziehen, wenn eine Conversion angezweifelt wird — schreiben Sie es vollständig, und die meisten Streitfälle entstehen gar nicht erst.' },
    ],
    affiliates: [
      { q: 'Wie erhalte ich einen Tracking-Link?', a: 'Erstellen Sie ein Konto, schließen Sie das Onboarding ab und warten Sie auf die Genehmigung. Nach der Genehmigung stöbern Sie im Marktplatz, bewerben sich bei Bedarf auf ein Angebot und erstellen einen Tracking-Link — oder nutzen Sie Ihren SmartLink für gemischten Traffic.' },
      { q: 'Was sind Sub-Parameter (sub1–sub5)?', a: 'Fünf Labels, die Sie an Ihre eigenen Klicks anhängen — Kampagne, Platzierung, Creative, Zielgruppe oder was auch immer Sie testen möchten. Sie begleiten Ihren Klick bis zum Verkauf, sodass Sie sehen können, welche Klicks verdient haben.' },
      { q: 'Direktangebot oder SmartLink — was zuerst?', a: 'Ein direkter Link, wenn Sie wissen, dass Angebot und Zielgruppe zusammenpassen. Ein SmartLink, wenn Ihr Traffic gemischt ist — mehrere Länder oder Geräte — und kein einzelnes Angebot für alle passt.' },
      { q: 'Wann sehe ich meine Statistiken?', a: 'Klicks erscheinen in Ihren Berichten, sobald sie erfasst werden. Conversions erscheinen nach der Zuordnung als ausstehend und wechseln nach der Prüfung zu genehmigt, abgelehnt oder storniert. Einnahmen werden erst aus genehmigten Conversions im Provisionsbuch zahlbar.' },
      { q: 'Ich bin neu im CPA-Marketing — wo fange ich an?', a: 'Beginnen Sie mit einem Angebot in einer Vertikale und einem Land, die Sie verstehen, und einer Traffic-Quelle, die Sie nachweisen können. Erstellen Sie ein Konto, schließen Sie das Onboarding ab, warten Sie auf die Genehmigung und erstellen Sie dann einen Tracking-Link — oder nutzen Sie Ihren SmartLink für gemischten Traffic. Senden Sie zuerst ein wenig Traffic, versehen Sie Ihre Klicks mit Sub-Parametern und skalieren Sie, was genehmigt wird — nicht, was geklickt wird.' },
    ],
    how: [
      { q: 'Wie lange dauert jeder Schritt?', a: 'Die Schritte 1, 3, 4 und 5 laufen, während Sie das Netzwerk nutzen — Registrierung, Veröffentlichung oder Bewerbung, Klicks und Zuordnung. Schritt 2 (Genehmigung) und Schritt 6 (Prüfung und Auszahlung) werden von unserem Team von Hand erledigt, daher wird keine feste Dauer versprochen; Ihren Status können Sie auf der Genehmigungsseite prüfen.' },
      { q: 'Was passiert, wenn meine Bewerbung abgelehnt wird?', a: 'Die Entscheidungsmeldung auf Ihrer Genehmigungsseite sagt, was zu korrigieren ist — in der Regel ein unvollständiges Profil, eine Traffic-Quelle, die wir nicht verifizieren können, oder eine fehlende Übereinstimmung mit den Vertikalen und GEOs, die wir bedienen. Aktualisieren Sie Ihr Profil und bewerben Sie sich erneut.' },
      { q: 'Wann wird eine Conversion zahlbar?', a: 'Eine Conversion wird als ausstehend erfasst, geprüft und — falls genehmigt — ins Provisionsbuch eingetragen. Genehmigte Provisionen werden 30 Tage nach Ende des Monats zahlbar, in dem sie genehmigt wurden (standardmäßig Net30). Sobald sie zahlbar sind und angefordert wurden, gehen Auszahlungen wöchentlich raus, außer bei VPN- und Software-Angeboten, die bis zu einem Monat nach Eintritt der Zahlbarkeit dauern können.' },
      { q: 'Wie trackt AffiLayer Conversions?', a: 'Ihr Tracking-Link zählt jeden Klick als Ihren. Wenn ein Besucher über ihn kauft oder sich registriert, wird der Verkauf mit Ihrem Link verknüpft und erscheint in Ihren Berichten als ausstehend, nach der Prüfung dann als genehmigt. Gezählt wird ab Ihrem Link, nicht ab dem Browser des Besuchers, sodass ein Werbeblocker oder ein geschlossener Tab sie nicht verlieren kann.' },
    ],
  },
}

/** Homepage + pricing FAQs (English). Written 21 Nov 2026 from the search-
 *  behaviour research: these are the questions beginners actually ask
 *  Google and AI chat — approval, website, minimum, method, legitimacy.
 *  Facts must stay identical everywhere they appear: $50 minimum, USDT
 *  (TRC20) or bank transfer, Net-30, manual approval, live offer rates. The same lists feed
 *  the visible sections (public.tsx) and the FAQPage JSON-LD (seo.ts). */
export const HOME_FAQS: { q: string; a: string }[] = [
  { q: 'What is AffiLayer?', a: 'A CPA affiliate network operated by MarketSync Global LLC. Advertisers publish offers; affiliates promote them and earn commission on approved conversions. Tracking links count every click as yours, and every commission is recorded in an append-only ledger. Joining is free.' },
  { q: 'Do I need a website to join as an affiliate?', a: 'No. You need a traffic source you can describe and we can verify — a website, a YouTube or TikTok channel, a social page or a community. What is not accepted anywhere on the network: bots, incentivised clicks, forced clicks and misleading creatives.' },
  { q: 'How does approval work?', a: 'Once your email is confirmed, a person reviews your application — nothing is approved automatically. The decision arrives by email and on your approval page; if you are declined, the reason is stated and you can fix your profile and re-apply.' },
  { q: 'What is the minimum payout?', a: '$50. Payouts are made in USDT (TRC20) or by bank transfer and become payable Net-30 — 30 days after the end of the month in which the commissions were approved. You request a payout from your dashboard once your payable balance passes $50; payouts go out weekly (VPN and software offers can take up to a month after they become payable).' },
  { q: 'Which offers are live?', a: '318 active offers in the network, 117 of them in the public catalogue, including NordVPN and Surfshark at 40% of the sale, NordPass at 30% of the sale, Sucuri at $57.25 per sale and a NOWPayments offer at 25% of the fees collected. Those are the full rates on standard offers until 25 February 2027; some categories carry their own published rates, shown on each offer. The full public list is on the offers page, and the rate on every offer is shown on the offer before you promote it, with the action that earns it and the countries and devices it accepts.' },
  { q: 'Is AffiLayer legit — does it actually pay?', a: 'Check the record before you trust the claim: the payout terms are published, the network stats page is public, and every click, conversion and payout decision is written to a ledger you can inspect. That is the standard we hold ourselves to — and the standard to hold any network to.' },
]

export const PRICING_FAQS: { q: string; a: string }[] = [
  { q: 'Is AffiLayer free to join?', a: 'Yes — for affiliates and advertisers. There is no monthly fee, no setup fee and no tier to buy.' },
  { q: 'What does an affiliate pay?', a: 'Nothing. Affiliates pay no fees, and the rate shown on an offer is the rate paid on approved conversions.' },
  { q: 'What is the launch offer?', a: 'Until 25 February 2027 you earn the full rate on standard offers. Some categories carry their own published rates, shown on each offer before you promote it. For example, NordVPN and Surfshark pay 40% of the sale, NordPass 30%, Sucuri $57.25 per sale and NOWPayments 25% of the fees collected. After 25 February 2027 the rates on the offers page will show the new figures.' },
  { q: 'What is the minimum payout for affiliates?', a: '$50, paid in USDT (TRC20) or by bank transfer. Approved commissions become payable Net-30 — 30 days after the end of the month in which they were approved — and payouts are requested from the dashboard and go out weekly, except VPN and software offers, which can take up to a month after they become payable.' },
  { q: 'What does an advertiser pay?', a: 'Only for conversions they have reviewed and approved. Advertisers fund their account first (crypto deposit, $10 minimum) and approved commissions are drawn from that balance. A conversion rejected on review is not charged.' },
  { q: 'Are there any hidden fees?', a: 'No. The only money that moves is advertiser funding in and affiliate payouts out — both on the record in the commission ledger.' },
]
