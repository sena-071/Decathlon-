/* ==========================================================================
   CAMÉLÉON — cookies et niveau estimé
   À l'arrivée, un bandeau demande si la personne accepte les cookies.
   - Acceptés : un cookie « cameleon_profil » garde les 30 derniers signaux
     de navigation (niveau technique des fiches ouvertes et lues, questions
     au conseiller). Le site en déduit Débutant / Intermédiaire / Expert et
     trie le catalogue et la fiche « Lue pour vous » en conséquence.
   - Refusés : aucun cookie de suivi ; le niveau se choisit à la main.
   Un choix fait à la main l'emporte toujours sur l'estimation.
   Le choix lui-même est gardé 6 mois (recommandation CNIL), le profil 13 mois.
   Le profil ne quitte pas le navigateur : aucun envoi au serveur.
   ========================================================================== */
(function () {
  'use strict';
  const LEVELS = ['debutant', 'intermediaire', 'expert'];
  const NAME = { debutant: 'Débutant', intermediaire: 'Intermédiaire', expert: 'Expert' };
  const C_CONSENT = 'cameleon_consent', C_PROFIL = 'cameleon_profil';
  const MONTH = 30 * 24 * 3600;
  const MIN_SIGNALS = 3, MAX_SIGNALS = 30;
  const DWELL_MIN = 8000, DWELL_LONG = 45000;      // fiche ouverte < 8 s : simple passage, ignoré
  const CX = { simple: 0, intermediate: 1, complex: 2 };

  /* ---------------- cookies ---------------- */
  function getCookie(n) {
    const m = document.cookie.match(new RegExp('(?:^|; )' + n + '=([^;]*)'));
    return m ? decodeURIComponent(m[1]) : null;
  }
  function setCookie(n, v, maxAge) {
    document.cookie = `${n}=${encodeURIComponent(v)}; Max-Age=${maxAge}; Path=/; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`;
  }
  const delCookie = n => { document.cookie = `${n}=; Max-Age=0; Path=/; SameSite=Lax`; };
  const ls = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
  };

  let consent = getCookie(C_CONSENT);                 // 'oui' | 'non' | null
  if (consent !== 'oui' && consent !== 'non') consent = null;

  /* profil : s = signaux ('0' débutant, '1' intermédiaire, '2' expert), m = 1 si niveau choisi à la main */
  function readProfil() {
    try { const p = JSON.parse(getCookie(C_PROFIL) || '{}'); return { s: String(p.s || '').replace(/[^012]/g, '').slice(-MAX_SIGNALS), m: p.m ? 1 : 0 }; }
    catch { return { s: '', m: 0 }; }
  }
  let profil = consent === 'oui' ? readProfil() : { s: '', m: 0 };
  const save = () => { if (consent === 'oui') setCookie(C_PROFIL, JSON.stringify(profil), 13 * MONTH); };

  function estimate() {
    if (profil.s.length < MIN_SIGNALS) return null;
    const mean = [...profil.s].reduce((a, c) => a + +c, 0) / profil.s.length;
    return mean < 0.55 ? 'debutant' : mean < 1.25 ? 'intermediaire' : 'expert';
  }
  const isAuto = () => consent === 'oui' && !profil.m && !!estimate();

  /* Au chargement, avant la fiche et le conseiller (ils lisent « cameleon-level ») */
  if (isAuto()) ls.set('cameleon-level', estimate());

  function applyEstimate() {
    if (!isAuto()) return;
    const l = estimate();
    if (ls.get('cameleon-level', null) === l) { emitState(); return; }
    ls.set('cameleon-level', l);
    window.dispatchEvent(new CustomEvent('cameleon:level', { detail: { level: l, from: 'profil' } }));
    emitState();
  }
  const emitState = () => window.dispatchEvent(new CustomEvent('cameleon:profil', { detail: api.state() }));

  function signal(d) {
    if (consent !== 'oui') return;
    profil.s = (profil.s + d).slice(-MAX_SIGNALS);
    save(); applyEstimate();
  }

  /* ---------------- signaux de navigation ---------------- */
  // fiche produit : niveau technique de la fiche, compté si elle a vraiment été lue
  let open = null;
  function leaveProduct() {
    if (!open) return;
    const t = open.time + (document.hidden ? 0 : performance.now() - open.since);
    if (t >= DWELL_MIN) { signal(open.cx); if (t >= DWELL_LONG) signal(open.cx); }
    open = null;
  }
  function onRoute() {
    leaveProduct();
    const key = decodeURIComponent(location.hash.slice(1));
    const it = window.Engine && key && Engine.listing().find(p => p.key === key);
    if (it && it.complexity in CX) open = { cx: CX[it.complexity], since: performance.now(), time: 0 };
  }
  addEventListener('hashchange', onRoute);
  document.addEventListener('visibilitychange', () => {
    if (!open) return;
    if (document.hidden) open.time += performance.now() - open.since; else open.since = performance.now();
  });
  addEventListener('pagehide', leaveProduct);

  // questions au conseiller : vocabulaire technique ou demande d'explications de base
  const TECH = /(?<![a-zà-ÿ])(\d+\s?(w|watts?|g|grammes?|mm|bar|psi|l|litres?|den|deniers?|tpi|schmerber)|cassette|transmission|plateau|pignon|d[ée]railleur|groupe|carbone|cadre|g[ée]om[ée]trie|rigidit[ée]|membrane|colonne d'eau|respirabilit[ée]|ripstop|cordura|m[ée]rinos|polyamide|[ée]lasthanne|drop|amorti|indice|axs|apex|rival|sram|shimano|tubeless)(?![a-zà-ÿ])/i;
  const BEGIN = /(d[ée]but|d[ée]butant|premi[eè]re fois|c'?est quoi|qu'?est-ce que|je n'?y connais|je ne connais|simple|facile|expliqu|comment choisir|ça sert à quoi|ca sert a quoi)/i;
  addEventListener('cameleon:ask', e => {
    const q = String(e.detail && e.detail.q || '');
    if (TECH.test(q)) signal('2'); else if (BEGIN.test(q)) signal('0');
  });

  // niveau choisi à la main (bulle du robot, panneau du conseiller) : il prime sur l'estimation
  addEventListener('cameleon:level', e => {
    const from = e.detail && e.detail.from;
    if (from === 'profil' || consent !== 'oui') return;
    if (from === 'bot' || from === 'assistant' || from === 'lecture') { profil.m = 1; save(); emitState(); }
  });

  /* ---------------- bandeau ---------------- */
  let banner = null;
  function showBanner() {
    if (banner) { banner.querySelector('[data-ck="oui"]').focus(); return; }
    banner = document.createElement('section');
    banner.className = 'ck';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-labelledby', 'ckTitle');
    banner.setAttribute('aria-describedby', 'ckText');
    banner.innerHTML = `
      <div class="ck-in">
        <div class="ck-copy">
          <h2 id="ckTitle">Une fiche à votre niveau ?</h2>
          <p id="ckText">Avec votre accord, un cookie retient le niveau technique des produits que vous consultez et de vos questions au conseiller. Le site vous classe alors <b>débutant</b>, <b>intermédiaire</b> ou <b>expert</b> et trie le catalogue et les fiches pour vous. Rien n'est envoyé à un tiers ni utilisé pour de la publicité. <a href="/confidentialite.html#cookies">En savoir plus</a></p>
        </div>
        <div class="ck-act">
          <button type="button" class="btn btn-ghost" data-ck="non">Refuser</button>
          <button type="button" class="btn btn-primary" data-ck="oui">Accepter</button>
        </div>
      </div>`;
    document.body.append(banner);
    document.documentElement.classList.add('ck-open');
    requestAnimationFrame(() => banner.classList.add('show'));
  }
  function hideBanner() {
    if (!banner) return;
    const b = banner; banner = null;
    document.documentElement.classList.remove('ck-open');
    b.classList.remove('show');
    setTimeout(() => b.remove(), 300);
  }
  function choose(v) {
    consent = v;
    setCookie(C_CONSENT, v, 6 * MONTH);
    if (v === 'oui') { profil = readProfil(); save(); onRoute(); applyEstimate(); }
    else { delCookie(C_PROFIL); profil = { s: '', m: 0 }; open = null; }
    hideBanner();
    emitState();
    const t = document.getElementById('toast');
    if (t) {
      t.textContent = v === 'oui' ? 'Merci : le site s\'adaptera à votre niveau au fil de votre visite.' : 'C\'est noté : aucun cookie de suivi. Choisissez votre niveau avec le conseiller.';
      t.classList.add('show'); clearTimeout(choose.t); choose.t = setTimeout(() => t.classList.remove('show'), 3200);
    }
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-ck], [data-cookies]');
    if (!b) return;
    e.preventDefault();
    if (b.dataset.ck) choose(b.dataset.ck); else showBanner();
  });

  if (consent === 'oui') onRoute();
  if (!consent) {
    const intro = window.Intro ? window.Intro.revealing : Promise.resolve();
    intro.then(() => setTimeout(showBanner, 600));
  }

  const api = window.Profil = {
    LEVELS, NAME,
    get consent() { return consent; },
    /** État lisible par les autres modules : niveau estimé, s'il est appliqué, et pourquoi. */
    state() { return { consent, estimate: consent === 'oui' ? estimate() : null, auto: isAuto(), manual: !!profil.m, signals: profil.s.length }; },
    /** Rend la main à l'estimation après un choix manuel. */
    resume() { if (consent !== 'oui') return; profil.m = 0; save(); applyEstimate(); emitState(); },
    open: showBanner
  };
})();
