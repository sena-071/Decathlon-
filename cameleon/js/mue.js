/* ==========================================================================
   CAMÉLÉON — entrée des produits
   Une bibliothèque d'entrées, chacune avec sa propre écriture (profondeur,
   masque, chute, lumière…), regroupées en familles qui correspondent à la
   personnalité de chaque univers sportif.

   - Le choix est déterministe : univers + identifiant du produit donnent
     toujours la même signature.
   - Anti-répétition : si l'entrée tirée est celle du produit précédent, on
     prend la suivante dans la famille.
   - Titre, prix, bouton et caractéristiques suivent en cascade, dans un
     style accordé à l'entrée principale.
   - Web Animations API uniquement ; seuls transform, opacity, filter et
     clip-path sont animés. Une nouvelle navigation interrompt proprement
     l'entrée en cours (cancel), sans état bloqué.
   ========================================================================== */
(function () {
  const T = window.Theme, FX = window.FX;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* courbes d'accélération (aucun linear, aucun ease par défaut) */
  const C = {
    out: 'cubic-bezier(.22, 1, .36, 1)',      // --ease-smooth-out (transitions.dev)
    expo: 'cubic-bezier(.16, 1, .3, 1)',
    io: 'cubic-bezier(.65, 0, .35, 1)',
    swift: 'cubic-bezier(.77, 0, .18, 1)',
    soft: 'cubic-bezier(.33, 0, .15, 1)',
    sine: 'cubic-bezier(.37, 0, .63, 1)',
    fall: 'cubic-bezier(.55, 0, 1, .45)',
    lift: 'cubic-bezier(0, .55, .45, 1)',
    snap: 'cubic-bezier(.2, .9, .3, 1)',
    bounce: 'cubic-bezier(.34, 1.36, .64, 1)', // --ease-bounce (transitions.dev)
    crystal: 'cubic-bezier(.25, 1, .5, 1)'
  };
  const BR = 'brightness(1.045)';            // filtre de repos des photos (css/app.css)
  const MOOD = 'translateX(-50%)';           // position de repos du mot d'ambiance
  const hex = r => 'polygon(' + [0, 1, 2, 3, 4, 5].map(i => { const a = Math.PI / 3 * i - Math.PI / 2; return `${(50 + r * Math.cos(a)).toFixed(2)}% ${(50 + r * Math.sin(a)).toFixed(2)}%`; }).join(', ') + ')';

  /* ======================================================================
     BIBLIOTHÈQUE
     Chaque entrée reçoit la scène { stage, zoom, img, mood, motif, shadow,
     sheen } et une fonction add(élément, images clés, options).
     sec : style de la cascade secondaire ; lead : décalage avant la cascade.
     ====================================================================== */
  /* Toutes les entrées sont en 3D : chaque image clé porte la même chaîne de
     fonctions (perspective, translate3d, rotations, échelle) pour que le
     navigateur interpole proprement, sans recalcul de matrice ambigu. */
  const P = 'perspective(1100px)';
  const t3 = (x = '0px', y = '0px', z = '0px', rx = 0, ry = 0, rz = 0, sc = 1) => `${P} translate3d(${x}, ${y}, ${z}) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg) scale(${sc})`;
  const REST = t3();

  const LIB = {
    /* 1. rotation 3D sur l'axe Y, avec perspective */
    orbit: {
      label: 'Rotation 3D sur l\'axe Y', sec: ['slide', 1], lead: 240,
      play(s, add) {
        add(s.img, [{ opacity: 0, transform: t3('0px', '0px', '-160px', 0, -82, 0, .9) }, { opacity: 1, offset: .4 }, { opacity: 1, transform: REST }], { duration: 1000, easing: C.expo });
        add(s.shadow, [{ opacity: 0, transform: 'scaleX(.2)' }, { opacity: 1, transform: 'scaleX(1)' }], { duration: 900, easing: C.expo, delay: 100 });
        add(s.mood, [{ opacity: 0, transform: `${MOOD} ${P} rotateY(30deg)` }, { opacity: 1, transform: `${MOOD} ${P} rotateY(0deg)` }], { duration: 900, easing: C.out });
      }
    },
    /* 2. bascule depuis la profondeur : translateZ et flou qui se dissipe */
    depth: {
      label: 'Bascule depuis la profondeur', sec: ['soft'], lead: 300,
      play(s, add) {
        add(s.img, [{ opacity: 0, transform: t3('0px', '-4%', '-560px', 24, 0, 0), filter: `${BR} blur(8px)` }, { opacity: 1, offset: .5 }, { opacity: 1, transform: REST, filter: `${BR} blur(0px)` }], { duration: 1050, easing: C.out });
        add(s.motif, [{ opacity: 0, transform: `${P} translate3d(0, 0, 160px)` }, { transform: `${P} translate3d(0, 0, 0px)` }], { duration: 1100, easing: C.out });
        add(s.shadow, [{ opacity: 0, transform: 'scale(.55)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 1000, easing: C.out, delay: 80 });
      }
    },
    /* 3. zoom cinématique lent avec léger recadrage : travelling avant de caméra */
    cinema: {
      label: 'Travelling cinématique', sec: ['soft'], lead: 360,
      play(s, add) {
        const r = getComputedStyle(s.stage).borderRadius || '0px';
        add(s.stage, [{ clipPath: `inset(7% 5% 7% 5% round ${r})` }, { clipPath: `inset(0% 0% 0% 0% round ${r})` }], { duration: 1200, easing: C.soft });
        add(s.img, [{ opacity: 0, transform: t3('3%', '-2.5%', '260px', 0, -10, 0) }, { opacity: 1, offset: .4 }, { opacity: 1, transform: REST }], { duration: 1250, easing: C.soft });
        add(s.mood, [{ opacity: 0, transform: `${MOOD} ${P} translate3d(0, 0, 120px)` }, { opacity: 1, transform: `${MOOD} ${P} translate3d(0, 0, 0px)` }], { duration: 1250, easing: C.soft });
      }
    },
    /* 4. glissement en diagonale, parallaxe produit / ombre / fond sur trois profondeurs */
    diagonal: {
      label: 'Diagonale en parallaxe', sec: ['diag'], lead: 220,
      play(s, add) {
        add(s.img, [{ opacity: 0, transform: t3('-22%', '16%', '120px', -12, 28, 0) }, { opacity: 1, offset: .5 }, { opacity: 1, transform: REST }], { duration: 950, easing: C.expo });
        add(s.shadow, [{ opacity: 0, transform: 'translate3d(-9%, 0, 0) scaleX(.7)' }, { opacity: 1, transform: 'translate3d(0, 0, 0) scaleX(1)' }], { duration: 950, easing: C.expo });
        add(s.mood, [{ opacity: 0, transform: 'translate(-40%, -14%)' }, { opacity: 1, transform: 'translate(-50%, 0%)' }], { duration: 1000, easing: C.expo });
        add(s.motif, [{ transform: `${P} translate3d(6%, -6%, -120px)` }, { transform: `${P} translate3d(0%, 0%, 0px)` }], { duration: 1100, easing: C.expo });
      }
    },
    /* 5. révélation par masque circulaire, le produit avance vers l'œil */
    iris: {
      label: 'Masque circulaire', sec: ['rise'], lead: 280,
      play(s, add) {
        add(s.zoom, [{ clipPath: 'circle(0% at 50% 56%)' }, { clipPath: 'circle(75% at 50% 50%)' }], { duration: 950, easing: C.io });
        add(s.img, [{ transform: t3('0px', '0px', '-220px', 14, 0, 0) }, { transform: REST }], { duration: 1100, easing: C.out });
        add(s.mood, [{ opacity: 0 }, { opacity: 1 }], { duration: 600, easing: C.out, delay: 260 });
        add(s.shadow, [{ opacity: 0 }, { opacity: 1 }], { duration: 600, easing: C.out, delay: 320 });
      }
    },
    /* 6. volet : le produit pivote sur sa charnière gauche, comme une porte */
    shutter: {
      label: 'Volet sur charnière', sec: ['slide', -1], lead: 220,
      play(s, add) {
        add(s.img, [{ transformOrigin: '0% 50%', opacity: 0, transform: t3('0px', '0px', '0px', 0, 88, 0) }, { opacity: 1, offset: .3 }, { transformOrigin: '0% 50%', opacity: 1, transform: REST }], { duration: 880, easing: C.swift });
        add(s.mood, [{ clipPath: 'inset(0% 100% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)' }], { duration: 820, easing: C.swift, delay: 80 });
        add(s.shadow, [{ transformOrigin: '0% 50%', transform: 'scaleX(0)' }, { transformOrigin: '0% 50%', transform: 'scaleX(1)' }], { duration: 880, easing: C.swift });
      }
    },
    /* 7. chute avec rebond amorti : le produit bascule en tombant puis se stabilise */
    drop: {
      label: 'Chute et rebond amorti', sec: ['pop'], lead: 440,
      play(s, add) {
        add(s.img, [
          { transform: t3('0px', '-62%', '80px', 38, 0, -6), easing: C.fall },
          { transform: t3('0px', '0%', '0px', -6, 0, 1, 1.02), offset: .42, easing: C.lift },
          { transform: t3('0px', '-8%', '20px', 8, 0, -1), offset: .6, easing: C.fall },
          { transform: t3('0px', '0%', '0px', -2, 0, 0, 1.005), offset: .76, easing: C.lift },
          { transform: t3('0px', '-2%', '0px', 2, 0, 0), offset: .87, easing: C.fall },
          { transform: REST }
        ], { duration: 1050 });
        add(s.img, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: C.out });
        add(s.shadow, [
          { opacity: .15, transform: 'scale(.35)', easing: C.fall },
          { opacity: 1, transform: 'scale(1.06)', offset: .42, easing: C.lift },
          { opacity: .7, transform: 'scale(.86)', offset: .6, easing: C.fall },
          { opacity: 1, transform: 'scale(1)', offset: .76, easing: C.lift },
          { opacity: .9, transform: 'scale(.97)', offset: .87, easing: C.fall },
          { opacity: 1, transform: 'scale(1)' }
        ], { duration: 1050 });
        add(s.mood, [{ opacity: 0, transform: `${MOOD} translateY(-12%)` }, { opacity: 1, transform: `${MOOD} translateY(0%)` }], { duration: 700, easing: C.out, delay: 380 });
      }
    },
    /* 8. balayage de lumière : le produit pivote vers la lumière au moment où il se pose */
    sheen: {
      label: 'Balayage de lumière', sec: ['rise'], lead: 260,
      play(s, add) {
        add(s.img, [{ opacity: 0, transform: t3('0px', '24px', '-60px', 0, -24, 0) }, { opacity: 1, offset: .5 }, { opacity: 1, transform: REST }], { duration: 800, easing: C.out });
        add(s.shadow, [{ opacity: 0, transform: 'scaleX(.8)' }, { opacity: 1, transform: 'scaleX(1)' }], { duration: 700, easing: C.out });
        add(s.sheen, [{ opacity: 0, transform: 'translate3d(-110%, 0, 0)' }, { opacity: 1, offset: .3 }, { opacity: 1, offset: .7 }, { opacity: 0, transform: 'translate3d(110%, 0, 0)' }], { duration: 760, easing: C.io, delay: 420 });
      }
    },
    /* 9. découpe en plans superposés à trois profondeurs, qui se rejoignent */
    planes: {
      label: 'Plans en profondeur', sec: ['alt'], lead: 280,
      play(s, add, track) {
        const bands = ['inset(0% 0% 66.6% 0%)', 'inset(33.3% 0% 33.3% 0%)', 'inset(66.6% 0% 0% 0%)'];
        const depth = ['-320px', '180px', '-140px'];
        const clones = bands.map((clip, i) => {
          const c = s.img.cloneNode(); c.removeAttribute('id'); c.removeAttribute('srcset'); c.removeAttribute('fetchpriority');
          c.alt = ''; c.className = 'plane'; c.style.clipPath = clip; c.setAttribute('aria-hidden', 'true');
          s.zoom.insertBefore(c, s.img.nextSibling);
          add(c, [{ opacity: 0, transform: t3(`${i % 2 ? 16 : -16}%`, `${(i - 1) * 4}%`, depth[i], 0, i % 2 ? -18 : 18, 0) }, { opacity: 1, offset: .45 }, { opacity: 1, transform: REST }], { duration: 840, easing: C.expo, delay: i * 70 });
          return c;
        });
        track(clones);
        // le vrai produit prend le relais quand les plans se sont rejoints
        const real = add(s.img, [{ opacity: 0 }, { opacity: 0, offset: .99 }, { opacity: 1 }], { duration: 1000, easing: C.out });
        if (real) real.finished.then(() => clones.forEach(c => c.remove()), () => {});
        add(s.mood, [{ opacity: 0, transform: `${MOOD} translateY(10%)` }, { opacity: 1, transform: `${MOOD} translateY(0%)` }], { duration: 800, easing: C.expo, delay: 140 });
      }
    },
    /* 10. ondulation : le produit flotte et tangue sur l'axe X, comme porté par l'eau */
    wave: {
      label: 'Ondulation', sec: ['wave'], lead: 300,
      play(s, add) {
        add(s.img, [
          { transform: t3('0px', '40px', '-80px', 26, 0, 0), easing: C.sine },
          { transform: t3('0px', '-10px', '10px', -9, 0, 0), offset: .38, easing: C.sine },
          { transform: t3('0px', '4px', '0px', 3, 0, 0), offset: .66, easing: C.sine },
          { transform: REST }
        ], { duration: 1150 });
        add(s.img, [{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: C.out });
        add(s.mood, [{ opacity: 0, transform: `${MOOD} translateY(18%)` }, { opacity: 1, transform: `${MOOD} translateY(0%)` }], { duration: 1200, easing: C.sine });
        add(s.motif, [{ transform: 'translate3d(-5%, 0, 0)' }, { transform: 'translate3d(0, 0, 0)' }], { duration: 1300, easing: C.sine });
        add(s.shadow, [{ opacity: 0, transform: 'scaleX(.6)', easing: C.sine }, { opacity: 1, transform: 'scaleX(1.08)', offset: .38, easing: C.sine }, { transform: 'scaleX(.97)', offset: .66, easing: C.sine }, { transform: 'scaleX(1)' }], { duration: 1150 });
      }
    },
    /* 11. départ lancé : le produit arrive de profil (rotateY) et se tourne vers nous, en deux temps */
    sprint: {
      label: 'Départ lancé', sec: ['slide', -1], lead: 190,
      play(s, add) {
        add(s.img, [
          { opacity: 0, transform: t3('-42%', '0px', '-120px', 0, 55, 0), easing: C.snap },
          { opacity: 1, transform: t3('4%', '0px', '20px', 0, -8, 0), offset: .5, easing: C.snap },
          { transform: t3('-1.2%', '0px', '0px', 0, 2, 0), offset: .72, easing: C.snap },
          { transform: REST }
        ], { duration: 800 });
        add(s.mood, [{ opacity: 0, transform: 'translateX(-75%)' }, { opacity: 1, transform: MOOD }], { duration: 600, easing: C.expo });
        add(s.shadow, [{ opacity: 0, transform: 'translate3d(-20%, 0, 0) scaleX(2)' }, { opacity: 1, transform: 'translate3d(0, 0, 0) scaleX(1)' }], { duration: 700, easing: C.expo });
      }
    },
    /* 12. traînée de vitesse : arrive de la droite en virage, incliné comme dans une courbe */
    streak: {
      label: 'Virage à pleine vitesse', sec: ['slide', 1], lead: 210,
      play(s, add) {
        add(s.img, [{ opacity: 0, transform: t3('48%', '0px', '-200px', 0, -48, 4) }, { opacity: 1, offset: .35 }, { opacity: 1, transform: REST }], { duration: 880, easing: C.expo });
        add(s.motif, [{ opacity: 0, transform: 'translate3d(-18%, 0, 0)' }, { transform: 'translate3d(0, 0, 0)' }], { duration: 1000, easing: C.expo });
        add(s.mood, [{ opacity: 0, transform: 'translateX(-30%)' }, { opacity: 1, transform: MOOD }], { duration: 900, easing: C.expo });
        add(s.shadow, [{ opacity: 0, transform: 'translate3d(30%, 0, 0) scaleX(1.6)' }, { opacity: 1, transform: 'translate3d(0, 0, 0) scaleX(1)' }], { duration: 900, easing: C.expo, delay: 60 });
      }
    },
    /* 13. cristallisation : facettes, flou qui se dissipe, légère rotation de cristal */
    crystal: {
      label: 'Cristallisation', sec: ['soft'], lead: 340,
      play(s, add) {
        add(s.img, [{ opacity: 0, clipPath: hex(2), filter: `${BR} blur(10px)`, transform: t3('0px', '0px', '-180px', 10, -14, -8) }, { opacity: 1, offset: .3 }, { opacity: 1, clipPath: hex(95), filter: `${BR} blur(0px)`, transform: REST }], { duration: 1150, easing: C.crystal });
        add(s.motif, [{ opacity: 0, transform: 'scale(.94)' }, { transform: 'scale(1)' }], { duration: 1200, easing: C.crystal });
        add(s.mood, [{ opacity: 0 }, { opacity: 1 }], { duration: 900, easing: C.out, delay: 200 });
        add(s.shadow, [{ opacity: 0 }, { opacity: 1 }], { duration: 800, easing: C.out, delay: 300 });
      }
    },
    /* 14. lumière chaude : le produit se tourne lentement vers un halo doré */
    ember: {
      label: 'Lumière chaude', sec: ['warm'], lead: 320,
      play(s, add) {
        add(s.img, [{ opacity: 0, transform: t3('0px', '16px', '-90px', 0, 22, 0), filter: 'brightness(1.7) saturate(.55) sepia(.35)' }, { opacity: 1, offset: .4 }, { opacity: 1, transform: REST, filter: `${BR} saturate(1) sepia(0)` }], { duration: 1150, easing: C.out });
        s.sheen.classList.add('warm');
        add(s.sheen, [{ opacity: 0, transform: 'translate3d(-110%, 30%, 0)' }, { opacity: 1, offset: .35 }, { opacity: 1, offset: .65 }, { opacity: 0, transform: 'translate3d(110%, -30%, 0)' }], { duration: 950, easing: C.io, delay: 260 });
        add(s.shadow, [{ opacity: 0, transform: 'scaleX(.7)' }, { opacity: 1, transform: 'scaleX(1)' }], { duration: 1000, easing: C.out, delay: 150 });
        add(s.mood, [{ opacity: 0 }, { opacity: 1 }], { duration: 1000, easing: C.out, delay: 120 });
      }
    },
    /* 15. ascension : basculé vers l'arrière, le produit se redresse en montant, le décor suit plus lentement */
    rise: {
      label: 'Ascension', sec: ['rise'], lead: 280,
      play(s, add) {
        add(s.img, [{ transformOrigin: '50% 100%', clipPath: 'inset(100% 0% 0% 0%)', transform: t3('0px', '24%', '-60px', -38, 0, 0) }, { transformOrigin: '50% 100%', clipPath: 'inset(0% 0% 0% 0%)', transform: REST }], { duration: 1000, easing: 'cubic-bezier(.2, .9, .25, 1)' });
        add(s.mood, [{ opacity: 0, transform: `${MOOD} translateY(40%)` }, { opacity: 1, transform: `${MOOD} translateY(0%)` }], { duration: 1200, easing: C.out });
        add(s.motif, [{ transform: `${P} translate3d(0, 14%, -100px)` }, { transform: `${P} translate3d(0, 0%, 0px)` }], { duration: 1200, easing: C.out });
        add(s.shadow, [{ opacity: 0, transform: 'scaleX(.3)' }, { opacity: 1, transform: 'scaleX(1)' }], { duration: 900, easing: C.out, delay: 200 });
      }
    }
  };

  /* familles par univers : la personnalité du sport */
  const FAMILY = {
    velo:      ['streak', 'diagonal', 'shutter', 'orbit'],   // vitesse, mouvement latéral
    running:   ['sprint', 'drop', 'planes'],                 // énergie, rythme
    randonnee: ['rise', 'depth', 'cinema'],                  // montée, profondeur, paysage
    montagne:  ['rise', 'depth', 'orbit'],                   // montée, profondeur
    neige:     ['crystal', 'depth', 'iris'],                 // douceur, flou, cristallisation
    natation:  ['wave', 'iris', 'depth'],                    // ondulation, fluidité
    camping:   ['ember', 'sheen', 'cinema'],                 // lumière chaude, soirée
    voyage:    ['cinema', 'diagonal', 'planes'],             // horizon, déplacement
    raquette:  ['drop', 'orbit', 'sprint'],                  // frappe, rebond, rotation
    fitness:   ['planes', 'drop', 'shutter'],                // découpe, impact
    football:  ['sprint', 'orbit', 'drop'],                  // accélération, frappe
    sport:     ['iris', 'sheen', 'depth'],
    maison:    ['orbit', 'cinema', 'iris']
  };

  /* ---------------- cascade secondaire ---------------- */
  function secondary(kind, dir = 1) {
    const sl = (x, y) => `translate3d(${x}, ${y}, 0)`;
    switch (kind) {
      case 'slide': return { el: [{ opacity: 0, transform: sl(dir * 12 + 'px', '0px') }, { opacity: 1, transform: sl('0px', '0px') }], word: [{ opacity: 0, transform: sl(dir * 40 + '%', '0%') }, { opacity: 1, transform: sl('0%', '0%') }], easing: C.expo };
      case 'diag': return { el: [{ opacity: 0, transform: sl('-12px', '12px') }, { opacity: 1, transform: sl('0px', '0px') }], word: [{ opacity: 0, transform: sl('-20%', '60%') }, { opacity: 1, transform: sl('0%', '0%') }], easing: C.expo };
      case 'soft': return { el: [{ opacity: 0, filter: 'blur(3px)', transform: 'scale(.98)' }, { opacity: 1, filter: 'blur(0px)', transform: 'scale(1)' }], word: [{ opacity: 0, filter: 'blur(3px)' }, { opacity: 1, filter: 'blur(0px)' }], easing: C.out };
      case 'pop': return { el: [{ opacity: 0, transform: 'translate3d(0, 8px, 0) scale(.96)' }, { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' }], word: [{ opacity: 0, transform: 'perspective(600px) translate3d(0, 60%, 0) rotateX(-75deg)' }, { opacity: 1, transform: 'perspective(600px) translate3d(0, 0%, 0) rotateX(0deg)' }], easing: C.bounce };
      case 'wave': return { el: [{ opacity: 0, transform: 'translate3d(0, 12px, 0) skewY(3deg)' }, { opacity: 1, transform: 'translate3d(0, 0, 0) skewY(0deg)' }], word: [{ opacity: 0, transform: 'translate3d(0, 105%, 0) skewY(6deg)' }, { opacity: 1, transform: 'translate3d(0, 0%, 0) skewY(0deg)' }], easing: C.sine };
      case 'warm': return { el: [{ opacity: 0, transform: sl('0px', '12px'), filter: 'blur(3px)' }, { opacity: 1, transform: sl('0px', '0px'), filter: 'blur(0px)' }], word: [{ opacity: 0, transform: sl('0%', '105%') }, { opacity: 1, transform: sl('0%', '0%') }], easing: C.soft };
      case 'alt': return { alt: true, el: null, word: [{ opacity: 0, transform: sl('0%', '105%') }, { opacity: 1, transform: sl('0%', '0%') }], easing: C.expo };
      default: // rise : texte qui monte en se précisant (texts reveal de transitions.dev : 12 px, flou 3 px)
        return { el: [{ opacity: 0, transform: sl('0px', '12px'), filter: 'blur(3px)' }, { opacity: 1, transform: sl('0px', '0px'), filter: 'blur(0px)' }], word: [{ opacity: 0, transform: 'perspective(600px) translate3d(0, 60%, 0) rotateX(-75deg)' }, { opacity: 1, transform: 'perspective(600px) translate3d(0, 0%, 0) rotateX(0deg)' }], easing: C.out };
    }
  }

  /* ======================================================================
     ORCHESTRATION
     ====================================================================== */
  let running = [], extras = [], last = null, exitAnim = null;

  /** Signature d'un produit : univers + identifiant → entrée, puis anti-répétition. */
  function pick(vm, previous = last) {
    const fam = FAMILY[vm.universe] || FAMILY.sport;
    const i = T.hash(vm.universe + ':' + vm.key) % fam.length;
    let name = fam[i];
    if (name === previous) name = fam[(i + 1) % fam.length];
    return name;
  }

  /** Interrompt l'entrée en cours : chaque élément retrouve son état de repos, les plans clonés disparaissent. */
  function cancel() {
    running.forEach(a => a.cancel());
    running = [];
    extras.forEach(c => c.remove());
    extras = [];
    $$('.p-sheen.warm').forEach(s => s.classList.remove('warm'));
  }
  /** Annule le fondu de sortie (le nouveau contenu est en place). */
  function settle() { if (exitAnim) { exitAnim.cancel(); exitAnim = null; } }

  /** Sortie de la page affichée : un fondu court et discret, sans mouvement. */
  function exit(view) {
    if (exitAnim) return exitAnim.finished.then(() => {}, () => {});
    if (FX.still() || !view.firstElementChild || typeof view.animate !== 'function') return Promise.resolve();
    exitAnim = view.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, easing: C.out, fill: 'forwards' });
    return exitAnim.finished.then(() => {}, () => {});
  }

  /** Joue l'entrée du produit affiché dans `view`. Renvoie le nom de l'entrée. */
  function play(view, vm) {
    cancel(); settle();
    const hero = $('.p-hero', view);
    if (!hero || !vm) return null;
    if (FX.still() || typeof hero.animate !== 'function') { view.dataset.entrance = 'none'; return null; }
    const name = pick(vm);
    last = name;
    view.dataset.entrance = name;
    const def = LIB[name];
    const s = { stage: $('.p-stage', hero), zoom: $('.p-zoom', hero), img: $('#heroImg', hero), mood: $('.p-mood', hero), motif: $('.p-stage .motif', hero), shadow: $('.p-shadow', hero), sheen: $('.p-sheen', hero) };
    const add = (el, kf, opt) => {
      if (!el) return null;
      const a = el.animate(kf, { fill: 'backwards', ...opt });
      running.push(a);
      return a;
    };

    // fond de scène : apparaît avec le produit
    add(s.stage, [{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 600, easing: C.out });
    if (s.img) def.play(s, add, list => extras.push(...list));

    // cascade : fil d'Ariane, sur-titre, titre (mot à mot), avis, accroche, prix, choix, bouton, garanties, vignettes
    const sec = secondary(def.sec[0], def.sec[1]);
    // jetons transitions.dev : texte 500 ms, décalage 40 ms, cascade plafonnée à 7 pas (≤ 280 ms)
    const dur = 500, step = 40, MAXSTEP = 7;
    const items = $$('[data-enter]:not([data-enter="stage"])', hero)
      .map(el => ({ el, d: parseFloat(el.style.getPropertyValue('--d')) || 0 }))
      .sort((a, b) => a.d - b.d);
    items.forEach(({ el, d }, i) => {
      // « plans » : les blocs arrivent alternativement de gauche et de droite
      const kf = sec.alt ? [{ opacity: 0, transform: `translate3d(${i % 2 ? 12 : -12}px, 0, 0)` }, { opacity: 1, transform: 'translate3d(0px, 0, 0)' }] : sec.el;
      add(el, kf, { duration: dur, easing: sec.easing, delay: def.lead + Math.min(d, MAXSTEP) * step });
    });
    $$('.p-title .w > span', hero).forEach((w, i) => add(w, sec.word, { duration: dur, easing: sec.easing, delay: def.lead + step * 1.5 + Math.min(i, 5) * step }));
    return name;
  }

  window.Mue = { LIB, FAMILY, pick, play, exit, cancel, settle, get last() { return last; } };
})();
