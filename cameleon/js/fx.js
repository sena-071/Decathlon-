/* ==========================================================================
   CAMÉLÉON — mouvement
   Décors propres à chaque univers, révélations au défilement, rideau de
   mue entre deux pages, compteurs. Uniquement transform / opacity,
   aucune boucle infinie, et tout se coupe en mode « animations réduites ».
   ========================================================================== */
(function () {
  const html = document.documentElement;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const still = () => html.classList.contains('a-still') || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = ms => new Promise(r => setTimeout(r, ms));

  /* ---------------- décors SVG par univers ----------------
     Chaque tracé porte pathLength="1" : il se dessine à l'apparition. */
  function rnd(seed) { let s = seed % 2147483647 || 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
  const P = (d, extra = '') => `<path pathLength="1" d="${d}" ${extra}/>`;
  const MOTIFS = {
    speed(r) { // lignes de vitesse
      let o = '';
      for (let i = 0; i < 14; i++) { const y = 30 + i * 25 + r() * 10, x = r() * 120, w = 120 + r() * 230; o += P(`M${x.toFixed(1)} ${y.toFixed(1)}h${w.toFixed(1)}`, `style="--i:${i}"`); }
      return o;
    },
    topo(r) { // courbes de niveau
      const ph = [r() * 6.3, r() * 6.3, r() * 6.3]; let o = '';
      for (let k = 0; k < 9; k++) {
        const R = 40 + k * 22; let d = '';
        for (let i = 0; i <= 72; i++) {
          const a = i / 72 * Math.PI * 2, n = Math.sin(a * 2 + ph[0] + k * .3) * 9 + Math.sin(a * 3 + ph[1]) * 6 + Math.sin(a * 5 + ph[2]) * 3;
          const rr = R + n * (.4 + k * .1);
          d += (i ? 'L' : 'M') + (200 + Math.cos(a) * rr).toFixed(1) + ' ' + (210 + Math.sin(a) * rr * .8).toFixed(1);
        }
        o += P(d + 'Z', `style="--i:${k}"`);
      }
      return o;
    },
    ridge(r) { // lignes de crêtes superposées
      let o = '';
      for (let k = 0; k < 5; k++) {
        let d = `M0 ${300 - k * 34}`, x = 0;
        while (x < 400) { x += 30 + r() * 50; d += `L${Math.min(400, x).toFixed(1)} ${(300 - k * 34 - r() * (90 - k * 10)).toFixed(1)}`; }
        o += P(d, `style="--i:${k}"`);
      }
      return o;
    },
    flakes(r) { // cristaux
      let o = '';
      for (let i = 0; i < 22; i++) {
        const x = r() * 400, y = r() * 400, s = 4 + r() * 9;
        o += P(`M${x - s} ${y}h${2 * s}M${x} ${y - s}v${2 * s}M${x - s * .7} ${y - s * .7}l${s * 1.4} ${s * 1.4}M${x + s * .7} ${y - s * .7}l${-s * 1.4} ${s * 1.4}`, `style="--i:${i % 10}"`);
      }
      return o;
    },
    stripes() { // bandes diagonales
      let o = '';
      for (let i = 0; i < 9; i++) o += P(`M${-80 + i * 60} 420L${120 + i * 60} -20`, `style="--i:${i}" class="thick"`);
      return o;
    },
    horizon() { // soleil couchant et horizon
      let o = P('M60 260a140 140 0 0 1 280 0', 'style="--i:0"');
      for (let i = 0; i < 6; i++) o += P(`M${20 + i * 8} ${270 + i * 18}H${380 - i * 8}`, `style="--i:${i + 1}"`);
      return o;
    },
    route(r) { // itinéraire en pointillés
      let d = 'M10 360'; let x = 10, y = 360;
      for (let i = 0; i < 6; i++) { const nx = x + 60 + r() * 10, ny = y - 40 - r() * 30; d += `C${x + 40} ${y} ${nx - 40} ${ny + 60} ${nx} ${ny}`; x = nx; y = ny; }
      return P(d, 'style="--i:0" class="dash"') + `<circle cx="${x}" cy="${y}" r="7" class="pin"/>`;
    },
    court() { // lignes de terrain
      return P('M40 60H360V340H40Z', 'style="--i:0"') + P('M40 200H360', 'style="--i:1"') + P('M120 60V340M280 60V340', 'style="--i:2"') + P('M120 130H280M120 270H280', 'style="--i:3"');
    },
    waves() { let o = ''; for (let k = 0; k < 7; k++) { let d = `M0 ${100 + k * 34}`; for (let x = 0; x <= 400; x += 50) d += `q25 ${k % 2 ? 14 : -14} 50 0`; o += P(d, `style="--i:${k}"`); } return o; },
    lines() { let o = ''; for (let k = 0; k < 8; k++) o += P(`M${200 - 40 - k * 24} 400a${40 + k * 24} ${40 + k * 24} 0 0 1 ${2 * (40 + k * 24)} 0`, `style="--i:${k}"`); return o; }
  };
  function motif(name, seed = 7) {
    const f = MOTIFS[name] || MOTIFS.lines;
    return `<svg class="motif motif-${name}" viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">${f(rnd(seed))}</svg>`;
  }

  /* ---------------- titres découpés en mots ---------------- */
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function words(text, start = 0) {
    return esc(text).split(/\s+/).map((w, i) => `<span class="w"><span style="--w:${i + start}">${w}</span></span>`).join(' ');
  }

  /* ---------------- révélations au défilement ---------------- */
  let io = null;
  function reveal(root) {
    if (io) io.disconnect();
    const els = $$('.reveal', root);
    if (still() || !('IntersectionObserver' in window)) { els.forEach(e => e.classList.add('in')); return; }
    io = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      e.target.classList.add('in');
      countUp(e.target);
      io.unobserve(e.target);
    }), { rootMargin: '0px 0px -10% 0px', threshold: .12 });
    els.forEach(e => io.observe(e));
  }

  /* ---------------- compteurs ---------------- */
  const nf = d => new Intl.NumberFormat('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
  function countUp(root) {
    $$('[data-count]:not([data-done])', root).forEach(el => {
      el.dataset.done = '1';
      const to = parseFloat(el.dataset.count), dec = +(el.dataset.dec || 0), suf = el.dataset.suffix || '';
      if (still()) return;
      const t0 = performance.now(), d = 1000, F = nf(dec);
      const step = now => { const k = Math.min(1, (now - t0) / d), e = 1 - Math.pow(1 - k, 4); el.textContent = F.format(to * e) + suf; if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
  }
  /** Interpole un prix affiché d'une valeur à l'autre. */
  function tweenNumber(el, from, to, format) {
    if (still() || from === to || !isFinite(from)) { el.textContent = format(to); return; }
    const t0 = performance.now(), d = 650;
    const step = now => { const k = Math.min(1, (now - t0) / d), e = 1 - Math.pow(1 - k, 4); el.textContent = format(from + (to - from) * e); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }

  /* ---------------- rideau de mue ----------------
     Le rideau prend déjà la couleur de la page suivante : on voit la
     nouvelle palette arriver, puis la page se dévoile. */
  let busy = false;
  async function curtain(next, swap, onReveal = () => {}) {
    const c = $('#curtain');
    if (still() || !c || typeof c.animate !== 'function' || busy) { await swap(); onReveal(); return; }
    busy = true;
    c.style.setProperty('--c-bg', next.vars['--bg']);
    c.style.setProperty('--c-acc', next.vars['--accent']);
    c.style.setProperty('--c-ink', next.vars['--ink']);
    $('#curtainU').textContent = next.label || '';
    $('#curtainP').textContent = next.title || '';
    c.classList.add('on');
    const inner = $('.curtain-in', c);
    const ease = 'cubic-bezier(.76,0,.24,1)';
    await c.animate([{ transform: 'translate3d(0,100%,0)' }, { transform: 'translate3d(0,0,0)' }], { duration: 360, easing: ease, fill: 'forwards' }).finished;
    inner.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'ease-out', fill: 'forwards' });
    await swap();
    await wait(170);
    inner.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: 'forwards' });
    const out = c.animate([{ transform: 'translate3d(0,0,0)' }, { transform: 'translate3d(0,-100%,0)' }], { duration: 480, easing: ease, fill: 'forwards' });
    // la page entre pendant que le rideau se lève
    setTimeout(onReveal, 120);
    await out.finished;
    c.classList.remove('on');
    c.getAnimations().forEach(a => a.cancel());
    inner.getAnimations().forEach(a => a.cancel());
    busy = false;
  }

  /* ---------------- vol vers le panier ---------------- */
  function flyToCart(img, target) {
    if (still() || !img || !target) return;
    const a = img.getBoundingClientRect(), b = target.getBoundingClientRect();
    if (!a.width) return;
    const f = img.cloneNode(); f.removeAttribute('id'); f.className = 'fly'; f.alt = '';
    Object.assign(f.style, { left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px' });
    document.body.appendChild(f);
    const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
    f.animate([
      { transform: 'translate(0,0) scale(1)', opacity: 1 },
      { transform: `translate(${dx * .6}px, ${dy - 80}px) scale(.35)`, opacity: .9, offset: .6 },
      { transform: `translate(${dx}px, ${dy}px) scale(.06)`, opacity: .2 }
    ], { duration: 760, easing: 'cubic-bezier(.5,0,.2,1)' }).onfinish = () => {
      f.remove();
      target.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 360, easing: 'cubic-bezier(.3,1.6,.5,1)' });
    };
  }

  window.FX = { motif, words, reveal, countUp, tweenNumber, curtain, flyToCart, still, wait, esc };
})();
