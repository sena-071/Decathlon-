/* ==========================================================================
   CAMÉLÉON — conseiller (IA)
   Panneau en bas à droite. La personne choisit son niveau (débutant,
   intermédiaire, expert) ; chaque question part avec les données réelles de
   la page affichée et du catalogue, vers le serveur local (server.py) qui
   détient la clé et relaie vers Groq. Aucune clé dans le navigateur.
   Le panneau prend les couleurs du produit affiché, comme le reste du site.
   ========================================================================== */
(function () {
  const E = window.Engine, T = window.Theme, FX = window.FX;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = FX.esc;
  const html = document.documentElement;
  // mêmes niveaux que la fiche : le choix fait ici transforme toute la page
  const LEVELS = [['debutant', 'Débutant'], ['intermediaire', 'Intermédiaire'], ['expert', 'Expert']];
  const store = {
    get(k, d, s = localStorage) { try { const v = JSON.parse(s.getItem(k)); return v ?? d; } catch { return d; } },
    set(k, v, s = localStorage) { try { s.setItem(k, JSON.stringify(v)); } catch {} }
  };
  let level = store.get('cameleon-level', null);
  if (!LEVELS.some(l => l[0] === level)) { const a = store.get('cameleon-ai-level', ''); level = LEVELS.some(l => l[0] === a) ? a : 'debutant'; }
  let convo = store.get('cameleon-ai', [], sessionStorage).filter(m => m && (m.role === 'user' || m.role === 'assistant')).slice(-20);
  let ctrl = null;

  /* ---------------- interface ---------------- */
  const ICON_X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  const ICON_SEND = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6"/></svg>';
  const ICON_STOP = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="1.5"/></svg>';
  const ICON_NEW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v4h4"/></svg>';

  const fab = document.createElement('button');
  fab.className = 'ai-fab'; fab.id = 'aiFab';
  fab.setAttribute('aria-controls', 'aiPanel'); fab.setAttribute('aria-expanded', 'false');
  fab.innerHTML = `<span class="sr">Conseiller : poser une question sur le site ou un produit</span>
    <svg class="ai-bot-svg" viewBox="0 0 120 134" aria-hidden="true">
      <defs>
        <linearGradient id="botShell" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="g-hi"/><stop offset="1" class="g-lo"/></linearGradient>
        <linearGradient id="botVisor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b2250"/><stop offset="1" stop-color="#060917"/></linearGradient>
        <radialGradient id="botGlow"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
      </defs>
      <ellipse class="bot-shadow" cx="60" cy="129" rx="27" ry="4.5"/>
      <g class="bot-float">
        <g class="bot-arm bot-arm-l"><rect x="20" y="86" width="12" height="27" rx="6"/><circle cx="26" cy="114" r="6.5"/></g>
        <g class="bot-arm bot-arm-r"><rect x="88" y="86" width="12" height="27" rx="6"/><circle cx="94" cy="114" r="6.5"/></g>
        <rect class="bot-neck" x="51" y="74" width="18" height="10" rx="4"/>
        <rect class="bot-shell" x="32" y="80" width="56" height="40" rx="17"/>
        <rect class="bot-belly" x="44" y="90" width="32" height="20" rx="9"/>
        <path class="bot-heart" d="M60 105.5c-4.6-3-7.2-5.4-7.2-8.1a3.6 3.6 0 0 1 7.2-1 3.6 3.6 0 0 1 7.2 1c0 2.7-2.6 5.1-7.2 8.1z"/>
        <g class="bot-head">
          <line class="bot-ant" x1="60" y1="12" x2="60" y2="24"/>
          <circle class="bot-tip-glow" cx="60" cy="9" r="9"/><circle class="bot-tip" cx="60" cy="9" r="5"/>
          <rect class="bot-ear" x="12" y="40" width="10" height="22" rx="5"/><rect class="bot-ear" x="98" y="40" width="10" height="22" rx="5"/>
          <rect class="bot-shell" x="18" y="21" width="84" height="58" rx="25"/>
          <path class="bot-sheen" d="M32 30c8-4 18-5 28-5"/>
          <rect class="bot-visor" x="27" y="32" width="66" height="38" rx="17"/>
          <g class="bot-eyes"><g class="bot-blink">
            <ellipse class="bot-eye-glow" cx="47" cy="50" rx="11" ry="11"/><ellipse class="bot-eye-glow" cx="73" cy="50" rx="11" ry="11"/>
            <ellipse class="bot-eye" cx="47" cy="50" rx="6.5" ry="8"/><ellipse class="bot-eye" cx="73" cy="50" rx="6.5" ry="8"/>
            <circle class="bot-glint" cx="49.5" cy="46.5" r="2"/><circle class="bot-glint" cx="75.5" cy="46.5" r="2"/>
          </g></g>
          <circle class="bot-cheek" cx="36" cy="60" r="4"/><circle class="bot-cheek" cx="84" cy="60" r="4"/>
          <path class="bot-smile" d="M54 61.5q6 4.5 12 0"/>
        </g>
      </g>
    </svg>`;

  const panel = document.createElement('section');
  panel.className = 'ai-panel'; panel.id = 'aiPanel'; panel.hidden = true;
  panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'false'); panel.setAttribute('aria-labelledby', 'aiTitle');
  panel.innerHTML = `
    <header class="ai-head">
      <div class="ai-id"><h2 id="aiTitle">Conseiller Caméléon</h2><p id="aiAbout"></p></div>
      <button class="ai-icon" id="aiReset" aria-label="Nouvelle conversation" title="Nouvelle conversation">${ICON_NEW}</button>
      <button class="ai-icon" id="aiClose" aria-label="Fermer le conseiller">${ICON_X}</button>
    </header>
    <div class="ai-levels" role="radiogroup" aria-label="Votre niveau">
      ${LEVELS.map(([k, l]) => `<button role="radio" data-ai-level="${k}" aria-checked="${k === level}" tabindex="${k === level ? 0 : -1}">${l}</button>`).join('')}
    </div>
    <div class="ai-log" id="aiLog" role="log" aria-live="polite" aria-relevant="additions" tabindex="0" aria-label="Conversation"></div>
    <div class="ai-sugg" id="aiSugg" aria-label="Questions suggérées"></div>
    <form class="ai-form" id="aiForm">
      <label class="sr" for="aiInput">Votre question</label>
      <textarea id="aiInput" rows="1" maxlength="1200" placeholder="Posez votre question…" autocomplete="off"></textarea>
      <button class="ai-send" id="aiSend" type="submit" aria-label="Envoyer">${ICON_SEND}</button>
    </form>
    <p class="ai-note">Réponses générées par une IA à partir des fiches du site. Vérifiez les points importants en magasin.</p>`;
  /* ---------------- mascotte : le bouton du conseiller est un petit robot ----------------
     Ses yeux suivent le pointeur, il salue toutes les 2 secondes (animation CSS)
     et invite à poser une question. Le nom accessible reste celui du bouton. */
  // bulle du robot : invitation + choix du niveau, qui transforme toute la fiche
  const say = document.createElement('div');
  say.className = 'ai-bot-say';
  say.innerHTML = `<p class="say-t" aria-live="polite">N'hésite pas à me demander !</p>
    <div class="say-lv" role="radiogroup" aria-label="Niveau de la fiche produit">
      ${LEVELS.map(([k, l]) => `<button type="button" role="radio" data-say-level="${k}" aria-checked="${k === level}" tabindex="${k === level ? 0 : -1}">${l}</button>`).join('')}
    </div>`;
  const dock = document.createElement('div');
  dock.className = 'ai-dock';
  dock.append(say, fab);
  document.body.append(dock, panel);

  function chooseLevel(l, from) {
    if (!LEVELS.some(x => x[0] === l)) return;
    const changed = l !== level;
    level = l; store.set('cameleon-level', l);
    document.querySelectorAll('[data-say-level], [data-ai-level]').forEach(b => {
      const on = (b.dataset.sayLevel || b.dataset.aiLevel) === l; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1;
    });
    if (!changed) return;
    if (from !== 'profil') window.dispatchEvent(new CustomEvent('cameleon:level', { detail: { level: l, from } }));   // la fiche se transforme
    // le robot réagit : petit saut et confirmation dans sa bulle
    const t = $('.say-t', say);
    t.textContent = from === 'profil' ? `D'après votre navigation : fiche en mode ${LEVELS.find(x => x[0] === l)[1].toLowerCase()}.` : `C'est noté : fiche en mode ${LEVELS.find(x => x[0] === l)[1].toLowerCase()} !`;
    dock.classList.remove('hop'); void dock.offsetWidth; dock.classList.add('hop');
    clearTimeout(chooseLevel.t);
    chooseLevel.t = setTimeout(() => { t.textContent = 'N\'hésite pas à me demander !'; dock.classList.remove('hop'); }, 2600);
    if (!convo.length && !panel.hidden) renderLog();
  }
  say.addEventListener('click', e => { const b = e.target.closest('[data-say-level]'); if (b) chooseLevel(b.dataset.sayLevel, 'bot'); });
  // niveau estimé d'après la navigation (js/profil.js, si les cookies sont acceptés) : le robot suit et le dit
  addEventListener('cameleon:level', e => { if (e.detail && e.detail.from === 'profil') chooseLevel(e.detail.level, 'profil'); });
  say.addEventListener('keydown', e => {
    const b = e.target.closest('[data-say-level]');
    if (!b || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const next = LEVELS[(LEVELS.findIndex(x => x[0] === level) + 1) % LEVELS.length][0];
    chooseLevel(next, 'bot'); say.querySelector(`[data-say-level="${next}"]`).focus();
  });
  // « Changer avec le conseiller » depuis la fiche : le robot se signale et donne la main au choix du niveau
  addEventListener('cameleon:callbot', () => {
    dock.classList.remove('call'); void dock.offsetWidth; dock.classList.add('call');
    say.querySelector('[aria-checked="true"]').focus({ preventScroll: true });
    setTimeout(() => dock.classList.remove('call'), 1600);
  });

  // les yeux suivent le pointeur (souris, stylet ou doigt), au plus une mise à jour par image
  const eyes = fab.querySelector('.bot-eyes'), head = fab.querySelector('.bot-head'), svgEl = fab.querySelector('.ai-bot-svg');
  let px = null, py = null, raf = 0;
  function look() {
    raf = 0;
    if (px === null || html.classList.contains('ai-on')) return;
    const r = svgEl.getBoundingClientRect();
    if (!r.width) return;
    const cx = r.left + r.width / 2, cy = r.top + r.height * .37;
    const dx = px - cx, dy = py - cy, d = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, d / 160);                       // regard plus marqué quand le pointeur est loin
    eyes.setAttribute('transform', `translate(${(dx / d * 6 * k).toFixed(2)} ${(dy / d * 4 * k).toFixed(2)})`);
    head.setAttribute('transform', `rotate(${(dx / d * 6 * k).toFixed(2)} 60 80)`);
  }
  addEventListener('pointermove', e => { px = e.clientX; py = e.clientY; if (!raf) raf = requestAnimationFrame(look); }, { passive: true });
  addEventListener('pointerdown', e => { px = e.clientX; py = e.clientY; if (!raf) raf = requestAnimationFrame(look); }, { passive: true });
  const log = $('#aiLog'), input = $('#aiInput'), send = $('#aiSend'), sugg = $('#aiSugg');

  /* ---------------- contexte envoyé au conseiller ---------------- */
  const SITE_GUIDE = `Pages : Accueil (#accueil, présentation et univers), Catalogue (#catalogue : recherche, filtre par univers, par famille, tri par univers, prix ou nom ; #catalogue/<univers> filtre un univers), fiches produit (#<clé>).
Fiche produit : photos agrandissables, coloris, tailles ou pointures, bouton « Ajouter au panier », barre d'achat qui suit le défilement, produits précédent / suivant en bas de page.
Fiches techniques (ex. vélo GRVL AF) : taille conseillée selon la stature (section Géométrie), pression des pneus selon le terrain et le poids (section Sur le terrain), composants pièce par pièce, réservation d'un créneau à l'atelier, garantie.
Fiche RS 100 (chaussettes) : choix du lot selon le nombre de séances, pointure calculée depuis la taille de chaussure, zones renforcées, entretien, impact climat.
Panier : bouton sac en haut à droite ; quantités modifiables ; commande en retrait magasin (gratuit) ou livraison à domicile. Prototype : aucun paiement n'est demandé.
Confort de lecture (bouton « Aa » en haut à droite) : lecture épurée, police très lisible, contraste renforcé, réduction des animations, règle de lecture, taille du texte, lecture à voix haute de la fiche. Réglages mémorisés sur l'appareil.
Le site change de couleurs selon l'univers sportif du produit affiché.`;

  const clip = (s, n) => (s = String(s ?? '').replace(/\s+/g, ' ').trim()).length > n ? s.slice(0, n) + '…' : s;
  const uLabel = u => (T.U[u] || T.U.sport).label;
  const money = (n, c) => (+n).toFixed(2).replace('.', ',') + ' ' + c;

  function productBlock(vm) {
    const L = [`Produit affiché : ${vm.name} (clé ${vm.key})`, `Marque : ${vm.brand} · Famille : ${vm.catFr} · Univers : ${uLabel(vm.universe)}`];
    const c0 = vm.colors[0] || {};
    const skus = (c0.sizes || []);
    const prices = [...new Set(skus.map(s => s.price))];
    L.push(`Prix : ${prices.length > 1 ? 'de ' + money(Math.min(...prices), vm.currency) + ' à ' + money(Math.max(...prices), vm.currency) + ' selon la taille' : money(vm.price, vm.currency)}${vm.currency === '$' ? ' (prix catalogue d\'origine, en dollars US)' : ''}`);
    const promo = skus.find(s => s.prev); if (promo) L.push(`Prix barré : ${money(promo.prev, vm.currency)} (−${promo.discount} %)`);
    if (vm.catch) L.push('Accroche : ' + clip(vm.catch, 300));
    if (vm.rating) L.push(`Note clients : ${vm.rating} / 5 (${vm.ratingCount} avis)`);
    if (vm.essentials) L.push('Essentiel : ' + vm.essentials.map(([k, v]) => `${k} : ${v}`).join(' ; '));
    if (vm.colors.length > 1) L.push('Coloris : ' + vm.colors.map(c => c.label + (c.available ? '' : ' (épuisé)')).join(', '));
    if (skus.length) L.push((vm.official ? 'Tailles et disponibilités : ' : 'Tailles proposées : ') + skus.map(s => vm.official ? `${s.size} (${s.stores ? s.stores + ' dispo. magasin' : s.online ? 'en ligne' : 'indisponible'})` : s.size).join(', '));
    if (vm.benefits) L.push('Points forts : ' + vm.benefits.map(b => `${b.label} : ${clip(b.value, 160)}`).join(' ; '));
    if (vm.specs) L.push('Caractéristiques : ' + Object.entries(vm.specs).map(([k, v]) => `${k} : ${v}`).join(' ; '));
    if (vm.weight) L.push('Poids communiqué : ' + vm.weight);
    if (vm.features) vm.features.forEach(f => L.push(`• ${f.title} : ${clip(f.text, 220)}`));
    if (vm.fit) L.push('Taille vélo selon la stature (cm) : ' + Object.entries(vm.fit).map(([k, [a, b]]) => `${k} ${a}–${b}`).join(', '));
    if (vm.tyre) L.push(`Pneus : ${vm.tyre.width} mm, pression constructeur ${vm.tyre.min} à ${vm.tyre.max} bar avec chambre à air`);
    if (vm.guarantee) L.push('Garantie : ' + vm.guarantee);
    if (vm.warranty) L.push('Garanties détaillées : ' + vm.warranty.map(w => `${w[0]} ${w[1]}`).join(' ; '));
    if (vm.restriction) L.push('Charge maximale : ' + vm.restriction);
    if (vm.boxContents) L.push('Dans la boîte : ' + vm.boxContents.join(', '));
    if (vm.maintenance) L.push('Entretien : ' + clip(vm.maintenance, 500));
    if (vm.care) L.push('Entretien textile : ' + vm.care.join(' ; '));
    if (vm.storage) L.push('Stockage : ' + clip(vm.storage, 300));
    if (vm.climate) L.push(`Impact climat : ${vm.climate} kg CO2e par lot`);
    if (vm.sports) L.push('Sports : ' + vm.sports.join(', '));
    if (vm.capacity) L.push(`Volume : ${vm.capacity} L`);
    if (vm.people) L.push(`Couchage : ${vm.people} personne(s)`);
    if (vm.spare) L.push('Pièces conseillées : ' + vm.spare.map(s => `${s.name} (${s.why})`).join(' ; '));
    if (vm.field) L.push(`Conseils de l'univers : ${vm.field.title}. ${vm.field.text} ${vm.field.tips.join(' ')}`);
    if (vm.acc && vm.acc.length) L.push('Compléments proposés sur la fiche : ' + vm.acc.map(a => { const it = E.viewModel('p-' + a.id); return it ? `${it.short} (#p-${a.id})` : ''; }).filter(Boolean).join(', '));
    // outils de la fiche : mêmes règles que celles affichées sur le site
    if (vm.key === 'gravel') L.push("Outil pression de la fiche : plage 2,5 à 3,5 bar. Route : haut de plage, meilleur rendement. Gravier : milieu de plage, compromis adhérence / protection de la jante. Boue et sous-bois : bas de la plage pour plus d'accroche, soit 2,5 bar minimum avec chambre à air ; descendre sous 2,5 bar uniquement après passage en tubeless. Plus le poids cycliste + bagages est élevé, plus la pression monte.");
    if (vm.key === 'socks') L.push('Outils de la fiche : 1 lot = 3 paires ; lots conseillés = arrondi supérieur de (séances par semaine + 1) / 3. Pointures : 35/38, 39/42 (du 39 au 42), 43/46.');
    if (!vm.official) L.push('Attention : produit du catalogue, pas de fiche technique détaillée (pas de dimensions, poids ni matériaux connus).');
    return L.join('\n');
  }
  /* Catalogue : le quota gratuit de Groq est de 8 000 tokens par minute. On
     n'envoie donc que les produits utiles à la question (mots en commun,
     univers de la page), au plus 14, avec le nombre de produits par univers. */
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const STOP = new Set('le la les un une des du de d l a au aux et ou en pour par sur avec sans ce cet cette ces mon ma mes ton ta tes son sa ses je tu il elle on nous vous ils est sont quel quelle quels quelles que qui quoi comment combien pas plus moins tres bien faire veux voudrais cherche besoin site produit produits'.split(' '));
  function catalogue(q, vm) {
    const L = E.listing();
    const words = norm(q).split(/[^a-z0-9]+/).filter(w => w.length > 2 && !STOP.has(w)).map(w => w.replace(/s$/, ''));
    const scored = L.map(p => {
      const hay = norm([p.name, p.brand, E.CATFR[p.category], p.category, uLabel(p.universe)].join(' '));
      let sc = words.reduce((a, w) => a + (hay.includes(w) ? 2 : 0), 0);
      if (vm && p.universe === vm.universe) sc += 1;
      if (vm && p.key === vm.key) sc = -1;
      return [sc, p];
    }).filter(([sc]) => sc > 0).sort((a, b) => b[0] - a[0]).slice(0, 14).map(x => x[1]);
    const counts = {}; L.forEach(p => (counts[uLabel(p.universe)] = (counts[uLabel(p.universe)] || 0) + 1));
    return `CATALOGUE : ${L.length} produits (${Object.entries(counts).map(([u, n]) => u + ' ' + n).join(', ')}). Recherche complète sur #catalogue.\n` +
      (scored.length ? 'Produits du catalogue en rapport avec la question (clé | nom | marque | famille | univers | prix) :\n' + scored.map(p => `${p.key} | ${p.name} | ${p.brand} | ${E.CATFR[p.category] || p.category} | ${uLabel(p.universe)} | ${money(p.price, p.currency)}`).join('\n')
        : 'Aucun produit du catalogue ne correspond directement à la question.');
  }
  function context(q = '') {
    const h = decodeURIComponent(location.hash.slice(1));
    const vm = E.viewModel(h);
    const parts = ['SITE\n' + SITE_GUIDE];
    if (vm) parts.push('PAGE AFFICHÉE\n' + productBlock(vm));
    else if (h.startsWith('catalogue')) { const u = h.split('/')[1]; parts.push('PAGE AFFICHÉE\nCatalogue' + (u && T.U[u] ? ', filtré sur l\'univers ' + uLabel(u) : '')); }
    else parts.push('PAGE AFFICHÉE\nAccueil');
    const cart = store.get('cameleon-cart', []);
    parts.push('PANIER\n' + (cart.length ? cart.map(l => `${l.qty} × ${l.name}${l.variant ? ' (' + l.variant + ')' : ''}`).join(' ; ') : 'vide'));
    parts.push(catalogue(q, vm));
    return parts.join('\n\n');
  }

  /* ---------------- rendu des messages ----------------
     Texte échappé, puis un sous-ensemble sûr : gras, listes, liens internes
     vers des pages qui existent vraiment. */
  function validHash(k) { return k === 'accueil' || k === 'catalogue' || k === 'univers' || (/^catalogue\/[a-z]+$/.test(k) && T.U[k.split('/')[1]]) || !!E.viewModel(k); }
  function inline(s) {
    return s
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
      .replace(/(^|[\s(])\*([^*\s][^*]*?)\*(?=[\s).,;:!?]|$)/g, '$1<i>$2</i>')
      .replace(/\[([^\]]{1,80})\]\(#([\w/-]{1,40})\)/g, (m, t, k) => validHash(k) ? `<a href="#${k}" class="ai-link">${t}</a>` : t);
  }
  function md(text) {
    const lines = esc(text).split('\n');
    let out = '', list = false;
    for (const raw of lines) {
      const l = raw.trim();
      const item = /^[-•*]\s+(.*)/.exec(l) || /^\d+[.)]\s+(.*)/.exec(l);
      if (item) { if (!list) { out += '<ul>'; list = true; } out += `<li>${inline(item[1])}</li>`; continue; }
      if (list) { out += '</ul>'; list = false; }
      if (l) out += `<p>${inline(l.replace(/^#+\s*/, ''))}</p>`;
    }
    return out + (list ? '</ul>' : '');
  }
  function bubble(role, text, cls = '') {
    const el = document.createElement('div');
    el.className = `ai-msg ai-${role} ${cls}`.trim();
    el.innerHTML = role === 'user' ? `<p>${esc(text)}</p>` : md(text);
    log.append(el);
    log.scrollTop = log.scrollHeight;
    return el;
  }
  function renderLog() {
    log.innerHTML = '';
    if (!convo.length) {
      bubble('assistant', `Bonjour ! Je réponds à vos questions sur les produits et le site, au niveau **${LEVELS.find(l => l[0] === level)[1].toLowerCase()}**. Changez de niveau quand vous voulez.`, 'ai-hello');
    }
    convo.forEach(m => bubble(m.role, m.content));
  }
  function suggestions() {
    const vm = E.viewModel(decodeURIComponent(location.hash.slice(1)));
    let q;
    if (vm && vm.key === 'gravel') q = ['Quelle taille pour 1,78 m ?', 'Quelle pression en gravier ?', 'Comment l\'entretenir ?'];
    else if (vm && vm.key === 'socks') q = ['Combien de lots pour 4 séances ?', 'Quelle pointure choisir ?', 'Comment les laver ?'];
    else if (vm) q = ['Est-ce adapté pour débuter ?', 'Que prendre en complément ?', 'Comment bien l\'entretenir ?'];
    else q = ['Quel sac pour une rando à la journée ?', 'Je débute le running : que choisir ?', 'Comment fonctionne le panier ?'];
    sugg.innerHTML = convo.length ? '' : q.map(x => `<button type="button" class="ai-chip" data-ai-ask="${esc(x)}">${esc(x)}</button>`).join('');
    const about = $('#aiAbout');
    about.textContent = vm ? 'À propos de : ' + vm.short : 'Tout le site';
  }

  /* ---------------- envoi ---------------- */
  function setBusy(on) {
    log.setAttribute('aria-busy', on);
    send.innerHTML = on ? ICON_STOP : ICON_SEND;
    send.setAttribute('aria-label', on ? 'Arrêter la réponse' : 'Envoyer');
    send.classList.toggle('stop', on);
  }
  async function ask(q) {
    q = q.trim(); if (!q || ctrl) return;
    window.dispatchEvent(new CustomEvent('cameleon:ask', { detail: { q } }));   // signal de niveau (js/profil.js), rien n'est envoyé
    convo.push({ role: 'user', content: q });
    store.set('cameleon-ai', convo, sessionStorage);
    $('.ai-hello', log)?.remove();
    sugg.innerHTML = '';
    bubble('user', q);
    const out = bubble('assistant', '', 'ai-wait');
    out.innerHTML = '<span class="ai-dots" aria-label="Réponse en cours"><i></i><i></i><i></i></span>';
    ctrl = new AbortController(); setBusy(true);
    let text = '';
    try {
      const res = await fetch('/api/chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctrl.signal,
        body: JSON.stringify({ level, context: context(q), messages: convo.slice(-6).map(m => ({ role: m.role, content: m.role === 'assistant' ? clip(m.content, 700) : m.content })) })
      });
      if (!res.ok || !res.body) {
        let msg = 'Le conseiller ne répond pas pour le moment.';
        try { msg = (await res.json()).error || msg; } catch {}
        if (res.status === 404 || res.status === 501) msg = 'Le conseiller n\'est pas disponible sur cette version du site.';
        throw new Error(msg);
      }
      const reader = res.body.getReader(), dec = new TextDecoder();
      let buf = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const ev = buf.slice(0, i).trim(); buf = buf.slice(i + 2);
          if (!ev.startsWith('data:')) continue;
          const d = ev.slice(5).trim();
          if (d === '[DONE]') continue;
          let j = null;
          try { j = JSON.parse(d); } catch {}
          if (j && j.error) throw new Error(j.error);   // incident en cours de réponse, signalé par le serveur
          if (j) text += j.t || '';
          out.classList.remove('ai-wait');
          out.innerHTML = md(text);
          log.scrollTop = log.scrollHeight;
        }
      }
      if (!text) throw new Error('Pas de réponse cette fois-ci. Reformulez votre question ?');
      convo.push({ role: 'assistant', content: text });
    } catch (e) {
      out.classList.remove('ai-wait');
      if (e.name === 'AbortError') {
        if (text) { convo.push({ role: 'assistant', content: text + ' …' }); out.innerHTML = md(text + ' …'); }
        else { out.remove(); convo.pop(); }
      } else {
        out.classList.add('ai-error');
        out.innerHTML = (text ? md(text) : '') + `<p>${esc(e.message || 'Connexion impossible.')}</p>`;
        convo.pop();   // la question pourra être reposée
      }
    } finally {
      ctrl = null; setBusy(false);
      store.set('cameleon-ai', convo.slice(-20), sessionStorage);
      if (!convo.length) suggestions();
    }
  }

  /* ---------------- ouverture / fermeture ----------------
     Entrée 250 ms, sortie 150 ms (transitions.dev : modale qui grandit depuis
     son déclencheur, sortie plus rapide et plus discrète). */
  let closeT;
  function open() {
    if (!panel.hidden && panel.classList.contains('is-open')) return;
    clearTimeout(closeT);
    panel.classList.remove('is-closing');
    panel.hidden = false;
    renderLog(); suggestions();
    void panel.offsetWidth;
    panel.classList.add('is-open');
    fab.setAttribute('aria-expanded', 'true');
    html.classList.add('ai-on');
    setTimeout(() => input.focus(), 60);
  }
  function close() {
    if (panel.hidden) return;
    if (ctrl) ctrl.abort();
    panel.classList.remove('is-open'); panel.classList.add('is-closing');
    fab.setAttribute('aria-expanded', 'false');
    html.classList.remove('ai-on');
    closeT = setTimeout(() => { panel.hidden = true; panel.classList.remove('is-closing'); }, FX.still() ? 0 : 150);
    fab.focus({ preventScroll: true });
  }

  fab.addEventListener('click', () => (panel.hidden ? open() : close()));
  $('#aiClose').addEventListener('click', close);
  $('#aiReset').addEventListener('click', () => { if (ctrl) ctrl.abort(); convo = []; store.set('cameleon-ai', [], sessionStorage); renderLog(); suggestions(); input.focus(); });
  panel.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
  panel.addEventListener('click', e => {
    const lv = e.target.closest('[data-ai-level]');
    if (lv) { chooseLevel(lv.dataset.aiLevel, 'assistant'); if (!convo.length) renderLog(); return; }
    // lien vers un produit : sur mobile, le panneau se range pour laisser voir la fiche
    if (e.target.closest('.ai-link') && matchMedia('(max-width: 680px)').matches) { close(); return; }
    const chip = e.target.closest('[data-ai-ask]');
    if (chip) { ask(chip.dataset.aiAsk); return; }
  });
  $('#aiForm').addEventListener('submit', e => {
    e.preventDefault();
    if (ctrl) { ctrl.abort(); return; }
    const q = input.value; input.value = ''; grow(); ask(q);
  });
  // Entrée envoie, Maj + Entrée passe à la ligne
  input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#aiForm').requestSubmit(); } });
  function grow() { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 132) + 'px'; }
  input.addEventListener('input', grow);
  // la page change : le contexte affiché suit
  addEventListener('hashchange', () => { if (!panel.hidden) suggestions(); });

  window.Assistant = { open, close, ask, context };
})();
