/* ==========================================================================
   CAMÉLÉON — application
   Routeur (accueil, catalogue, fiche), rendu des modules, panier,
   accessibilité. Tous les évènements passent par délégation : aucun
   écouteur n'est recréé à chaque rendu.
   ========================================================================== */
(function () {
  const E = window.Engine, T = window.Theme, FX = window.FX, Mue = window.Mue;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = FX.esc;
  const html = document.documentElement;
  const view = $('#view');
  const nf2 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const nf0 = new Intl.NumberFormat('fr-FR');
  const money = (n, cur) => nf2.format(n) + ' ' + cur;
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const ICON = {
    arrow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>',
    bag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h16l-1.2 12.2a1 1 0 0 1-1 .8H6.2a1 1 0 0 1-1-.8z"/><path d="M8.5 8V6.5a3.5 3.5 0 0 1 7 0V8"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
    store: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 9 5 4h14l1.5 5M4.5 9v11h15V9M9.5 20v-6h5v6"/></svg>',
    shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 5 6v5c0 5 3 8.5 7 10 4-1.5 7-5 7-10V6z"/></svg>',
    wrench: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.7 6.3a4 4 0 0 0 5 5L21 13l-8 8-3-3 8-8-1.3-1.3a4 4 0 0 1-5-5L13 2z"/></svg>',
    zoom: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5M10.5 7.5v6M7.5 10.5h6"/></svg>',
    minus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6v12M6 12h12"/></svg>',
    trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13"/></svg>'
  };

  /* ======================================================================
     ÉTAT
     ====================================================================== */
  const store = {
    get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
  };
  const S = {
    route: null, vm: null, color: 0, size: null, pack: 1,
    height: 178, weight: 72, terrain: 'gravier', sessions: 3, slot: null,
    q: '', u: 'tous', fam: 'toutes', sort: window.Profil && Profil.state().auto ? 'niveau' : 'univers', sortTouched: false,
    a11y: Object.assign({ calm: false, legible: false, contrast: false, still: false, ruler: false, fs: 100 }, store.get('cameleon-a11y', {})),
    cart: store.get('cameleon-cart', []),
    checkout: 'cart'
  };
  const LIST = E.listing();
  const U = T.U;

  /* ======================================================================
     UTILITAIRES UI
     ====================================================================== */
  function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 2800); }
  function announce(t) { const a = $('#announcer'); a.textContent = ''; setTimeout(() => (a.textContent = t), 40); }
  const stars = r => `<span class="stars" style="--p:${(r / 5 * 100).toFixed(1)}%" aria-hidden="true"></span>`;
  /** Variables de palette d'une carte : chaque vignette porte sa propre peau. */
  function cardVars(it) {
    const t = T.build({ universe: it.universe, color: it.color || null, skin: it.skin, seed: it.key });
    const v = t.vars;
    return `--k-bg:${v['--bg-2']};--k-stage:${v['--stage']};--k-acc:${v['--accent']};--k-on:${v['--on-accent']};--k-ink:${v['--ink']};--k-muted:${v['--muted']};--k-acc2:${v['--accent-2']};--k-accink:${v['--accent-ink']}`;
  }
  const img = (src, alt, extra = '') => `<img src="${src}" alt="${esc(alt)}" width="800" height="800" loading="lazy" decoding="async" ${extra}>`;
  function priceHTML(it) {
    return `<span class="k-price">${money(it.price, it.currency)}${it.prev ? ` <s>${money(it.prev, it.currency)}</s>` : ''}</span>`;
  }
  function card(it, extra = '') {
    return `<a class="card" href="#${it.key}" style="${cardVars(it)}" ${extra}>
      <span class="card-stage">${img(it.thumb, '')}</span>
      <span class="card-meta">
        <span class="card-u">${esc((U[it.universe] || U.sport).label)}</span>
        <b class="card-name">${esc(it.name)}</b>
        <span class="card-foot"><span class="card-brand">${esc(it.brand)}</span>${priceHTML(it)}</span>
      </span>
    </a>`;
  }
  const item = key => LIST.find(x => x.key === key);

  /* ======================================================================
     ROUTEUR
     ====================================================================== */
  function parse() {
    const h = decodeURIComponent(location.hash.slice(1));
    if (!h || h === 'accueil') return { view: 'home' };
    if (h === 'univers') return { view: 'home', anchor: 'univers' };
    if (h === 'catalogue' || h.startsWith('catalogue/')) { const u = h.split('/')[1]; return { view: 'catalogue', u: u && U[u] ? u : 'tous' }; }
    if (E.viewModel(h)) return { view: 'product', key: h };
    return { view: 'home', missing: h };
  }

  function themeSource(r) {
    if (r.view === 'product') return E.viewModel(r.key).theme;
    if (r.view === 'catalogue') return { universe: r.u !== 'tous' ? r.u : 'sport', seed: 'catalogue' };
    return { universe: 'maison', seed: 'home' };
  }
  function routeLabel(r) {
    if (r.view === 'product') { const vm = E.viewModel(r.key); return { label: (U[vm.universe] || U.sport).label, title: vm.short }; }
    if (r.view === 'catalogue') return { label: r.u !== 'tous' ? U[r.u].label : 'Catalogue', title: r.u !== 'tous' ? 'Catalogue' : nf0.format(LIST.length) + ' produits' };
    return { label: 'Decathlon', title: 'Caméléon' };
  }

  let first = true, seq = 0;
  async function route() {
    const r = parse();
    const prev = S.route;
    const my = ++seq;              // une navigation plus récente rend celle-ci caduque
    S.route = r;
    closeSheets(true);
    stopVoice();
    // simple changement de filtre dans le catalogue : pas de rideau
    if (prev && prev.view === 'catalogue' && r.view === 'catalogue') {
      S.u = r.u; T.apply(themeSource(r)); syncCatalogueControls(); renderGrid(); return;
    }
    // même page d'accueil, ancre « univers »
    if (prev && prev.view === 'home' && r.view === 'home') { if (r.anchor) scrollToId(r.anchor); else scrollTo({ top: 0, behavior: FX.still() ? 'auto' : 'smooth' }); return; }

    const src = themeSource(r);
    const doRender = (theme = true) => {
      if (my !== seq) return;
      Mue.cancel(); Mue.settle();
      if (theme) T.apply(src);
      view.classList.remove('entered', 'mue');
      view.classList.add('pre');
      render(r);
      if (r.anchor) requestAnimationFrame(() => scrollToId(r.anchor, true));
      else scrollTo(0, 0);
    };
    if (first) {
      first = false;
      doRender();
      view.classList.add('pre');
      await (window.Intro ? window.Intro.revealing : Promise.resolve());
      if (my === seq) enter();
      return;
    }
    if (r.view === 'product') {
      /* Mue : la page entière glisse vers la palette du produit pendant que
         l'ancienne fiche s'efface puis que le produit entre (≈ 1,2 s en tout). */
      T.apply(src, { duration: 1050 });
      await Mue.exit(view);
      if (my !== seq) return;
      doRender(false);
      enter();
      view.focus({ preventScroll: true });
      announce(document.title);
      return;
    }
    const next = T.build(src);
    await FX.curtain({ vars: next.vars, ...routeLabel(r) }, doRender, () => { if (my === seq) enter(); });
    if (my !== seq) return;
    view.focus({ preventScroll: true });
    announce(document.title);
  }
  function enter() {
    view.classList.remove('pre', 'entered', 'mue');
    if (S.route && S.route.view === 'product' && S.vm) { Mue.play(view, S.vm); view.classList.add('mue'); }
    void view.offsetWidth;
    view.classList.add('entered');
    FX.reveal(view);
    FX.countUp($('.p-hero', view) || view);
  }
  function scrollToId(id, instant) {
    const el = document.getElementById(id); if (!el) return;
    el.scrollIntoView({ behavior: instant || FX.still() ? 'auto' : 'smooth', block: 'start' });
    const h = el.querySelector('h1, h2'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
  }
  addEventListener('hashchange', route);

  function render(r) {
    html.dataset.view = r.view;
    if (r.view !== 'product') { delete html.dataset.arch; S.vm = null; if (window.Lecture) Lecture.unmount(); }
    $$('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === (r.view === 'home' ? (r.anchor ? 'univers' : 'home') : r.view === 'catalogue' ? 'catalogue' : '')));
    $$('[data-nav]').forEach(a => a.classList.contains('on') ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    clearInterval(cdTimer);
    if (r.view === 'catalogue') { S.u = r.u; renderCatalogue(); }
    else if (r.view === 'product') renderProduct(r.key);
    else renderHome(r);
    renderBuybar();
    window.dispatchEvent(new CustomEvent('cameleon:render', { detail: { view: r.view, key: r.key || null } }));   // compte : suivi, « Pour vous »
  }

  /* ======================================================================
     ACCUEIL
     ====================================================================== */
  const HOME_PICKS = { velo: 'gravel', randonnee: 'p-11', montagne: 'p-73', neige: 'p-100', running: 'p-92', camping: 'p-29', voyage: 'p-18', raquette: 'socks' };
  const HOME_SELECTION = ['p-73', 'p-29', 'p-92', 'p-100', 'p-11', 'p-2'];

  function renderHome(r) {
    document.title = 'Decathlon × Caméléon — chaque sport change de peau';
    const G = item('gravel');
    const counts = {}; LIST.forEach(p => (counts[p.universe] = (counts[p.universe] || 0) + 1));
    const uniOrder = T.ORDER.filter(u => counts[u]);
    view.innerHTML = `
<section class="home-hero" aria-labelledby="homeTitle">
  <div class="hh-copy">
    <p class="eyebrow" data-enter style="--d:0">Decathlon × Caméléon</p>
    <h1 id="homeTitle" class="display">${FX.words('Chaque sport', 0)}<br>${FX.words('change', 2)} <em>${FX.words('de peau.', 3)}</em></h1>
    <p class="lead" data-enter style="--d:5">Une seule page, ${nf0.format(LIST.length)} équipements. Couleurs, mise en page et outils s'adaptent à chaque produit : un lot de chaussettes ne se présente pas comme un vélo gravel.</p>
    <div class="actions" data-enter style="--d:6">
      <a class="btn btn-primary btn-lg" href="#catalogue">Explorer le catalogue ${ICON.arrow}</a>
      <a class="btn btn-ghost btn-lg" href="#gravel">Découvrir le GRVL AF</a>
    </div>
  </div>
  <figure class="hh-product" data-enter="stage">
    <span class="hh-mood" aria-hidden="true" style="--len:6">GRAVEL</span>
    ${FX.motif('speed', 11)}
    <img class="hh-img" src="img/official/8766974-0-1200.webp" srcset="img/official/8766974-0-800.webp 800w, img/official/8766974-0-1200.webp 1200w" sizes="(max-width: 900px) 92vw, 56vw" width="1200" height="1200" alt="Vélo gravel Van Rysel GRVL AF beige crème" fetchpriority="high" decoding="async">
    <ul class="hh-specs" aria-label="Points clés du GRVL AF">
      <li style="--x:20%;--y:64%;--d:8"><b>SRAM Apex</b><span>1×12 vitesses</span></li>
      <li style="--x:76%;--y:30%;--d:9"><b>Fourche carbone</b><span>cadre aluminium</span></li>
      <li style="--x:84%;--y:74%;--d:10"><b>45 mm</b><span>Hutchinson Touareg</span></li>
    </ul>
    <figcaption class="hh-tag">
      <span>${esc(G.brand)} · Vélo gravel</span>
      <b>GRVL AF</b>
      <span class="hh-price">${money(G.price, '€')} <s>${money(G.prev, '€')}</s></span>
    </figcaption>
  </figure>
</section>

<section class="concept" aria-labelledby="conceptTitle">
  <div class="wrap">
    <h2 id="conceptTitle" class="h2 reveal">Le caméléon lit chaque fiche,<br><em>puis il change de peau.</em></h2>
    <div class="concept-grid">
      <article class="reveal"><h3>La couleur suit le sport</h3><p>Chaque produit est rattaché à un univers : vélo, randonnée, montagne, neige, running, camping… Sa palette se combine à la couleur réelle de l'article.</p></article>
      <article class="reveal"><h3>La mise en page suit l'usage</h3><p>Un produit du quotidien va à l'essentiel : lots, pointure, entretien. Un équipement technique déploie géométrie, composants et atelier.</p></article>
      <article class="reveal"><h3>Le confort de lecture suit chacun</h3><p>Lecture épurée, police très lisible, contraste renforcé, animations réduites et lecture à voix haute, mémorisés sur l'appareil.</p></article>
    </div>
  </div>
</section>

<section class="universes" id="univers" aria-labelledby="uniTitle">
  <div class="wrap">
    <div class="sec-head reveal"><p class="eyebrow">Univers</p><h2 id="uniTitle" class="h2">Survolez un univers :<br><em>la page en prend la couleur.</em></h2></div>
    <ul class="u-list" id="uList">
      ${uniOrder.map(u => {
        const it = item(HOME_PICKS[u]) || LIST.find(p => p.universe === u);
        const t = T.build({ universe: u, seed: u }).vars;
        return `<li class="reveal"><a class="u-row" href="#catalogue/${u}" data-preview="${u}" style="--u-acc:${t['--accent']};--u-acc2:${t['--accent-2']};--u-bg:${t['--bg']}">
          <span class="u-name">${esc(U[u].label)}</span>
          <span class="u-lead">${esc(U[u].lead || '')}</span>
          <span class="u-count">${counts[u]} produit${counts[u] > 1 ? 's' : ''}</span>
          <span class="u-sw" aria-hidden="true"><i></i><i></i><i></i></span>
          <span class="u-img" aria-hidden="true">${it ? img(it.thumb, '') : ''}</span>
          <span class="u-go" aria-hidden="true">${ICON.arrow}</span>
        </a></li>`;
      }).join('')}
    </ul>
  </div>
</section>

<section class="selection" aria-labelledby="selTitle">
  <div class="wrap">
    <div class="sec-head reveal"><p class="eyebrow">La sélection</p><h2 id="selTitle" class="h2">Six produits, <em>six identités.</em></h2>
      <a class="link-arrow" href="#catalogue">Tout le catalogue ${ICON.arrow}</a></div>
    <ul class="grid grid-sel">${HOME_SELECTION.map((k, i) => `<li class="reveal" style="--i:${i}">${card(item(k))}</li>`).join('')}</ul>
  </div>
</section>

<section class="duo" aria-labelledby="duoTitle">
  <div class="wrap">
    <div class="sec-head reveal"><p class="eyebrow">Géométrie variable</p><h2 id="duoTitle" class="h2">Du quotidien <em>à l'ultra-technique.</em></h2></div>
    <div class="duo-grid">
      ${duoPanel('socks', 'Produit du quotidien', 'Chaussettes RS 100', ['Choix du lot selon vos séances', 'Pointure en un geste', 'Zones renforcées expliquées', 'Entretien et impact climat'])}
      ${duoPanel('gravel', 'Équipement technique', 'Vélo gravel GRVL AF', ['Taille calculée selon votre stature', 'Composants pièce par pièce', 'Pression des pneus selon le terrain', 'Rendez-vous à l\'atelier'])}
    </div>
  </div>
</section>`;
  }
  function duoPanel(key, kicker, title, points) {
    const it = item(key);
    return `<a class="duo-card reveal" href="#${key}" style="${cardVars(it)}">
      <span class="duo-stage">${img(it.thumb, '')}</span>
      <span class="duo-body">
        <span class="duo-k">${kicker}</span>
        <b class="duo-t">${title}</b>
        <span class="duo-p">${points.map(p => `<span>${ICON.check}${p}</span>`).join('')}</span>
        <span class="duo-cta">Ouvrir la fiche ${ICON.arrow}</span>
      </span>
    </a>`;
  }

  // Aperçu d'univers au survol : la page entière change de palette
  let pvT;
  function preview(u) {
    clearTimeout(pvT);
    pvT = setTimeout(() => { if (S.route && S.route.view === 'home') T.apply(u ? { universe: u, seed: u } : { universe: 'maison', seed: 'home' }, { duration: 450 }); }, u ? 40 : 160);
  }
  view.addEventListener('pointerover', e => { const r = e.target.closest('[data-preview]'); if (r && matchMedia('(hover: hover)').matches) preview(r.dataset.preview); });
  view.addEventListener('pointerout', e => { const r = e.target.closest('#uList'); if (r && !r.contains(e.relatedTarget)) preview(null); });
  view.addEventListener('focusin', e => { const r = e.target.closest('[data-preview]'); if (r) preview(r.dataset.preview); });
  view.addEventListener('focusout', e => { if (e.target.closest('[data-preview]') && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('[data-preview]'))) preview(null); });

  /* ======================================================================
     CATALOGUE
     ====================================================================== */
  function renderCatalogue() {
    document.title = 'Catalogue — Decathlon × Caméléon';
    const counts = { tous: LIST.length }; LIST.forEach(p => (counts[p.universe] = (counts[p.universe] || 0) + 1));
    const fams = [...new Set(LIST.map(p => p.category))].sort((a, b) => (E.CATFR[a] || a).localeCompare(E.CATFR[b] || b, 'fr'));
    view.innerHTML = `
<section class="cat" aria-labelledby="catTitle">
  <div class="wrap">
    <header class="cat-head">
      <p class="eyebrow" data-enter style="--d:0">Catalogue</p>
      <h1 id="catTitle" class="display display-sm">${FX.words('Tout l\'équipement.', 0)} <em>${FX.words('Chaque produit sa peau.', 2)}</em></h1>
      <div class="cat-bar" data-enter style="--d:4">
        <label class="search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>
          <span class="sr">Rechercher dans le catalogue</span><input id="q" type="search" placeholder="Sac 20 L, doudoune, tente, gravel…" autocomplete="off" value="${esc(S.q)}"></label>
        <label class="select"><span>Famille</span><select id="fam"><option value="toutes">Toutes</option>${fams.map(f => `<option value="${esc(f)}" ${S.fam === f ? 'selected' : ''}>${esc(E.CATFR[f] || f)}</option>`).join('')}</select></label>
        <label class="select"><span>Trier</span><select id="sort">
          <option value="univers">Par univers</option><option value="niveau">Adapté à mon niveau</option><option value="prix-asc">Prix croissant</option><option value="prix-desc">Prix décroissant</option><option value="nom">Nom, de A à Z</option></select></label>
      </div>
      <div class="chips" role="group" aria-label="Filtrer par univers" data-enter style="--d:5">
        ${['tous', ...T.ORDER.filter(u => counts[u])].map(u => `<button class="chip" data-u="${u}" aria-pressed="${S.u === u}">${u === 'tous' ? 'Tous' : esc(U[u].label)}<small>${counts[u]}</small></button>`).join('')}
      </div>
    </header>
    <p class="cat-level" id="catLevel" hidden></p>
    <p class="cat-count" id="catCount" aria-live="polite"></p>
    <ul class="grid grid-cat" id="grid"></ul>
  </div>
</section>`;
    $('#sort').value = S.sort;
    renderGrid();
  }
  function syncCatalogueControls() { $$('[data-u]', view).forEach(b => b.setAttribute('aria-pressed', b.dataset.u === S.u)); }
  function filtered() {
    const q = norm(S.q).trim().split(/\s+/).filter(Boolean);
    let list = LIST.filter(p => (S.u === 'tous' || p.universe === S.u) && (S.fam === 'toutes' || p.category === S.fam));
    if (q.length) list = list.filter(p => { const hay = norm([p.name, p.short, p.brand, E.CATFR[p.category], p.category, (U[p.universe] || {}).label, p.original].join(' ')); return q.every(w => hay.includes(w)); });
    const ord = u => { const i = T.ORDER.indexOf(u); return i < 0 ? 99 : i; };
    const eurish = p => p.price; // tri à l'intérieur d'une même devise ; € et $ restent affichés tels quels
    const sorts = {
      univers: (a, b) => ord(a.universe) - ord(b.universe) || (b.official ? 1 : 0) - (a.official ? 1 : 0) || a.name.localeCompare(b.name, 'fr'),
      'prix-asc': (a, b) => eurish(a) - eurish(b), 'prix-desc': (a, b) => eurish(b) - eurish(a),
      nom: (a, b) => a.name.localeCompare(b.name, 'fr'),
      // niveau : d'abord les produits dont la technicité correspond (simple ↔ débutant, technique ↔ expert)
      niveau: (a, b) => lvGap(a) - lvGap(b) || sorts.univers(a, b)
    };
    return list.sort(sorts[S.sort] || sorts.univers);
  }
  const LV_TARGET = { debutant: 0, intermediaire: 1, expert: 2 }, CX_RANK = { simple: 0, intermediate: 1, complex: 2 };
  const curLevel = () => (LV_TARGET[html.dataset.level] != null ? html.dataset.level : 'debutant');
  const lvGap = p => Math.abs((CX_RANK[p.complexity] ?? 1) - LV_TARGET[curLevel()]);
  function levelLine() {
    const el = $('#catLevel'); if (!el) return;
    if (S.sort !== 'niveau') { el.hidden = true; return; }
    const st = window.Profil ? Profil.state() : {}, name = { debutant: 'débutant', intermediaire: 'intermédiaire', expert: 'expert' }[curLevel()];
    const why = st.auto ? 'estimé d\'après votre navigation' : 'choisi avec le conseiller';
    el.innerHTML = `<span>Trié pour un niveau <b>${name}</b>, ${why}.</span><button type="button" class="link-btn" data-call-bot>Changer de niveau</button>${st.consent === 'oui' && st.manual && st.estimate ? '<button type="button" class="link-btn" data-profil-resume>Laisser le site estimer</button>' : ''}`;
    el.hidden = false;
  }
  document.addEventListener('click', e => { if (e.target.closest('[data-profil-resume]') && window.Profil) Profil.resume(); });
  function renderGrid() {
    const grid = $('#grid'); if (!grid) return;
    const list = filtered();
    levelLine();
    $('#catCount').textContent = list.length ? `${list.length} produit${list.length > 1 ? 's' : ''}${S.u !== 'tous' ? ' · ' + U[S.u].label : ''}` : '';
    grid.innerHTML = list.length
      ? list.map((p, i) => `<li class="reveal" style="--i:${i % 8}">${card(p)}</li>`).join('')
      : `<li class="empty"><p><b>Aucun produit ne correspond.</b> Essayez un autre mot ou retirez un filtre.</p><button class="btn btn-ghost" data-reset>Réinitialiser les filtres</button></li>`;
    FX.reveal(grid);
  }
  let qT;
  view.addEventListener('input', e => {
    if (e.target.id === 'q') { S.q = e.target.value; clearTimeout(qT); qT = setTimeout(renderGrid, 120); }
  });
  view.addEventListener('change', e => {
    if (e.target.id === 'sort') { S.sort = e.target.value; S.sortTouched = true; renderGrid(); }
    if (e.target.id === 'fam') { S.fam = e.target.value; renderGrid(); }
  });

  /* ======================================================================
     FICHE PRODUIT — modules
     ====================================================================== */
  const R = {};
  const color = () => S.vm.colors[S.color] || S.vm.colors[0];
  function currentSku() {
    const sizes = color().sizes || [];
    return sizes.find(s => s.size === S.size) || (S.vm.official ? sizes.find(s => s.stores > 0) || sizes[0] : null);
  }
  const unitPrice = () => { const k = currentSku(); return k ? k.price : S.vm.price; };
  const lineMult = () => (S.vm.key === 'socks' ? S.pack : 1);
  const uOf = vm => U[vm.universe] || U.sport;

  R.hero = vm => {
    const c = color(), sku = currentSku();
    const price = sku ? sku.price : vm.price, prev = sku && sku.prev;
    const stores = (c.sizes || []).reduce((a, s) => a + (s.stores || 0), 0);
    const big = s => vm.key === 'gravel' ? s.replace('-800', '-1200') : s;
    const note = vm.key === 'socks' ? `soit ${money(price / 3, '€')} la paire` : vm.currency === '$' ? 'Prix catalogue d\'origine, en dollars US' : '';
    const end = prev && sku.end ? `<p class="countdown" data-end="${sku.end}">Offre valable encore <b data-cd></b></p>` : '';
    const secondary = vm.arch === 'tech'
      ? `<button class="btn btn-ghost btn-lg" data-scroll="${vm.modules.includes('workshop') ? 'workshop' : 'specs'}">${ICON.wrench} Atelier et réglages</button>`
      : vm.key === 'socks' ? `<button class="btn btn-ghost btn-lg" data-scroll="pack">Choisir le lot</button>`
      : `<button class="btn btn-ghost btn-lg" data-scroll="access">Compléter l'équipement</button>`;
    return `
<section class="p-hero" aria-labelledby="pTitle">
  <div class="wrap">
    <nav class="crumbs" aria-label="Fil d'Ariane" data-enter style="--d:0"><a href="#accueil">Accueil</a><span aria-hidden="true">/</span><a href="#catalogue">Catalogue</a><span aria-hidden="true">/</span><a href="#catalogue/${vm.universe}">${esc(uOf(vm).label)}</a></nav>
    <div class="p-grid">
      <div class="p-media">
        <div class="p-stage" data-enter="stage">
          <span class="p-mood" aria-hidden="true" style="--len:${uOf(vm).mood.length}">${esc(uOf(vm).mood)}</span>
          ${FX.motif(uOf(vm).motif, E.hash(vm.key))}
          <span class="p-shadow" aria-hidden="true"></span>
          <button class="p-zoom" data-lb="${big(c.images[0])}" data-cap="${esc(vm.name)}" aria-label="Agrandir la photo">
            <img id="heroImg" src="${c.images[0]}" ${vm.key === 'gravel' ? `srcset="${c.images[0]} 800w, ${big(c.images[0])} 1200w" sizes="(max-width: 900px) 92vw, 50vw"` : ''} width="800" height="800" alt="${esc(vm.name)}${c.label ? ', coloris ' + esc(c.label.toLowerCase()) : ''}" fetchpriority="high" decoding="async">
            <span class="p-zoom-i">${ICON.zoom}</span>
          </button>
          <span class="p-sheen" aria-hidden="true"></span>
        </div>
        ${c.images.length > 1 ? `<div class="thumbs" role="group" aria-label="Photos du produit" data-enter style="--d:6">${c.images.map((s, i) => `<button class="thumb" data-img="${s}" aria-pressed="${!i}" aria-label="Photo ${i + 1} sur ${c.images.length}">${img(s, '')}</button>`).join('')}</div>` : ''}
      </div>
      <div class="p-info">
        <p class="eyebrow" data-enter style="--d:1">${esc(vm.brand)} · ${esc(vm.catFr)}</p>
        <h1 id="pTitle" class="p-title">${FX.words(vm.name, 1)}</h1>
        ${vm.rating ? `<p class="rating" data-enter style="--d:4">${stars(vm.rating)}<b>${vm.rating.toFixed(1).replace('.', ',')}</b><span>/ 5 · ${nf0.format(vm.ratingCount)} avis clients</span></p>` : ''}
        <p class="p-catch" data-enter style="--d:4">${esc(vm.catch)}</p>
        <div class="price-block" data-enter style="--d:5">
          <span class="price" id="price" data-v="${price * lineMult()}">${money(price * lineMult(), vm.currency)}</span>
          ${prev ? `<s>${money(prev, vm.currency)}</s><span class="disc">−${sku.discount} %</span>` : ''}
          ${note ? `<span class="price-note" id="priceNote">${note}</span>` : ''}
        </div>
        ${end}
        ${vm.colors.length > 1 ? `<div class="field" data-enter style="--d:6"><div class="field-head"><b id="colLbl">Coloris</b><span id="colName">${esc(c.label)}</span></div>
          <div class="swatches" role="radiogroup" aria-labelledby="colLbl">${vm.colors.map((k, i) => `<button role="radio" class="swatch" aria-checked="${i === S.color}" tabindex="${i === S.color ? 0 : -1}" data-color="${i}" style="--sw:${k.hex}" aria-label="${esc(k.label)}${k.available ? '' : ', épuisé'}" ${k.available ? '' : 'data-out'}><i></i></button>`).join('')}</div></div>` : ''}
        ${sizesHTML(vm, c, sku)}
        <div class="cta" data-enter style="--d:8">
          <button class="btn btn-primary btn-lg" id="addCart">${ICON.bag}<span>Ajouter au panier</span></button>
          ${secondary}
        </div>
        <ul class="assure" data-enter style="--d:9">
          ${vm.official ? `<li>${ICON.store}${stores ? `En stock dans <b>${stores}</b> disponibilités magasin` : 'Disponible en ligne'}</li>` : `<li>${ICON.store}Retrait en magasin ou livraison à domicile</li>`}
          ${vm.guarantee ? `<li>${ICON.shield}${esc(vm.guarantee)}</li>` : ''}
        </ul>
      </div>
    </div>
  </div>
</section>`;
  };
  function sizesHTML(vm, c, sku) {
    const sizes = c.sizes || [];
    if (!sizes.length) return '';
    const label = /^shoe|sock/.test(vm.sizeMode || (vm.key === 'socks' ? 'sock' : '')) ? 'Pointure' : 'Taille';
    const helper = vm.key === 'socks'
      ? `<label class="smart-size">Je chausse du <input type="number" id="shoeIn" min="30" max="50" inputmode="numeric" placeholder="41" aria-describedby="szLbl"></label>`
      : vm.key === 'gravel' ? `<button class="link-btn" data-scroll="fit">Trouver ma taille</button>`
      : vm.modules.includes('sizeguide') ? `<button class="link-btn" data-scroll="sizeguide">Guide des tailles</button>` : '';
    return `<div class="field" data-enter style="--d:7"><div class="field-head"><b id="szLbl">${label}</b>${helper}</div>
      <div class="sizes ${vm.key === 'gravel' ? 'sizes-tech' : ''}" role="radiogroup" aria-labelledby="szLbl">${sizes.map(s => {
        const on = sku && s.size === sku.size, out = vm.official && !s.stores && !s.online;
        const sub = vm.key === 'gravel' ? `<small>${vm.fit[s.size] ? vm.fit[s.size].join('–') + ' cm' : 'Hors guide'}</small>` : '';
        return `<button role="radio" class="size" aria-checked="${!!on}" tabindex="${on || (!sku && s === sizes[0]) ? 0 : -1}" data-size="${esc(s.size)}" ${out ? 'data-out aria-label="' + esc(s.size) + ', indisponible"' : ''}><b>${esc(s.size)}</b>${sub}</button>`;
      }).join('')}</div>
      ${!vm.official ? '<p class="field-note" id="sizeNote" aria-live="polite">Sélectionnez une taille.</p>' : ''}</div>`;
  }

  R.essentials = vm => `
<section class="essentials" aria-label="L'essentiel">
  <div class="wrap"><dl class="ess reveal">${vm.essentials.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></div>
</section>`;

  const secHead = (kicker, title, id, lead) => `<div class="sec-head reveal"><p class="eyebrow">${kicker}</p><h2 class="h2" id="${id}">${title}</h2>${lead ? `<p class="lead">${lead}</p>` : ''}</div>`;

  /* --- Chaussettes : lots --- */
  R.pack = vm => {
    const p = (color().sizes[0] || {}).price || 3.99;
    const lots = Math.ceil((S.sessions + 1) / 3);
    return `
<section class="block pack" id="pack" aria-labelledby="packT"><div class="wrap">
  ${secHead('Lots', 'Combien de paires <em>pour votre semaine ?</em>', 'packT', 'Une paire par séance, plus une d\'avance pendant que l\'autre sèche.')}
  <div class="pack-grid">
    <div class="panel reveal">
      <label class="range-lbl" for="sessions">Je joue <output id="sessOut">${S.sessions}</output> fois par semaine</label>
      <input type="range" id="sessions" min="1" max="7" value="${S.sessions}" style="--p:${(S.sessions - 1) / 6 * 100}%">
      <p class="reco" id="packReco">Conseil : <b>${lots} lot${lots > 1 ? 's' : ''}</b>, soit ${lots * 3} paires.</p>
    </div>
    <div class="lots" role="radiogroup" aria-label="Nombre de lots">
      ${[1, 2, 3].map(n => `<button role="radio" class="lot reveal" style="--i:${n}" aria-checked="${S.pack === n}" tabindex="${S.pack === n ? 0 : -1}" data-pack="${n}">
        <span class="lot-n">${n * 3}<small>paires</small></span><span class="lot-p">${money(p * n, '€')}</span><span class="lot-u">${money(p / 3, '€')} la paire</span>${n === lots ? '<em>Conseillé</em>' : ''}</button>`).join('')}
    </div>
  </div>
</div></section>`;
  };

  /* --- Chaussettes : anatomie --- */
  R.anatomy = vm => {
    const zones = [
      { id: 'talon', x: 24, y: 76, t: 'Talon renforcé', d: vm.benefits[0].value },
      { id: 'pointe', x: 88, y: 84, t: 'Pointe renforcée', d: 'Le bout du pied frotte à chaque appui : la maille y est renforcée.' },
      { id: 'plante', x: 58, y: 88, t: 'Bouclette sous le pied', d: vm.features[0].text.split('\n')[0].replace(/\s+/g, ' ') },
      { id: 'tige', x: 27, y: 16, t: 'Tige haute', d: vm.benefits[2].value + '.' }
    ];
    return `
<section class="block anatomy" id="anatomy" aria-labelledby="anaT"><div class="wrap">
  ${secHead('Conception', 'Là où ça frotte, <em>c\'est renforcé.</em>', 'anaT', 'Sélectionnez une zone pour voir son rôle.')}
  <div class="ana-grid">
    <div class="ana-fig reveal">
      <svg viewBox="0 0 120 120" aria-hidden="true" class="sock-svg" data-z="talon">
        <path class="sock-out" pathLength="1" d="M18 6h30v58c0 6 4 10 10 12l40 12c10 3 14 10 12 18-2 7-9 10-17 9L34 104c-12-2-18-11-16-24Z"/>
        <path class="sock-zone z-talon" d="M18 70c0 14 6 26 22 30l4-20c-8-2-12-6-12-12Z"/>
        <path class="sock-zone z-pointe" d="M92 88c8 2 14 8 12 16-2 6-8 8-14 7l-6-20Z"/>
        <path class="sock-zone z-plante" d="M44 96l40 10 4-12-40-12Z"/>
        <path class="sock-zone z-tige" d="M18 6h30v14H18Z"/>
      </svg>
      ${zones.map((z, i) => `<button class="zone-btn" data-zone="${z.id}" style="--x:${z.x}%;--y:${z.y}%" aria-pressed="${!i}" aria-controls="zoneOut"><span class="sr">${z.t}</span></button>`).join('')}
    </div>
    <div class="zone-out reveal" id="zoneOut" aria-live="polite">
      ${zones.map((z, i) => `<article class="zone-card" data-zcard="${z.id}" ${i ? 'hidden' : ''}><h3>${z.t}</h3><p>${termify(esc(z.d))}</p></article>`).join('')}
      <p class="comp"><b>Composition</b> ${esc((color().composition || '').replace(/^Chaussettes:\s*/, '').replace(/\.0%/g, ' %'))}</p>
    </div>
  </div>
</div></section>`;
  };

  /* --- Chaussettes : durabilité (données de la fiche) --- */
  R.durability = vm => {
    const comp = (color().composition || '').replace(/^.*?:\s*/, '').split(',').map(x => { const m = x.trim().match(/([\d.]+)%\s*(.+)/); return m && [m[2], +m[1]]; }).filter(Boolean).sort((a, b) => b[1] - a[1]);
    const tests = ['Toxicologie', 'Résistance aux UV', 'Résistance à l\'abrasion', 'Vieillissement accéléré', 'Lavages répétés', 'Tests terrain en conditions de jeu'];
    return `
<section class="block durab" id="durab" aria-labelledby="durT"><div class="wrap">
  ${secHead('Résistance', 'Testée avant <em>d\'arriver dans votre sac.</em>', 'durT')}
  <div class="dur-grid">
    <ul class="checks reveal">${tests.map(t => `<li>${ICON.check}${t}</li>`).join('')}</ul>
    <div class="panel reveal"><h3>Composition</h3>
      <div class="comp-bar" role="img" aria-label="${comp.map(c => c[1] + ' % ' + c[0]).join(', ')}">${comp.map(([n, v], i) => `<i style="--v:${v};--i:${i}"></i>`).join('')}</div>
      <ul class="comp-legend">${comp.map(([n, v], i) => `<li style="--i:${i}"><i></i>${esc(n)} <b>${nf0.format(v)} %</b></li>`).join('')}</ul></div>
    <div class="panel reveal"><h3>Entretien</h3><ul class="dash">${vm.care.map(c => `<li>${esc(c)}</li>`).join('')}</ul></div>
  </div>
</div></section>`;
  };

  R.sports = vm => `
<section class="block sports" aria-labelledby="spT"><div class="wrap">
  ${secHead('Polyvalence', `Une chaussette, <em>${vm.sports.length} sports de raquette.</em>`, 'spT')}
  <ul class="sport-words reveal">${vm.sports.map((s, i) => `<li style="--i:${i}">${esc(s)}</li>`).join('')}</ul>
</div></section>`;

  /* --- Vélo : taille --- */
  R.fit = vm => `
<section class="block fit" id="fit" aria-labelledby="fitT"><div class="wrap">
  ${secHead('Géométrie', 'Votre taille, <em>au centimètre.</em>', 'fitT', 'Indiquez votre stature : taille conseillée, dimensions des composants et silhouette s\'ajustent. Valeurs issues de la fiche officielle.')}
  <div class="fit-grid">
    <div class="panel fit-ctrl reveal">
      <label class="range-lbl" for="hIn">Je mesure <output id="hOut">${S.height}</output> cm</label>
      <input type="range" id="hIn" min="150" max="200" value="${S.height}">
      <div class="fit-scale" aria-hidden="true">${Object.entries(vm.fit).map(([k, [a, b]]) => `<span style="--a:${(a - 150) / 50 * 100}%;--b:${(Math.min(b, 200) - 150) / 50 * 100}%" data-fsz="${k}">${k}</span>`).join('')}</div>
      <div class="fit-result" aria-live="polite"><span>Taille conseillée</span><b id="fitSize">M</b><p id="fitNote"></p>
        <button class="btn btn-primary btn-sm" id="applyFit">Choisir cette taille</button></div>
      <dl class="fit-dims" id="fitDims"></dl>
    </div>
    <div class="fit-viz reveal" aria-hidden="true">
      <svg viewBox="0 0 400 300" id="fitSvg">
        <line x1="0" y1="262" x2="400" y2="262" class="ground"/>
        <g id="bikeG" class="bike-g"></g><g id="riderG" class="rider-g"></g><g id="dimG" class="dim-g"></g>
      </svg>
    </div>
  </div>
</div></section>`;

  /* --- Vélo : composants --- */
  const capFirst = s => s.charAt(0) + s.slice(1).toLowerCase();
  R.components = vm => {
    const keep = vm.features.filter(f => !/GAMME|CHOISIR|ENTRETIEN|PROTECTION|PETITES/.test(f.title));
    const unitRe = /(\d+(?:[.,]\d+)?)\s?(mm|g|kg|Kg|bar|psi|vitesses)\b/g;
    return `
<section class="block comps" id="comps" aria-labelledby="cmpT"><div class="wrap">
  ${secHead('Composants', 'Pièce <em>par pièce.</em>', 'cmpT')}
  <div class="comp-ui reveal">
    <div class="comp-tabs" role="tablist" aria-label="Composants" aria-orientation="vertical">
      ${keep.map((f, i) => `<button role="tab" id="ct${i}" aria-controls="cp${i}" aria-selected="${!i}" tabindex="${i ? -1 : 0}" class="ctab">${esc(capFirst(f.title.replace(/ADAPTEES/, 'ADAPTÉES').replace(/FREINAGE HYDRAULIQUE A/, 'FREINAGE HYDRAULIQUE À').replace(/POIDS DU VELO/, 'POIDS DU VÉLO')))}</button>`).join('')}
    </div>
    <div class="comp-panels">
      ${keep.map((f, i) => {
        const nums = [...new Set([...f.text.matchAll(unitRe)].map(m => m[1] + '|' + m[2].toLowerCase()))].slice(0, 4);
        return `<div role="tabpanel" id="cp${i}" aria-labelledby="ct${i}" class="cpanel" tabindex="0" ${i ? 'hidden' : ''}>
          ${nums.length ? `<div class="readouts">${nums.map(n => { const [v, u] = n.split('|'); return `<span class="ro"><b>${esc(v)}</b><small>${esc(u)}</small></span>`; }).join('')}</div>` : ''}
          <div class="ctext"><p>${termify(esc(f.text.trim())).replace(/\n\n+/g, '</p><p>').replace(/\n/g, '<br>')}</p></div>
        </div>`;
      }).join('')}
    </div>
  </div>
</div></section>`;
  };
  function termify(t) {
    Object.keys(E.TERMS).forEach(k => { t = t.replace(new RegExp('\\b(' + k + ')\\b', 'i'), `<button class="term" data-term="${k}" title="${esc(E.TERMS[k])}">$1</button>`); });
    return t;
  }

  /* --- Vélo : terrain --- */
  R.terrain = vm => `
<section class="block terrain" id="terrain" aria-labelledby="terT">
  <div class="terrain-bg" aria-hidden="true"><img src="${vm.terrainImg}" alt="" width="800" height="533" loading="lazy" decoding="async"></div>
  <div class="wrap">
    ${secHead('Sur le terrain', 'La bonne pression <em>pour votre sortie.</em>', 'terT', `Pneus de ${vm.tyre.width} mm, plage constructeur de ${String(vm.tyre.min).replace('.', ',')} à ${String(vm.tyre.max).replace('.', ',')} bar avec chambre à air.`)}
    <div class="ter-grid">
      <div class="panel reveal">
        <div class="seg" role="radiogroup" aria-label="Type de terrain">
          ${[['route', 'Route'], ['gravier', 'Gravier'], ['boue', 'Boue et sous-bois']].map(([k, l]) => `<button role="radio" aria-checked="${S.terrain === k}" tabindex="${S.terrain === k ? 0 : -1}" data-terrain="${k}">${l}</button>`).join('')}
        </div>
        <label class="range-lbl" for="wIn">Cycliste et bagages : <output id="wOut">${S.weight}</output> kg</label>
        <input type="range" id="wIn" min="45" max="110" value="${S.weight}">
        <p class="ter-tip" id="terTip" aria-live="polite"></p>
      </div>
      <div class="gauge panel reveal" role="img" aria-labelledby="gVal">
        <svg viewBox="0 0 200 120" aria-hidden="true"><path class="g-track" d="M20 110a80 80 0 0 1 160 0"/><path class="g-fill" id="gFill" d="M20 110a80 80 0 0 1 160 0"/><g id="gNeedle"><line x1="100" y1="110" x2="100" y2="44"/></g><circle cx="100" cy="110" r="6"/></svg>
        <div class="g-val" id="gVal"><b id="gBar">3,0</b><span>bar</span><small id="gPsi">44 psi</small></div>
        <div class="g-mm" aria-hidden="true"><span>2,5</span><span>3,5</span></div>
      </div>
    </div>
  </div>
</section>`;

  /* --- Atelier --- */
  R.workshop = vm => {
    const days = [], now = new Date();
    for (let d = 1; days.length < 5; d++) { const dt = new Date(now); dt.setDate(now.getDate() + d); if (dt.getDay() !== 0) days.push(dt); }
    const services = vm.key === 'gravel'
      ? [['Réglage à votre taille', 'Selle, cintre et freins ajustés à votre morphologie.'], ['Révision après rodage', 'Tension des câbles, rayons et serrages.'], ['Passage en tubeless', 'Avec les valves et le liquide cités dans la fiche.']]
      : [['Diagnostic', 'Contrôle complet de l\'équipement.'], ['Réglage personnalisé', 'Adapté à votre morphologie et à votre pratique.'], ['Réparation', 'Pièces détachées et devis en magasin.']];
    const lbl = d => d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
    return `
<section class="block workshop" id="workshop" aria-labelledby="wsT"><div class="wrap">
  ${secHead('Atelier', 'Réservez votre passage <em>à l\'atelier.</em>', 'wsT', 'Choisissez un créneau : le magasin vous confirme le rendez-vous.')}
  <div class="ws-grid">
    <ul class="services reveal">${services.map(([a, b]) => `<li>${ICON.wrench}<span><b>${a}</b><small>${b}</small></span></li>`).join('')}</ul>
    <div class="panel reveal">
      <div class="cal" role="radiogroup" aria-label="Créneaux">
        ${days.map(d => `<div class="day"><p class="dh"><b>${d.toLocaleDateString('fr-FR', { weekday: 'short' })}</b><span>${d.getDate()}</span></p>
          ${['9:30', '11:00', '14:00', '16:30'].map((t, ti) => { const v = lbl(d) + ' à ' + t; return `<button role="radio" class="slot" aria-checked="${S.slot === v}" tabindex="${d === days[0] && !ti ? 0 : -1}" data-slot="${v}" aria-label="${v}">${t}</button>`; }).join('')}</div>`).join('')}
      </div>
      <div class="ws-confirm"><p id="slotOut" aria-live="polite">${S.slot ? 'Créneau choisi : <b>' + esc(S.slot) + '</b>' : 'Aucun créneau sélectionné.'}</p>
        <button class="btn btn-primary" id="bookSlot" ${S.slot ? '' : 'disabled'}>Demander ce rendez-vous</button></div>
    </div>
  </div>
</div></section>`;
  };

  /* --- Garantie (vélo) --- */
  R.warranty = vm => `
<section class="block warranty" id="warranty" aria-labelledby="waT"><div class="wrap">
  ${secHead('Garantie', 'Fait pour durer, <em>écrit noir sur blanc.</em>', 'waT')}
  <div class="wa-bars reveal">${vm.warranty.map(([n, d, p], i) => `<div class="wa" style="--p:${p}%;--i:${i}"><span>${n}</span><div class="bar"><i></i></div><b>${d}</b></div>`).join('')}</div>
  <div class="notes reveal">
    <p><b>Charge maximale</b>${esc(vm.restriction)}.</p>
    <p><b>Dans la boîte</b>${vm.boxContents.map(esc).join(' · ')}</p>
    <p><b>Tests</b>Norme ISO 4210 : rigidité latérale, absorption frontale de la fourche, confort. Tests terrain longue durée.</p>
  </div>
</div></section>`;

  /* --- Catalogue : sur le terrain --- */
  R.field = vm => `
<section class="block field-sec" id="field" aria-labelledby="fdT">
  <div class="field-motif" aria-hidden="true">${FX.motif(uOf(vm).motif, E.hash(vm.key) + 3)}</div>
  <div class="wrap">
    ${secHead(esc(uOf(vm).label), esc(vm.field.title) + '.', 'fdT', esc(vm.field.text))}
    <ol class="tips">${vm.field.tips.map((t, i) => `<li class="reveal" style="--i:${i}"><p>${esc(t)}</p></li>`).join('')}</ol>
  </div>
</section>`;

  R.capacity = vm => {
    const items = [['Gourde 1 L', 1], ['Coupe-vent', 2], ['Pique-nique', 2], ['Polaire', 4], ['Trousse de secours', 1], ['Doudoune', 5], ['Vêtements de rechange', 8], ['Sac de couchage', 10], ['Popote', 3], ['Tente 2 places', 15]];
    let left = vm.capacity; const fit = [];
    for (const [n, l] of items) if (l <= left) { fit.push([n, l]); left -= l; }
    return `
<section class="block capacity" id="capacity" aria-labelledby="capT"><div class="wrap">
  ${secHead('Volume', `${vm.capacity} litres, <em>concrètement.</em>`, 'capT', 'Exemple de chargement, à titre indicatif.')}
  <div class="cap-grid reveal">
    <div class="cap-bar" role="img" aria-label="${fit.map(f => f[0]).join(', ')}">${fit.map(([n, l], i) => `<span style="--l:${l};--i:${i}" title="${n}"></span>`).join('')}${left ? `<span class="free" style="--l:${left}"></span>` : ''}</div>
    <ul class="cap-list">${fit.map(([n, l], i) => `<li style="--i:${i}"><i></i>${n}<b>${l} L</b></li>`).join('')}${left ? `<li class="free"><i></i>Place restante<b>${left} L</b></li>` : ''}</ul>
  </div>
</div></section>`;
  };

  R.sizeguide = vm => {
    const shoe = /^shoe/.test(vm.sizeMode), kids = vm.sizeMode === 'kids';
    return `
<section class="block sizeguide" id="sizeguide" aria-labelledby="sgT"><div class="wrap">
  ${secHead('Guide des tailles', shoe ? 'Votre pointure <em>en un geste.</em>' : 'Votre taille, <em>sans mètre ruban.</em>', 'sgT', 'Recommandation indicative : en cas de doute entre deux tailles, essayez en magasin.')}
  <div class="panel sg reveal">
    ${shoe ? `<label class="range-lbl" for="sgIn">Longueur de mon pied : <output id="sgOut">26</output> cm</label><input type="range" id="sgIn" min="22" max="31" step="0.5" value="26" data-sg="shoe">`
      : kids ? `<label class="range-lbl" for="sgIn">Mon enfant mesure <output id="sgOut">130</output> cm</label><input type="range" id="sgIn" min="110" max="170" value="130" data-sg="kids">`
      : `<label class="range-lbl" for="sgIn">Je mesure <output id="sgOut">175</output> cm</label><input type="range" id="sgIn" min="150" max="200" value="175" data-sg="cloth">`}
    <p class="reco" id="sgReco" aria-live="polite"></p>
    <button class="btn btn-primary btn-sm" id="applySg">Sélectionner cette taille</button>
  </div>
</div></section>`;
  };

  R.people = vm => `
<section class="block people" id="people" aria-labelledby="ppT"><div class="wrap">
  ${secHead('Couchage', `${vm.people} place${vm.people > 1 ? 's' : ''}, <em>de quoi dormir sereinement.</em>`, 'ppT', 'Comptez une place de plus si vous voulez ranger vos sacs à l\'intérieur.')}
  <div class="berths reveal" aria-hidden="true">${Array.from({ length: vm.people }, (_, i) => `<span style="--i:${i}"></span>`).join('')}</div>
</div></section>`;

  /* --- Compléments --- */
  R.access = vm => `
<section class="block access" id="access" aria-labelledby="accT"><div class="wrap">
  ${secHead('Compléments', 'Complétez <em>votre équipement.</em>', 'accT', vm.official ? '' : `Sélection dans l'univers ${esc(uOf(vm).label.toLowerCase())}, adaptée à ce type de produit.`)}
  <ul class="grid grid-acc">${vm.acc.map((p, i) => { const it = item('p-' + p.id); return `<li class="reveal" style="--i:${i}">${card(it)}<p class="why">${esc(p.why)}</p></li>`; }).join('')}</ul>
  ${vm.spare ? `<div class="spare reveal"><h3>Pièces conseillées par la fiche officielle</h3><ul>${vm.spare.map(s => `<li><b>${esc(s.name)}</b><span>${esc(s.why)}</span><small>Réf. ${s.ref}</small></li>`).join('')}</ul></div>` : ''}
</div></section>`;

  /* --- Seconde vie --- */
  R.secondlife = vm => {
    let cards;
    if (vm.key === 'gravel') cards = [
      ['Standards ouverts', `<ul class="std">${['Boîtier BSA 68 mm', 'Disques Centerlock', 'Axes 12×100 / 12×142', 'Tige de selle Ø 27,2', 'Cintre Ø 31,8', 'Cassette 12 vitesses'].map(s => `<li>${s}</li>`).join('')}</ul><p class="muted">Des pièces faciles à trouver : le vélo reste réparable longtemps.</p>`],
      ['Entretien', `<p>${esc(vm.maintenance)}</p>`],
      ['Stockage', `<p>${esc(vm.storage).replace(/\n/g, '<br>')}</p>`]
    ];
    else if (vm.key === 'socks') cards = [
      ['Impact climat', `<p class="big-num"><b data-count="${vm.climate}" data-dec="2">${String(vm.climate).replace('.', ',')}</b> kg CO₂e</p><p class="muted">par lot, de la production à la fin de vie (donnée de la fiche).</p>`],
      ['Faire durer', `<ul class="dash"><li>${esc(vm.maintenance.split('\n')[0])}</li><li>Lavez à l'envers pour préserver la bouclette.</li><li>Alternez les paires.</li></ul>`],
      ['Après usage', '<p>Rapportez vos textiles usés en magasin : ils sont collectés pour être réemployés ou recyclés.</p>']
    ];
    else cards = [
      ['Faire durer', '<p>Suivez les conseils d\'entretien de l\'étiquette et faites sécher l\'équipement avant de le ranger.</p>'],
      ['Réparer', '<p>L\'atelier en magasin diagnostique, répare et propose les pièces détachées disponibles.</p>'],
      ['Seconde vie', '<p>Un équipement en bon état peut être revendu d\'occasion en magasin plutôt que de dormir au placard.</p>']
    ];
    return `
<section class="block second" id="second" aria-labelledby="slT"><div class="wrap">
  ${secHead('Seconde vie', vm.key === 'gravel' ? 'Un vélo <em>réparable et durable.</em>' : 'Le faire durer, <em>puis lui offrir une suite.</em>', 'slT')}
  <div class="trio">${cards.map(([h, b], i) => `<article class="panel reveal" style="--i:${i}"><h3>${h}</h3>${b}</article>`).join('')}</div>
</div></section>`;
  };

  /* --- Caractéristiques --- */
  R.specs = vm => {
    let rows;
    if (vm.official) {
      rows = Object.entries(vm.specs).map(([k, v]) => [capFirst(k), v]);
      if (vm.weight) rows.push(['Poids communiqué', vm.weight.replace('.', ',').replace('kg', 'kg')]);
      const comp = (vm.colors[0] || {}).composition; if (comp) rows.push(['Composition', comp.replace(/^.*?:\s*/, '').replace(/\.0%/g, ' %')]);
    } else {
      const p = vm.cat;
      rows = [['Désignation', vm.name], ['Marque', vm.brand], ['Famille', vm.catFr], ['Univers', uOf(vm).label], ['Niveau de technicité', { simple: 'Simple', intermediate: 'Intermédiaire', complex: 'Technique' }[p.complexity]], ['Prix catalogue', money(p.price, '$')], ['Désignation d\'origine', p.name]];
    }
    return `
<section class="block specs" id="specs" aria-labelledby="spcT"><div class="wrap">
  ${secHead('Caractéristiques', 'La fiche <em>complète.</em>', 'spcT')}
  <div class="spec-grid">
    <dl class="spec-table reveal">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    ${vm.geometryImgs ? `<div class="geo reveal">${vm.geometryImgs.map((g, i) => `<button class="geo-btn" data-lb="${g.replace('-800', '-1200')}" data-cap="Géométrie officielle du GRVL AF (${i ? 'cotes' : 'tailles'})">${img(g, 'Tableau de géométrie officiel ' + (i + 1))}<span>${ICON.zoom} Agrandir</span></button>`).join('')}</div>` : ''}
  </div>
  ${vm.notice ? `<p class="reveal"><a class="link-arrow" href="${vm.notice}" target="_blank" rel="noopener">Notice d'utilisation (PDF, nouvel onglet) ${ICON.arrow}</a></p>` : ''}
</div></section>`;
  };

  /* --- Navigation entre produits --- */
  function neighbours(key) {
    const order = LIST.slice().sort((a, b) => T.ORDER.indexOf(a.universe) - T.ORDER.indexOf(b.universe) || (b.official ? 1 : 0) - (a.official ? 1 : 0) || a.name.localeCompare(b.name, 'fr'));
    const i = order.findIndex(p => p.key === key);
    return [order[(i - 1 + order.length) % order.length], order[(i + 1) % order.length]];
  }
  function pager(key) {
    const [a, b] = neighbours(key);
    const one = (p, dir) => `<a class="pager-${dir}" href="#${p.key}" style="${cardVars(p)}"><span class="pager-k">${dir === 'prev' ? ICON.back + ' Produit précédent' : 'Produit suivant ' + ICON.arrow}</span><span class="pager-b"><span class="pager-img">${img(p.thumb, '')}</span><span><small>${esc((U[p.universe] || U.sport).label)}</small><b>${esc(p.short)}</b></span></span></a>`;
    return `<nav class="pager" aria-label="Autres produits"><div class="wrap pager-in">${one(a, 'prev')}${one(b, 'next')}</div></nav>`;
  }

  /* ======================================================================
     FICHE PRODUIT — rendu et hydratation
     ====================================================================== */
  function renderProduct(key) {
    const vm = E.viewModel(key);
    S.vm = vm; S.color = 0; S.size = null; S.pack = 1; S.slot = null;
    if (vm.fit) S.size = sizeFor(S.height);   // vélo : taille conseillée pour la stature par défaut
    html.dataset.arch = vm.arch;
    document.title = vm.name + ' — Decathlon × Caméléon';
    // fiche adaptée par l'IA, juste après la présentation du produit
    const mods = window.Lecture ? [vm.modules[0], 'lecture', ...vm.modules.slice(1)] : vm.modules;
    view.innerHTML = `<article class="product" data-arch="${vm.arch}">${mods.map((m, i) => (m === 'lecture' ? Lecture.html(vm) : R[m] ? R[m](vm) : '')
      .replace(/^\s*<section/, `<section data-mod="${m}" data-i="${i}"`)).join('')}</article>${pager(key)}`;
    arrange();
    if (window.Lecture) Lecture.mount(vm);
    if (vm.key === 'gravel') { updateFit(); updateTerrain(); }
    sgUpdate();
    countdown();
    observeCta();
  }

  /* ---------------- ordre des sections selon le niveau ----------------
     Débutant : comprendre et bien choisir d'abord (taille, usage, accessoires), la fiche complète en dernier.
     Expert : caractéristiques et composants d'abord. Les sections sont déplacées, pas recréées :
     taille, coloris et lot choisis sont conservés. */
  const LEVEL_ORDER = {
    debutant: ['hero', 'lecture', 'essentials', 'fit', 'sizeguide', 'pack', 'people', 'sports', 'terrain', 'field', 'access', 'capacity', 'anatomy', 'durability', 'workshop', 'components', 'warranty', 'secondlife', 'specs'],
    intermediaire: ['hero', 'lecture', 'essentials', 'fit', 'sizeguide', 'specs', 'terrain', 'capacity', 'pack', 'people', 'sports', 'field', 'components', 'anatomy', 'durability', 'access', 'workshop', 'warranty', 'secondlife'],
    expert: ['hero', 'essentials', 'lecture', 'specs', 'components', 'anatomy', 'capacity', 'terrain', 'durability', 'workshop', 'fit', 'sizeguide', 'field', 'pack', 'sports', 'access', 'warranty', 'people', 'secondlife']
  };
  function arrange() {
    const art = view.querySelector('article.product');
    if (!art) return;
    const order = LEVEL_ORDER[LEVEL_ORDER[html.dataset.level] ? html.dataset.level : 'debutant'];
    const rank = n => { const i = order.indexOf(n.dataset.mod); return (i < 0 ? 50 : i) * 100 + +(n.dataset.i || 0); };
    [...art.children].sort((a, b) => rank(a) - rank(b)).forEach(n => art.append(n));
  }
  addEventListener('cameleon:arrange', arrange);
  // le niveau change (choix ou estimation) : le catalogue trié par niveau suit
  addEventListener('cameleon:arrange', () => { if (S.route && S.route.view === 'catalogue') renderGrid(); });
  addEventListener('cameleon:profil', e => {
    if (e.detail.auto && !S.sortTouched && S.sort !== 'niveau') { S.sort = 'niveau'; const sel = $('#sort'); if (sel) sel.value = 'niveau'; }
    if (S.route && S.route.view === 'catalogue') renderGrid();
  });

  /* ---------------- interactions (délégation) ---------------- */
  document.addEventListener('click', e => {
    const b = e.target.closest('button, a');
    if (!b) return;
    if (b.classList.contains('skip')) { e.preventDefault(); view.focus(); return; }
    // lien vers la page courante : on remonte simplement
    if (b.tagName === 'A' && b.getAttribute('href') === location.hash && b.getAttribute('href') !== '#univers') { e.preventDefault(); scrollTo({ top: 0, behavior: FX.still() ? 'auto' : 'smooth' }); return; }
    if (b.tagName === 'A' && b.getAttribute('href') === '#univers' && location.hash === '#univers') { e.preventDefault(); scrollToId('univers'); return; }
    if (b.dataset.scroll) { scrollToId(b.dataset.scroll); return; }
    if (b.dataset.u) { const u = b.dataset.u; history.replaceState(null, '', '#catalogue' + (u === 'tous' ? '' : '/' + u)); S.route.u = u; S.u = u; T.apply(themeSource(S.route)); syncCatalogueControls(); renderGrid(); return; }
    if (b.hasAttribute('data-reset')) { S.q = ''; S.fam = 'toutes'; S.u = 'tous'; history.replaceState(null, '', '#catalogue'); S.route.u = 'tous'; T.apply(themeSource(S.route)); renderCatalogue(); FX.reveal(view); view.classList.add('entered'); return; }
    if (b.id === 'cartBtn') { renderCart(); openSheet('#cartPanel'); return; }
    if (b.id === 'a11yBtn') { openSheet('#a11yPanel'); return; }
    if (b.id === 'searchBtn') { goSearch(); return; }
    if (b.dataset.term) { toast(b.textContent + ' : ' + E.TERMS[b.dataset.term]); return; }
    if (!S.vm) return;
    // --- fiche produit ---
    if (b.dataset.color !== undefined) { S.color = +b.dataset.color; S.size = null; swapColor(); return; }
    if (b.dataset.size) { selectSize(b.dataset.size); return; }
    if (b.dataset.img) { $$('.thumb').forEach(t => t.setAttribute('aria-pressed', t === b)); swapImg(b.dataset.img); return; }
    if (b.dataset.pack) { S.pack = +b.dataset.pack; setRadio('.lot', l => +l.dataset.pack === S.pack); updatePrice(); renderBuybar(); return; }
    if (b.dataset.zone) { $$('.zone-card').forEach(c => (c.hidden = c.dataset.zcard !== b.dataset.zone)); $$('.zone-btn').forEach(z => z.setAttribute('aria-pressed', z === b)); $('.sock-svg').dataset.z = b.dataset.zone; return; }
    if (b.dataset.terrain) { S.terrain = b.dataset.terrain; setRadio('[data-terrain]', x => x === b); updateTerrain(); return; }
    if (b.dataset.slot) { S.slot = b.dataset.slot; setRadio('.slot', x => x === b); $('#slotOut').innerHTML = 'Créneau choisi : <b>' + esc(S.slot) + '</b>'; $('#bookSlot').disabled = false; return; }
    if (b.id === 'bookSlot') { if (!S.slot) return; const out = $('#slotOut'); out.innerHTML = `${ICON.check} Demande envoyée pour le <b>${esc(S.slot)}</b>. Le magasin vous confirme le rendez-vous.`; out.classList.add('ok'); b.disabled = true; toast('Demande de rendez-vous envoyée'); return; }
    if (b.dataset.lb) { openLightbox(b.dataset.lb, b.dataset.cap); return; }
    if (b.id === 'addCart' || b.id === 'addCart2') { addToCart(b); return; }
    if (b.id === 'applyFit') { const s = sizeFor(S.height); selectSize(s); scrollToId('pTitle'); toast('Taille ' + s + ' sélectionnée'); return; }
    if (b.id === 'applySg') { const s = sgUpdate(); if (s) { selectSize(s); toast('Taille ' + s + ' sélectionnée'); } return; }
  });
  function setRadio(sel, isOn) { $$(sel).forEach(x => { const on = !!isOn(x); x.setAttribute('aria-checked', on); x.tabIndex = on ? 0 : -1; }); }
  function goSearch() {
    if (S.route && S.route.view === 'catalogue') { const q = $('#q'); q && q.focus(); return; }
    location.hash = 'catalogue';
    const wait = () => { const q = $('#q'); if (q && !$('#curtain').classList.contains('on')) q.focus(); else setTimeout(wait, 80); };
    setTimeout(wait, 120);
  }

  document.addEventListener('input', e => {
    const t = e.target;
    if (t.type === 'range') t.style.setProperty('--p', (t.value - t.min) / (t.max - t.min) * 100 + '%');
    if (!S.vm) return;
    if (t.id === 'sessions') {
      S.sessions = +t.value; $('#sessOut').textContent = S.sessions;
      const lots = Math.ceil((S.sessions + 1) / 3);
      $('#packReco').innerHTML = `Conseil : <b>${lots} lot${lots > 1 ? 's' : ''}</b>, soit ${lots * 3} paires.`;
      $$('.lot').forEach(l => { l.querySelector('em')?.remove(); if (+l.dataset.pack === lots) l.insertAdjacentHTML('beforeend', '<em>Conseillé</em>'); });
    }
    if (t.id === 'hIn') { S.height = +t.value; updateFit(); }
    if (t.id === 'wIn') { S.weight = +t.value; updateTerrain(); }
    if (t.id === 'sgIn') sgUpdate();
    if (t.id === 'shoeIn') { const v = +t.value; const s = v >= 43 && v <= 50 ? '43/46' : v >= 39 ? '39/42' : v >= 30 ? '35/38' : null; if (s && v <= 50) { selectSize(s); announce('Pointure ' + s + ' sélectionnée'); } }
  });

  function selectSize(s) {
    S.size = s;
    setRadio('.p-hero .size', x => x.dataset.size === s);
    const n = $('#sizeNote'); if (n) n.textContent = 'Taille ' + s + ' sélectionnée.';
    $('.p-hero .field-head')?.closest('.field')?.classList.remove('need');
    updatePrice(); renderBuybar();
    if (S.vm.key === 'gravel' && S.vm.fit[s]) { const r = S.vm.fit[s]; S.height = Math.round((r[0] + r[1]) / 2); const h = $('#hIn'); if (h) { h.value = S.height; h.style.setProperty('--p', (S.height - 150) / 50 * 100 + '%'); updateFit(); } }
  }
  function swapColor() {
    const c = color();
    setRadio('.swatch', (x, i) => +x.dataset.color === S.color);
    $('#colName').textContent = c.label;
    const img0 = $('#heroImg'); if (img0) img0.alt = S.vm.name + ', coloris ' + c.label.toLowerCase();
    swapImg(c.images[0]);
    const th = $('.thumbs');
    if (th) th.innerHTML = c.images.length > 1 ? c.images.map((s, i) => `<button class="thumb" data-img="${s}" aria-pressed="${!i}" aria-label="Photo ${i + 1} sur ${c.images.length}">${img(s, '')}</button>`).join('') : '';
    // pointures du nouveau coloris (prix et disponibilités propres)
    const sku = currentSku();
    $$('.p-hero .size').forEach(x => { const s = c.sizes.find(k => k.size === x.dataset.size); const out = s && !s.stores && !s.online; x.toggleAttribute('data-out', !!out); });
    setRadio('.p-hero .size', x => sku && x.dataset.size === sku.size);
    updatePrice(); renderBuybar();
    announce('Coloris ' + c.label + (c.available ? '' : ', épuisé'));
  }
  function swapImg(src) {
    const im = $('#heroImg'); if (!im) return;
    const z = im.closest('[data-lb]'); if (z) z.dataset.lb = S.vm.key === 'gravel' ? src.replace('-800', '-1200') : src;
    im.removeAttribute('srcset');
    if (FX.still()) { im.src = src; return; }
    im.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.97)' }], { duration: 180, easing: 'ease-in', fill: 'forwards' }).onfinish = () => {
      const done = () => im.animate([{ opacity: 0, transform: 'scale(1.03)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' });
      im.onload = done; im.src = src; if (im.complete) done();
    };
  }
  function updatePrice() {
    const el = $('#price'); if (!el) return;
    const to = unitPrice() * lineMult(), from = parseFloat(el.dataset.v);
    el.dataset.v = to;
    FX.tweenNumber(el, from, to, v => money(v, S.vm.currency));
    const n = $('#priceNote'); if (n && S.vm.key === 'socks') n.textContent = `${S.pack * 3} paires, soit ${money(unitPrice() / 3, '€')} la paire`;
  }

  /* ---------------- panier ---------------- */
  function addToCart(btn) {
    const vm = S.vm, c = color(), sku = currentSku();
    const needsSize = (c.sizes || []).length > 0;
    if (needsSize && !sku) {
      const f = $('.p-hero .sizes')?.closest('.field');
      if (f) { f.classList.remove('need'); void f.offsetWidth; f.classList.add('need'); }
      $('#sizeNote') && ($('#sizeNote').textContent = 'Choisissez d\'abord une taille.');
      if (btn.id === 'addCart2') scrollToId('pTitle');
      $('.p-hero .size')?.focus({ preventScroll: btn.id === 'addCart2' });
      toast('Choisissez une taille');
      return;
    }
    if (vm.official && sku && !sku.stores && !sku.online) { toast('Cette taille est indisponible'); return; }
    const variant = [c.label, sku && (vm.key === 'socks' ? 'pointure ' + sku.size : 'taille ' + sku.size), vm.key === 'socks' ? S.pack * 3 + ' paires' : ''].filter(Boolean).join(' · ');
    const id = [vm.key, c.id, sku && sku.size, vm.key === 'socks' ? S.pack : ''].join('|');
    const line = S.cart.find(l => l.id === id);
    if (line) line.qty += 1;
    else S.cart.push({ id, key: vm.key, name: vm.name, img: c.images[0], variant, price: unitPrice() * lineMult(), currency: vm.currency, qty: 1 });
    saveCart();
    FX.flyToCart(btn.id === 'addCart2' ? $('#buybar img') : $('#heroImg'), $('#cartBtn'));
    btn.classList.add('done'); setTimeout(() => btn.classList.remove('done'), 1400);
    toast('Ajouté au panier : ' + vm.short + (variant ? ' · ' + variant : ''));
  }
  function saveCart() { store.set('cameleon-cart', S.cart); updateCartCount(); if (!$('#cartPanel').hidden) renderCart(); }
  function updateCartCount() { const n = S.cart.reduce((a, l) => a + l.qty, 0); $('#cartCount').textContent = n; $('#cartBtn').classList.toggle('has', n > 0); }
  function totals() { const t = {}; S.cart.forEach(l => (t[l.currency] = (t[l.currency] || 0) + l.price * l.qty)); return t; }
  function renderCart() {
    const body = $('#cartBody');
    if (S.checkout === 'done') {
      body.innerHTML = `<div class="cart-done"><span class="ok-mark">${ICON.check}</span><h3>Commande enregistrée</h3><p>Numéro <b>${esc(S.orderNo)}</b>. ${S.orderMode === 'magasin' ? 'Vous serez prévenu dès qu\'elle est prête en magasin.' : 'Vous recevrez un message à l\'expédition.'}</p><p class="muted small">Prototype : aucun paiement n'est demandé.</p><button class="btn btn-primary" data-close>Continuer mes achats</button></div>`;
      return;
    }
    if (!S.cart.length) { body.innerHTML = `<div class="cart-empty"><p>Votre panier est vide.</p><a class="btn btn-primary" href="#catalogue" data-close>Explorer le catalogue</a></div>`; return; }
    const t = totals();
    body.innerHTML = `
      <ul class="cart-lines">${S.cart.map((l, i) => `<li>
        <a class="cl-img" href="#${l.key}" data-close tabindex="-1" aria-hidden="true">${img(l.img, '')}</a>
        <div class="cl-txt"><a href="#${l.key}" data-close><b>${esc(l.name)}</b></a>${l.variant ? `<small>${esc(l.variant)}</small>` : ''}
          <div class="qty" role="group" aria-label="Quantité de ${esc(l.name)}"><button data-q="-1" data-i="${i}" aria-label="Retirer un exemplaire">${ICON.minus}</button><output>${l.qty}</output><button data-q="1" data-i="${i}" aria-label="Ajouter un exemplaire">${ICON.plus}</button></div></div>
        <div class="cl-end"><b>${money(l.price * l.qty, l.currency)}</b><button class="link-btn" data-rm="${i}" aria-label="Supprimer ${esc(l.name)}">${ICON.trash}<span>Supprimer</span></button></div>
      </li>`).join('')}</ul>
      <div class="cart-foot">
        ${Object.entries(t).map(([cur, v]) => `<p class="cart-total"><span>Total ${cur === '€' ? 'en euros' : 'en dollars US'}</span><b>${money(v, cur)}</b></p>`).join('')}
        ${S.checkout === 'mode' ? `
          <fieldset class="modes"><legend>Mode de réception</legend>
            <label><input type="radio" name="mode" value="magasin" checked><span><b>Retrait en magasin</b><small>Gratuit</small></span></label>
            <label><input type="radio" name="mode" value="domicile"><span><b>Livraison à domicile</b><small>Frais calculés à l'étape suivante</small></span></label>
          </fieldset>
          <button class="btn btn-primary btn-lg btn-block" id="confirmOrder">Confirmer la commande</button>
          <button class="link-btn" id="backCart">${ICON.back} Revenir au panier</button>`
        : `<button class="btn btn-primary btn-lg btn-block" id="checkout">Passer commande ${ICON.arrow}</button>`}
      </div>`;
  }
  $('#cartPanel').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.q) { const l = S.cart[+b.dataset.i]; l.qty += +b.dataset.q; if (l.qty < 1) S.cart.splice(+b.dataset.i, 1); saveCart(); renderCart(); $(`#cartPanel [data-i="${b.dataset.i}"][data-q="${b.dataset.q}"]`)?.focus(); return; }
    if (b.dataset.rm) { const n = S.cart[+b.dataset.rm].name; S.cart.splice(+b.dataset.rm, 1); saveCart(); renderCart(); announce(n + ' retiré du panier'); $('#cartPanel .close').focus(); return; }
    if (b.id === 'checkout') { S.checkout = 'mode'; renderCart(); $('#cartPanel input[name=mode]').focus(); return; }
    if (b.id === 'backCart') { S.checkout = 'cart'; renderCart(); return; }
    if (b.id === 'confirmOrder') {
      S.orderMode = ($('#cartPanel input[name=mode]:checked') || {}).value || 'magasin';
      S.orderNo = 'CAM-' + Date.now().toString(36).toUpperCase().slice(-6);
      S.cart = []; S.checkout = 'done'; saveCart(); renderCart(); $('#cartPanel .cart-done button').focus(); announce('Commande enregistrée');
    }
  });

  /* ---------------- barre d'achat collante ---------------- */
  function renderBuybar() {
    const bb = $('#buybar');
    if (!S.vm) { bb.innerHTML = ''; bb.classList.remove('show'); return; }
    const sku = currentSku(), c = color();
    bb.innerHTML = `<div class="bb-in"><img src="${c.images[0]}" alt="" width="56" height="56"><div class="bb-t"><b>${esc(S.vm.short)}</b><span>${sku ? esc(sku.size) + ' · ' : ''}${S.vm.key === 'socks' ? S.pack * 3 + ' paires · ' : ''}${money(unitPrice() * lineMult(), S.vm.currency)}</span></div><button class="btn btn-primary" id="addCart2">${ICON.bag}<span>Ajouter</span></button></div>`;
  }
  let ctaIO;
  function observeCta() {
    ctaIO && ctaIO.disconnect();
    const cta = $('#addCart'); if (!cta) return;
    ctaIO = new IntersectionObserver(([en]) => $('#buybar').classList.toggle('show', !en.isIntersecting && en.boundingClientRect.top < 0));
    ctaIO.observe(cta);
  }

  /* ---------------- vélo : taille ---------------- */
  function sizeFor(h) { for (const [k, [a, b]] of Object.entries(S.vm.fit)) if (h >= a && h < b) return k; return h < 154 ? 'XS' : 'XL'; }
  function updateFit() {
    if (!$('#fitSvg')) return;
    const vm = S.vm, h = S.height, s = sizeFor(h), P = vm.per;
    $('#hOut').textContent = h; $('#hIn').style.setProperty('--p', (h - 150) / 50 * 100 + '%');
    const fs = $('#fitSize'); if (fs.textContent !== s) { fs.textContent = s; if (!FX.still()) fs.animate([{ transform: 'scale(.7)', opacity: .3 }, { transform: 'none', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.3,1.5,.5,1)' }); }
    const [a, b] = vm.fit[s];
    const edge = (b - h <= 1 && s !== 'XL') ? 'Entre deux tailles : la plus petite offre plus de maniabilité sur les chemins.' : (h - a <= 1 && s !== 'XS') ? 'Limite basse de la taille : position plus redressée.' : `Plage conseillée : ${a} à ${b} cm.`;
    const sku = vm.colors[0].sizes.find(x => x.size === s) || {};
    $('#fitNote').textContent = edge + ' ' + (sku.stores ? sku.stores + ' disponibilités en magasin en taille ' + s + '.' : 'Disponible en ligne.');
    $$('.fit-scale span').forEach(x => x.classList.toggle('on', x.dataset.fsz === s));
    $('#fitDims').innerHTML = [['Cintre', P.bar[s] + ' mm'], ['Potence', P.stem[s] + ' mm'], ['Manivelles', String(P.crank[s]).replace('.', ',') + ' mm'], ['Tige de selle', P.post[s] + ' mm'], ['Poids du vélo', String(P.kg[s]).replace('.', ',') + ' kg']].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    const k = { XS: .9, S: .95, M: 1, L: 1.05, XL: 1.1 }[s];
    const wr = 52, gy = 262, ry = gy - wr;
    const rear = [95, ry], wb = 190 * (0.97 + (k - 1) * .5), front = [rear[0] + wb, ry];
    const bb = [rear[0] + 78 * k, ry + 14];
    const seatTop = [bb[0] - 30 * k, bb[1] - 120 * k];
    const headTop = [front[0] - 40 * k, ry - 92 * k], headBot = [front[0] - 30 * k, ry - 60 * k];
    const saddle = [seatTop[0] - 6, seatTop[1] - 14 * k - (P.post[s] - 300) / 6];
    const bar = [headTop[0] + 14, headTop[1] - 12];
    const L = (p, q, c = '') => `<line class="${c}" x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}"/>`;
    $('#bikeG').innerHTML = `<circle cx="${rear[0]}" cy="${rear[1]}" r="${wr}"/><circle cx="${front[0]}" cy="${front[1]}" r="${wr}"/>
      <circle class="tyre" cx="${rear[0]}" cy="${rear[1]}" r="${wr - 5}"/><circle class="tyre" cx="${front[0]}" cy="${front[1]}" r="${wr - 5}"/>
      ${L(rear, bb)}${L(bb, seatTop)}${L(seatTop, rear)}${L(seatTop, headTop, 'acc')}${L(bb, headBot, 'acc')}${L(headTop, headBot, 'acc')}${L(headBot, front)}
      ${L(seatTop, saddle)}<path d="M${saddle[0] - 16} ${saddle[1]}h30" class="thick"/>
      <path d="M${headTop[0]} ${headTop[1]}L${bar[0]} ${bar[1]}q14 0 14 14q0 12-10 12" class="thick"/>
      <circle cx="${bb[0]}" cy="${bb[1]}" r="9"/>`;
    const sc = h / 178;
    const hip = [saddle[0] + 2, saddle[1] - 6], sh = [hip[0] + 58 * sc, hip[1] - 46 * sc], head = [sh[0] + 10 * sc, sh[1] - 22 * sc];
    const knee = [bb[0] + 22 * sc, bb[1] - 58 * sc], foot = [bb[0] + 12, bb[1] + 16];
    $('#riderG').innerHTML = `<path d="M${hip[0]} ${hip[1]}L${knee[0]} ${knee[1]}L${foot[0]} ${foot[1]}"/><path d="M${hip[0]} ${hip[1]}L${sh[0]} ${sh[1]}L${bar[0] + 10} ${bar[1] + 6}"/><circle cx="${head[0]}" cy="${head[1]}" r="${11 * sc}"/>`;
    $('#dimG').innerHTML = `<line x1="${rear[0]}" y1="${gy + 18}" x2="${front[0]}" y2="${gy + 18}"/><text x="${(rear[0] + front[0]) / 2}" y="${gy + 34}">empattement · taille ${s}</text>
      <line x1="${bar[0] + 30}" y1="${bar[1]}" x2="${bar[0] + 30}" y2="${gy}"/><text x="${bar[0] + 36}" y="${(bar[1] + gy) / 2}">cintre ${P.bar[s]} mm</text>`;
  }

  /* ---------------- vélo : pression ---------------- */
  function updateTerrain() {
    if (!$('#gFill')) return;
    $('#wOut').textContent = S.weight;
    let p = 2.5 + (S.weight - 50) / 60 + { route: .3, gravier: 0, boue: -.35 }[S.terrain];
    p = Math.min(3.5, Math.max(2.5, p));
    const t = p - 2.5;
    $('#gBar').textContent = p.toFixed(1).replace('.', ',');
    $('#gPsi').textContent = Math.round(p * 14.5) + ' psi';
    $('#gFill').style.strokeDasharray = `${251.3 * t} 251.3`;
    $('#gNeedle').style.transform = `rotate(${-90 + t * 180}deg)`;
    $('#terTip').textContent = {
      route: 'Route : visez le haut de la plage pour un meilleur rendement.',
      gravier: 'Gravier : milieu de plage, bon compromis entre adhérence et protection de la jante.',
      boue: 'Boue et sous-bois : baissez la pression pour plus d\'accroche. Sous 2,5 bar, passez en tubeless.'
    }[S.terrain];
    $('.terrain')?.setAttribute('data-t', S.terrain);
  }

  /* ---------------- guide des tailles ---------------- */
  function sgUpdate() {
    const i = $('#sgIn'); if (!i) return null;
    const v = +i.value; $('#sgOut').textContent = String(v).replace('.', ',');
    let s;
    if (i.dataset.sg === 'shoe') { s = String(Math.round(v * 1.5 + 1.5)); const sizes = (color().sizes || []).map(x => x.size); if (sizes.length && !sizes.includes(s)) s = +s < +sizes[0] ? sizes[0] : sizes[sizes.length - 1]; $('#sgReco').innerHTML = `Pointure conseillée : <b>${s}</b>. Gardez un doigt d'espace devant les orteils.`; }
    else if (i.dataset.sg === 'kids') { const a = v < 120 ? 6 : v < 132 ? 8 : v < 144 ? 10 : v < 155 ? 12 : 14; s = a + ' ans'; $('#sgReco').innerHTML = `Taille conseillée : <b>${s}</b>.`; }
    else { s = v < 160 ? 'XS' : v < 168 ? 'S' : v < 176 ? 'M' : v < 184 ? 'L' : v < 192 ? 'XL' : 'XXL'; $('#sgReco').innerHTML = `Taille conseillée : <b>${s}</b>, selon votre morphologie.`; }
    return s;
  }

  /* ---------------- compte à rebours de l'offre ---------------- */
  let cdTimer;
  function countdown() {
    clearInterval(cdTimer);
    const el = $('.countdown'); if (!el) return;
    const end = new Date(el.dataset.end).getTime();
    const tick = () => {
      let s = Math.max(0, Math.floor((end - Date.now()) / 1000));
      if (!s) { el.textContent = 'Offre terminée'; clearInterval(cdTimer); return; }
      const d = Math.floor(s / 86400); s %= 86400; const h = Math.floor(s / 3600); s %= 3600; const m = Math.floor(s / 60);
      $('[data-cd]', el).textContent = `${d ? d + ' j ' : ''}${h} h ${String(m).padStart(2, '0')} min`;
    };
    tick(); cdTimer = setInterval(tick, 30000);
  }

  /* ======================================================================
     DIALOGUES
     ====================================================================== */
  let lastFocus;
  function openSheet(sel) {
    const s = $(sel); if (!s.hidden) return;
    lastFocus = document.activeElement;
    s.hidden = false;
    requestAnimationFrame(() => s.classList.add('open'));
    document.body.classList.add('locked');
    setTimeout(() => (s.querySelector('.close') || s.querySelector('button, input')).focus(), 40);
  }
  function closeSheets(silent) {
    const open = $$('.sheet:not([hidden])'); if (!open.length) return;
    open.forEach(s => { s.classList.remove('open'); setTimeout(() => { s.hidden = true; if (s.id === 'cartPanel' && S.checkout === 'done') S.checkout = 'cart'; }, FX.still() || silent ? 0 : 320); });
    document.body.classList.remove('locked');
    if (!silent && lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
  $$('.sheet').forEach(s => s.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeSheets(!!e.target.closest('a[data-close]')); }));
  window.Sheets = { open: openSheet, close: closeSheets };
  function openLightbox(src, cap) { $('#lbImg').src = src; $('#lbImg').alt = cap; $('#lbCap').textContent = cap; openSheet('#lightbox'); }

  document.addEventListener('keydown', e => {
    const open = $('.sheet:not([hidden])');
    if (e.key === 'Escape' && open) { closeSheets(); return; }
    if (open && e.key === 'Tab') { // focus piégé dans le dialogue
      const f = $$('button:not([disabled]), input, select, a[href], [tabindex="0"]', open).filter(x => x.offsetParent);
      if (!f.length) return; const a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
      return;
    }
    // groupes radio et onglets : flèches
    const g = e.target.closest && e.target.closest('[role=radiogroup], [role=tablist]');
    const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (g && k) {
      const items = $$(g.getAttribute('role') === 'tablist' ? '[role=tab]' : '[role=radio]', g);
      const i = items.indexOf(e.target); if (i < 0) return;
      e.preventDefault();
      const n = items[(i + k + items.length) % items.length]; n.focus(); n.click();
    }
  });
  // onglets des composants
  document.addEventListener('click', e => {
    const t = e.target.closest('[role=tab]'); if (!t) return;
    const list = t.closest('[role=tablist]'), tabs = $$('[role=tab]', list);
    tabs.forEach(x => { const on = x === t; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; const p = document.getElementById(x.getAttribute('aria-controls')); if (p) p.hidden = !on; });
    const p = document.getElementById(t.getAttribute('aria-controls'));
    if (p && !FX.still()) p.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 360, easing: 'cubic-bezier(.2,.8,.2,1)' });
  });

  /* ======================================================================
     ACCESSIBILITÉ
     ====================================================================== */
  function applyA11y() {
    const a = S.a11y;
    ['calm', 'legible', 'contrast', 'still', 'ruler'].forEach(k => { html.classList.toggle('a-' + k, !!a[k]); const i = $(`[data-a11y="${k}"]`); if (i) i.checked = !!a[k]; });
    html.style.fontSize = a.fs === 100 ? '' : a.fs + '%';
    $('#fsOut').textContent = a.fs + ' %';
  }
  $$('[data-a11y]').forEach(i => i.addEventListener('change', () => {
    S.a11y[i.dataset.a11y] = i.checked; store.set('cameleon-a11y', S.a11y); applyA11y();
    if (i.dataset.a11y === 'still' || i.dataset.a11y === 'calm') { FX.reveal(view); }
  }));
  $$('[data-fs]').forEach(b => b.addEventListener('click', () => { S.a11y.fs = Math.min(150, Math.max(90, S.a11y.fs + 10 * +b.dataset.fs)); store.set('cameleon-a11y', S.a11y); applyA11y(); }));
  let rulerRaf = 0;
  document.addEventListener('pointermove', e => {
    if (!S.a11y.ruler || rulerRaf) return;
    rulerRaf = requestAnimationFrame(() => { rulerRaf = 0; $('#ruler').style.transform = `translateY(${e.clientY - 22}px)`; });
  }, { passive: true });

  /* ---------------- lecture à voix haute ---------------- */
  let speaking = false;
  function setVoice(on) { speaking = on; const b = $('#listenBtn'); b.setAttribute('aria-pressed', on); b.textContent = on ? 'Arrêter la lecture' : 'Écouter la fiche'; }
  function stopVoice() { if ('speechSynthesis' in window && speaking) speechSynthesis.cancel(); setVoice(false); syncVoice(); }
  function syncVoice() {
    const ok = 'speechSynthesis' in window, onProduct = S.route && S.route.view === 'product';
    $('#listenBtn').disabled = !ok || !onProduct;
    $('#voiceHint').textContent = !ok ? 'La synthèse vocale n\'est pas disponible sur ce navigateur.' : onProduct ? 'Lit le résumé de la fiche affichée.' : 'Disponible sur les fiches produit.';
  }
  $('#listenBtn').addEventListener('click', () => {
    if (speaking) { stopVoice(); return; }
    if (!S.vm) return;
    const txt = S.vm.speak + ' ' + S.vm.essentials.map(([k, v]) => k + ' : ' + v).join('. ') + '.';
    const u = new SpeechSynthesisUtterance(txt); u.lang = 'fr-FR'; u.rate = +$('#rate').value;
    const v = speechSynthesis.getVoices().find(x => /^fr/i.test(x.lang)); if (v) u.voice = v;
    u.onend = u.onerror = () => setVoice(false);
    speechSynthesis.cancel(); speechSynthesis.speak(u); setVoice(true);
  });

  /* ======================================================================
     EN-TÊTE ET DÉMARRAGE
     ====================================================================== */
  let scT = 0;
  addEventListener('scroll', () => { if (scT) return; scT = requestAnimationFrame(() => { scT = 0; $('#topbar').classList.toggle('scrolled', scrollY > 12); }); }, { passive: true });
  // la route courante n'existe plus (ancien lien) : retour à l'accueil sans erreur
  addEventListener('hashchange', syncVoice);

  applyA11y();
  updateCartCount();
  route().then(syncVoice);
  if (S.route && S.route.missing) toast('Cette page n\'existe pas : retour à l\'accueil');
})();
