/* ==========================================================================
   CAMÉLÉON — moteur de thèmes
   Un seul point d'entrée : Theme.apply(source).
   - chaque produit est rattaché à un univers sportif (palette de base) ;
   - la couleur réelle du produit (donnée officielle ou couleur dominante de
     la photo) personnalise la palette ;
   - toutes les couleurs sont contrôlées (contraste WCAG) avant application ;
   - un produit inconnu ou incomplet reçoit la palette de secours « sport ».
   apply() interpole lui-même la palette en OKLCH, image par image, et
   contrôle le contraste à chaque étape de la mue (voir plus bas).
   ========================================================================== */
(function () {
  /* ---------------- couleurs ---------------- */
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const hex2rgb = h => { h = h.replace('#', ''); if (h.length === 3) h = [...h].map(c => c + c).join(''); const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const rgb2hex = c => '#' + c.map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
  function rgb2hsl([r, g, b]) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
    if (mx === mn) return [0, 0, l * 100];
    const d = mx - mn, s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
    let h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, s * 100, l * 100];
  }
  function hsl2rgb(h, s, l) {
    s /= 100; l /= 100;
    const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
    const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return [f(0), f(8), f(4)].map(v => v * 255);
  }
  const hsl2hex = (h, s, l) => rgb2hex(hsl2rgb(((h % 360) + 360) % 360, clamp(s, 0, 100), clamp(l, 0, 100)));
  const mix = (a, b, t) => { const x = hex2rgb(a), y = hex2rgb(b); return rgb2hex(x.map((v, i) => v + (y[i] - v) * t)); };
  const lum = h => { const c = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; const [r, g, b] = hex2rgb(h); return .2126 * c(r) + .7152 * c(g) + .0722 * c(b); };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };

  /** Ajuste la luminosité de `c` jusqu'à atteindre `min` de contraste sur `bg`. */
  function ensure(c, bg, min) {
    if (contrast(c, bg) >= min) return c;
    const [h, s, l] = rgb2hsl(hex2rgb(c));
    const up = lum(bg) < .2;            // fond sombre : on éclaircit, sinon on assombrit
    for (let i = 1; i <= 50; i++) {
      const t = hsl2hex(h, s, up ? l + i * 2 : l - i * 2);
      if (contrast(t, bg) >= min) return t;
    }
    return up ? '#ffffff' : '#000000';
  }

  /* ---------------- univers sportifs ----------------
     dark : thème sombre ; mood : mot géant d'arrière-plan ;
     motif : décor SVG propre à l'univers (css/motion.css). */
  const U = {
    maison:    { label: 'Caméléon',       mood: 'CAMÉLÉON', dark: true,  motif: 'lines',  bg: '#0A1033', bg2: '#0E1642', surface: '#141D52', ink: '#F3F5FF', muted: '#B3BBE4', accent: '#4057F0', accent2: '#DECDBB', stage: '#EEF0F7' },
    velo:      { label: 'Vélo',           mood: 'ROULE.',   dark: true,  motif: 'speed',  bg: '#0C0F14', bg2: '#121722', surface: '#18202D', ink: '#F2F5FA', muted: '#A7B2C6', accent: '#2A5FF5', accent2: '#66E0FF', stage: '#E9EDF3',
                 lead: 'Bleu électrique, graphite et précision mécanique.' },
    randonnee: { label: 'Randonnée',      mood: 'MARCHE.',  dark: false, motif: 'topo',   bg: '#EEE9DC', bg2: '#E4DDCB', surface: '#F8F5EE', ink: '#14221A', muted: '#4A5A4F', accent: '#1F5C3F', accent2: '#B48F4C', stage: '#F4F0E7',
                 lead: 'Vert forêt, beige et matières naturelles.' },
    montagne:  { label: 'Montagne & trek', mood: 'GRIMPE.', dark: true,  motif: 'ridge',  bg: '#10171D', bg2: '#16212A', surface: '#1D2933', ink: '#EEF3F6', muted: '#A3B3BF', accent: '#C9361F', accent2: '#9CC9E6', stage: '#E8ECEF',
                 lead: 'Ardoise, glacier et rouge des sommets.' },
    neige:     { label: 'Neige',          mood: 'GLISSE.',  dark: false, motif: 'flakes', bg: '#E9F1F8', bg2: '#DAE7F2', surface: '#F7FAFD', ink: '#0D1B2A', muted: '#45576A', accent: '#1557B0', accent2: '#6FC8F2', stage: '#F2F6FA',
                 lead: 'Blanc glacier et bleu froid.' },
    running:   { label: 'Running',        mood: 'COURS.',   dark: false, motif: 'stripes', bg: '#FFF2E8', bg2: '#FFE3CF', surface: '#FFFAF6', ink: '#170C05', muted: '#5A4434', accent: '#FF5A1F', accent2: '#FFC21A', stage: '#FFF6EF',
                 lead: 'Orange dynamique et contrastes francs.' },
    camping:   { label: 'Camping',        mood: 'BIVOUAQUE.', dark: false, motif: 'horizon', bg: '#EDE4D0', bg2: '#E2D5BA', surface: '#F8F3E8', ink: '#1F1E12', muted: '#545136', accent: '#565D31', accent2: '#D9782D', stage: '#F4EEE2',
                 lead: 'Sable, kaki et lumière du soir.' },
    voyage:    { label: 'Voyage',         mood: 'PARS.',    dark: false, motif: 'route',  bg: '#F4EBE2', bg2: '#EADBCD', surface: '#FBF6F1', ink: '#24140D', muted: '#65483A', accent: '#A4452A', accent2: '#E3B04B', stage: '#F7F0EA',
                 lead: 'Terre cuite, sable et routes lointaines.' },
    raquette:  { label: 'Sports de raquette', mood: 'FRAPPE.', dark: false, motif: 'court', bg: '#EDEFFA', bg2: '#DFE3F6', surface: '#F9FAFE', ink: '#0E1130', muted: '#4A506F', accent: '#3643BA', accent2: '#CDEB3B', stage: '#F3F4FB',
                 lead: 'Bleu Decathlon et jaune balle.' },
    fitness:   { label: 'Fitness',        mood: 'POUSSE.',  dark: true,  motif: 'stripes', bg: '#0A0A0B', bg2: '#121214', surface: '#1B1B1F', ink: '#F5F5F5', muted: '#A9A9B1', accent: '#C6FF3D', accent2: '#FF3D7F', stage: '#ECECEE',
                 lead: 'Noir, anthracite et accents énergiques.' },
    natation:  { label: 'Natation',       mood: 'NAGE.',    dark: false, motif: 'waves',  bg: '#E5F5F5', bg2: '#CFEDEF', surface: '#F4FBFB', ink: '#062A3A', muted: '#3D5B67', accent: '#0B5F86', accent2: '#19C3C3', stage: '#EEF8F8',
                 lead: 'Turquoise, bleu océan et mouvements fluides.' },
    football:  { label: 'Football',       mood: 'MARQUE.',  dark: true,  motif: 'court',  bg: '#082416', bg2: '#0C2E1C', surface: '#123A25', ink: '#F1F7F2', muted: '#A8C4B1', accent: '#E8FF59', accent2: '#3DDC84', stage: '#EAF0EB',
                 lead: 'Vert profond et contrastes modernes.' },
    sport:     { label: 'Sport',          mood: 'BOUGE.',   dark: false, motif: 'lines',  bg: '#F0F1F5', bg2: '#E3E5EC', surface: '#FAFBFC', ink: '#10131C', muted: '#4B5160', accent: '#3643BA', accent2: '#7C8BFF', stage: '#F5F6F8',
                 lead: 'La palette de secours, pour tout nouveau produit.' }
  };
  /* Ambiance lumineuse propre à chaque univers.
     h1 / h2 : halos [x %, y % de l'écran, taille relative] ; rot : angle du
     voile dégradé ; grain : intensité de la texture ; shade : force des ombres ;
     a1 / a2 : intensité des halos (plafonnée ensuite par le contrôle AA). */
  const AMB = {
    maison:    { h1: [78, 14, 1],   h2: [8, 92, .8],  rot: 160, grain: .05, shade: .5,  a1: .55, a2: .4 },
    velo:      { h1: [96, 42, .9],  h2: [2, 74, .7],  rot: 96,  grain: .05, shade: .55, a1: .5,  a2: .45 },  // lumière rasante, latérale
    randonnee: { h1: [18, 10, 1],   h2: [88, 88, .8], rot: 205, grain: .07, shade: .2,  a1: .7,  a2: .35 },  // sous-bois, lumière haute
    montagne:  { h1: [50, -12, 1.2], h2: [92, 82, .7], rot: 180, grain: .05, shade: .55, a1: .55, a2: .35 }, // lumière de sommet
    neige:     { h1: [70, 6, 1.3],  h2: [12, 62, .9], rot: 172, grain: .02, shade: .12, a1: .8,  a2: .5 },   // diffuse, très douce
    running:   { h1: [98, 6, .85],  h2: [4, 96, .75], rot: 124, grain: .04, shade: .22, a1: .75, a2: .45 },
    camping:   { h1: [82, 104, 1.3], h2: [14, 18, .6], rot: 0,  grain: .08, shade: .25, a1: .85, a2: .3, warm: true }, // soleil couchant
    voyage:    { h1: [6, 28, 1],    h2: [92, 84, .8], rot: 240, grain: .07, shade: .22, a1: .7,  a2: .4 },
    raquette:  { h1: [84, 22, .8],  h2: [16, 84, .75], rot: 135, grain: .03, shade: .2, a1: .7,  a2: .55 },
    fitness:   { h1: [88, 12, .75], h2: [8, 88, .65], rot: 145, grain: .06, shade: .6,  a1: .45, a2: .4 },
    natation:  { h1: [50, 108, 1.4], h2: [82, 6, .8], rot: 190, grain: .02, shade: .15, a1: .8,  a2: .5 },   // lumière sous l'eau
    football:  { h1: [50, -6, 1.2], h2: [50, 106, .9], rot: 180, grain: .05, shade: .55, a1: .45, a2: .4 },  // projecteurs
    sport:     { h1: [82, 18, .85], h2: [14, 86, .65], rot: 150, grain: .04, shade: .2, a1: .6,  a2: .4 }
  };
  const FALLBACK = 'sport';
  const ORDER = ['velo', 'randonnee', 'montagne', 'neige', 'running', 'camping', 'voyage', 'raquette'];

  /* Classement automatique (produits futurs, ou absents de catalogue-fr.js) */
  const RULES = [
    ['velo', /\b(bike|vélo|velo|cycling|cyclisme|gravel|van rysel|riverside|triban|rockrider)\b/i],
    ['natation', /\b(swim|natation|nabaiji|piscine|maillot de bain)\b/i],
    ['football', /\b(football|soccer|kipsta|crampons)\b/i],
    ['fitness', /\b(fitness|domyos|musculation|haltère|yoga|cardio)\b/i],
    ['raquette', /\b(tennis|padel|badminton|squash|artengo|perfly|raquette)\b/i],
    ['neige', /\b(ski|snow|wedze|snowshoe|neige|firstheat)\b/i],
    ['running', /\b(run|running|kiprun|kalenji)\b/i],
    ['camping', /\b(tent|tente|camp|camping|cookset|popote|pillow|sleeping|mattress|matelas|shelter)\b/i],
    ['voyage', /\b(travel|voyage)\b/i],
    ['montagne', /\b(simond|mt\d{3}|trek|backpacking|merino|mérinos|down|puffer|doudoune|alpin)\b/i],
    ['randonnee', /\b(hiking|randonnée|quechua|forclaz|nh\d{2,3}|mh\d{3}|arpenaz|pole)\b/i]
  ];
  const BY_CATEGORY = { 'Vélo': 'velo', 'Cyclisme': 'velo', 'Camping': 'camping', 'Randonnée': 'randonnee', 'Chaussures': 'randonnee', 'Sac': 'randonnee', 'Veste': 'montagne', 'Vêtement': 'randonnee', 'Accessoire': 'randonnee', 'Chaussettes': 'running' };
  function universeOf(name = '', category = '', hint) {
    if (hint && U[hint]) return hint;
    for (const [u, re] of RULES) if (re.test(name)) return u;
    return BY_CATEGORY[category] || FALLBACK;
  }

  /* La couleur dominante d'une photo est-elle vraiment celle du produit ?
     On écarte les gris (fond, noir) et les teintes chair (mannequins). */
  function usableSkin(skin) {
    if (!skin || skin.neutral) return null;
    const skinTone = skin.h >= 5 && skin.h <= 40 && skin.l > .5 && skin.s < .7;
    if (skinTone || skin.s < .18) return null;
    return skin.hex;
  }
  const hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

  /**
   * Construit la palette d'un produit.
   * @param {object} src  { universe, color?: '#hex' fiable, skin?: {…}, seed?: string }
   * @returns {object}    { universe, dark, vars: { '--bg': …, … } }
   */
  function build(src = {}) {
    const key = U[src.universe] ? src.universe : FALLBACK;
    const u = U[key];
    const product = src.color || usableSkin(src.skin);
    // variation propre au produit : légère rotation de teinte des fonds
    const seed = hash(src.seed || key);
    const rot = ((seed % 13) - 6) * 1.2;
    const tint = c => { const [h, s, l] = rgb2hsl(hex2rgb(c)); return hsl2hex(h + rot, s, l); };

    let bg = tint(u.bg), bg2 = tint(u.bg2), surface = tint(u.surface), stage = u.stage;
    let accent2 = u.accent2;
    if (product) {
      // la couleur du produit colore les fonds par petites touches…
      bg = mix(bg, product, u.dark ? .06 : .07);
      bg2 = mix(bg2, product, u.dark ? .10 : .12);
      stage = mix(stage, product, .08);
      // …et devient la couleur secondaire si elle est assez présente
      const [, s] = rgb2hsl(hex2rgb(product));
      if (s > 22) accent2 = product;
    }
    const ink = ensure(u.ink, bg, 12);
    const muted = ensure(u.muted, bg, 4.8);
    // accent : fond des boutons. Texte posé dessus : blanc ou encre selon le contraste.
    let accent = u.accent;
    let onAccent = contrast('#ffffff', accent) >= contrast('#0b0b0d', accent) ? '#ffffff' : '#0b0b0d';
    if (contrast(onAccent, accent) < 4.5) accent = ensure(accent, onAccent, 4.5);
    const accentInk = ensure(accent, bg, 4.6);       // accent utilisé comme texte
    const accent2Ink = ensure(accent2, bg, 3.2);      // éléments graphiques (non textuels)
    const line = u.dark ? 'rgba(255,255,255,.12)' : 'rgba(10,12,20,.12)';

    /* ambiance : halos et voile, dont l'intensité est plafonnée pour que le
       texte posé dessus garde son contraste (encre 7:1, texte secondaire 4,5:1) */
    const A = AMB[key] || AMB[FALLBACK];
    const cap = (c, a) => {
      for (; a > .02; a *= .85) {
        const comp = mix(bg, c, a);
        if (contrast(ink, comp) >= 7 && contrast(muted, comp) >= 4.6 && contrast(accentInk, comp) >= 4.6) return +a.toFixed(3);
      }
      return 0;
    };
    const jx = ((seed >>> 4) % 9 - 4) * 1.6, jy = ((seed >>> 9) % 9 - 4) * 1.6;   // chaque produit déplace un peu sa lumière
    const c1 = A.warm ? mix(accent2, '#FFB15C', .55) : accent2;
    const c2 = u.dark ? accent : mix(accent, bg, .35);
    const atmo = {
      h1: { x: A.h1[0] + jx, y: A.h1[1] + jy, s: A.h1[2], c: c1, a: cap(c1, A.a1) },
      h2: { x: A.h2[0] - jx, y: A.h2[1] - jy, s: A.h2[2], c: c2, a: cap(c2, A.a2) },
      tint: { c: bg2, a: cap(bg2, .75), rot: A.rot },
      grain: A.grain, shade: A.shade
    };
    return {
      universe: key, dark: u.dark, label: u.label, mood: u.mood, motif: u.motif, atmo,
      vars: {
        '--bg': bg, '--bg-2': bg2, '--surface': surface, '--stage': stage,
        '--ink': ink, '--muted': muted, '--line': line,
        '--accent': accent, '--on-accent': onAccent, '--accent-ink': accentInk,
        '--accent-2': accent2Ink, '--product': product || accent2Ink,
        '--glow': mix(accent, bg, .35)
      }
    };
  }

  /* ---------------- interpolation OKLCH ---------------- */
  const lin = v => (v /= 255) <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4);
  const delin = v => 255 * (v <= .0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - .055);
  function toOklch(h) {
    const [r, g, b] = hex2rgb(h).map(lin);
    const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b);
    const m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b);
    const s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
    const L = .2104542553 * l + .793617785 * m - .0040720468 * s;
    const a = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s;
    const bb = .0259040371 * l + .7827717662 * m - .808675766 * s;
    return [L, Math.hypot(a, bb), Math.atan2(bb, a) * 180 / Math.PI];
  }
  function fromOklch(L, C, H) {
    const a = C * Math.cos(H * Math.PI / 180), b = C * Math.sin(H * Math.PI / 180);
    const l = (L + .3963377774 * a + .2158037573 * b) ** 3;
    const m = (L - .1055613458 * a - .0638541728 * b) ** 3;
    const s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
    return rgb2hex([4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s].map(v => delin(clamp(v, 0, 1))));
  }
  /** Prépare l'interpolation a → b : teinte par le plus court chemin ; une couleur grise prend la teinte de l'autre. */
  function lerper(a, b) {
    const A = toOklch(a), B = toOklch(b);
    let ha = A[2], hb = B[2];
    if (A[1] < .03) ha = hb; if (B[1] < .03) hb = ha;
    const dh = ((hb - ha + 540) % 360) - 180;
    return t => t >= 1 ? b : fromOklch(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, ha + dh * t);
  }
  /** Courbe de Bézier cubique (mêmes paramètres que cubic-bezier() en CSS). */
  function bezier(x1, y1, x2, y2) {
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    const X = t => ((ax * t + bx) * t + cx) * t, dX = t => (3 * ax * t + 2 * bx) * t + cx, Y = t => ((ay * t + by) * t + cy) * t;
    return x => {
      if (x <= 0) return 0; if (x >= 1) return 1;
      let t = x;
      for (let i = 0; i < 8; i++) { const d = dX(t); if (Math.abs(d) < 1e-6) break; t = clamp(t - (X(t) - x) / d, 0, 1); }
      return Y(t);
    };
  }

  /** Corrige `c` pour qu'il atteigne `min` de contraste sur TOUS les fonds donnés (images intermédiaires de la mue). */
  function guard(c, bgs, min) {
    const ok = x => bgs.every(b => contrast(x, b) >= min);
    if (ok(c)) return c;
    const [h, s, l] = rgb2hsl(hex2rgb(c));
    const avg = bgs.reduce((a, b) => a + lum(b), 0) / bgs.length;
    for (const dir of avg < .18 ? [1, -1] : [-1, 1]) {
      for (let i = 1; i <= 50; i++) { const x = hsl2hex(h, s, l + dir * i * 2); if (ok(x)) return x; }
    }
    // dernier recours : blanc ou noir, celui qui garde le meilleur contraste minimal (toujours ≥ 4,58:1 sur un seul fond)
    const worst = x => Math.min(...bgs.map(b => contrast(x, b)));
    return worst('#ffffff') >= worst('#000000') ? '#ffffff' : '#000000';
  }

  /* ---------------- ambiance (calque fixe derrière la page) ----------------
     Trois calques réutilisés : le nouveau apparaît en fondu (opacité seule,
     aucun repeint pendant la mue), les autres s'effacent. */
  const root = document.documentElement;
  const still = () => root.classList.contains('a-still') || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rgba = (h, a) => { const [r, g, b] = hex2rgb(h); return `rgba(${r},${g},${b},${a})`; };
  let atmoEl = null, layers = [];
  function atmoLayers() {
    if (atmoEl) return layers;
    atmoEl = document.createElement('div');
    atmoEl.className = 'atmo'; atmoEl.setAttribute('aria-hidden', 'true');
    atmoEl.innerHTML = '<div class="atmo-l"><i class="atmo-t"></i><i class="atmo-h"></i><i class="atmo-h"></i><i class="atmo-n"></i></div>'.repeat(3);
    document.body.prepend(atmoEl);
    layers = [...atmoEl.children].map(el => ({ el, o: 0, a: null }));
    return layers;
  }
  function paintLayer(L, a) {
    const [t, h1, h2, n] = L.el.children;
    t.style.background = `linear-gradient(${a.tint.rot}deg, transparent 30%, ${rgba(a.tint.c, a.tint.a)} 100%)`;
    [[h1, a.h1], [h2, a.h2]].forEach(([el, h]) => {
      const size = Math.round(h.s * 100);
      el.style.cssText = `left:${h.x}vw;top:${h.y}vh;width:${size}vmax;height:${size}vmax;background:radial-gradient(closest-side, ${rgba(h.c, h.a)}, ${rgba(h.c, h.a * .45)} 45%, ${rgba(h.c, 0)})`;
    });
    n.style.opacity = a.grain;
    L.a = a;
  }

  /* ---------------- application ----------------
     apply(source, { duration }) : la page passe de la palette affichée à la
     nouvelle, image par image. Chaque image est contrôlée : encre, texte
     secondaire et accents gardent 4,5:1 minimum sur le fond ET sur les halos,
     y compris au milieu d'un passage sombre → clair. Une nouvelle mue reprend
     depuis les couleurs affichées : aucune saccade si l'on change d'avis. */
  const KEYS = ['--bg', '--bg-2', '--surface', '--stage', '--ink', '--muted', '--accent', '--on-accent', '--accent-ink', '--accent-2', '--product', '--glow'];
  const EASE = bezier(.65, .05, .36, 1);       // couleurs : entrée et sortie douces, sans palier
  const EASE_IN = bezier(.22, 1, .36, 1);      // calque d'ambiance entrant
  let current = null, shown = null, shownShade = .5, raf = 0;

  function paint(vars, tone, shade) {
    for (const k of KEYS) root.style.setProperty(k, vars[k]);
    root.style.setProperty('--shade', `rgba(6,8,16,${shade.toFixed(3)})`);
    if (root.dataset.tone !== tone) root.dataset.tone = tone;
  }
  function apply(src, opts = {}) {
    const t = build(src);
    const L = atmoLayers();
    cancelAnimationFrame(raf);
    root.dataset.universe = t.universe;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = t.vars['--bg'];
    current = t;

    // calque d'ambiance : le moins visible reçoit la nouvelle lumière
    const inc = L.reduce((a, b) => (b.o < a.o ? b : a));
    paintLayer(inc, t.atmo);
    const o0 = L.map(x => x.o);

    const dur = !shown ? 0 : still() ? 200 : (opts.duration ?? 600);
    const tone = t.dark ? 'dark' : 'light';
    if (!dur) {
      shown = { ...t.vars }; shownShade = t.atmo.shade;
      L.forEach(x => { x.o = x === inc ? 1 : 0; x.el.style.opacity = x.o; });
      paint(shown, tone, shownShade);
      return t;
    }

    const from = { ...shown }, fromShade = shownShade;
    const lp = {}; for (const k of KEYS) lp[k] = lerper(from[k], t.vars[k]);
    const t0 = performance.now();
    let lastWrite = 0;
    const frame = now => {
      const p = Math.min(1, (now - t0) / dur), e = EASE(p);
      /* Une nouvelle palette impose de recalculer le style de toute la page :
         on l'écrit une image sur deux (≈ 30 Hz, pas de couleur invisibles à
         l'œil). L'image libérée reste au mouvement 3D du produit, qui tourne
         sur le compositeur à 60 images/s. */
      if (p < 1 && now - lastWrite < 30) { raf = requestAnimationFrame(frame); return; }
      lastWrite = now;
      // ambiance : l'ancienne lumière s'éteint vite, la nouvelle monte ensuite
      L.forEach((x, i) => {
        x.o = x === inc ? o0[i] + (1 - o0[i]) * EASE_IN(clamp((p - .2) / .8, 0, 1)) : o0[i] * (1 - EASE_IN(clamp(p / .55, 0, 1)));
        x.el.style.opacity = x.o.toFixed(3);
      });
      const v = {}; for (const k of KEYS) v[k] = lp[k](e);
      if (p < 1) {
        // 1. les textes d'abord : encre, texte secondaire et accent restent lisibles sur le fond de cette image
        const bg = v['--bg'];
        v['--ink'] = guard(v['--ink'], [bg], 7);
        v['--muted'] = guard(v['--muted'], [bg], 4.6);
        v['--accent-ink'] = guard(v['--accent-ink'], [bg], 4.6);
        const w = contrast('#ffffff', v['--accent']), d = contrast('#0b0b0d', v['--accent']);
        v['--on-accent'] = w >= d ? '#ffffff' : '#0b0b0d';
        v['--accent'] = guard(v['--accent'], [v['--on-accent']], 4.6);
        // 2. puis la lumière : chaque calque d'ambiance est plafonné pour que ces textes gardent 4,5:1 sur ses halos.
        //    (un halo clair sous un texte clair, au milieu d'un passage sombre → clair, s'efface le temps de la mue)
        const texts = [v['--ink'], v['--muted'], v['--accent-ink']];
        const readable = (x, o) => [x.a.h1, x.a.h2, x.a.tint].every(h => !h.a || texts.every(c => contrast(c, mix(bg, h.c, h.a * o)) >= 4.6));
        L.forEach(x => {
          if (!x.a || x.o < .01) return;
          let o = x.o;
          while (o > .01 && !readable(x, o)) o *= .8;
          x.o = o > .01 ? o : 0;
          x.el.style.opacity = x.o.toFixed(3);
        });
      }
      shown = v; shownShade = fromShade + (t.atmo.shade - fromShade) * e;
      paint(v, p < 1 ? (lum(v['--bg']) < .18 ? 'dark' : 'light') : tone, shownShade);
      if (p < 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return t;
  }

  window.Theme = { U, AMB, ORDER, build, apply, universeOf, contrast, mix, hash, bezier, get current() { return current; } };
})();
