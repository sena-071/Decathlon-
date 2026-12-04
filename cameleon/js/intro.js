/* ==========================================================================
   CAMÉLÉON — animation d'ouverture
   DECATHLON tombe lettre par lettre (chute accélérée, impact écrasé,
   petit rebond), CAMÉLÉON apparaît, puis le rideau bleu se retire.
   Jouée une fois par session, jamais lors d'un changement de produit.
   Expose window.Intro.revealing : promesse résolue quand la page apparaît.
   ========================================================================== */
(function () {
  const el = document.getElementById('intro');
  let resolveReveal;
  const revealing = new Promise(r => (resolveReveal = r));
  window.Intro = { revealing };

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches ||
    (() => { try { return JSON.parse(localStorage.getItem('cameleon-a11y') || '{}').still; } catch { return false; } })();
  let seen = false;
  try { seen = sessionStorage.getItem('cameleon-intro') === '1'; } catch {}

  if (!el || seen || reduce || typeof el.animate !== 'function') {
    if (el) el.remove();
    document.documentElement.classList.remove('intro-pending');
    resolveReveal();
    return;
  }
  try { sessionStorage.setItem('cameleon-intro', '1'); } catch {}

  const letters = [...el.querySelectorAll('.intro-word span')];
  const sub = el.querySelector('.intro-sub');
  const rule = el.querySelector('.intro-rule');
  const word = el.querySelector('.intro-word');
  const anims = [];
  let finished = false;

  const FALL = 820, STAGGER = 72, START = 140;

  function play() {
    letters.forEach((l, i) => {
      anims.push(l.animate([
        { transform: 'translate3d(0,-120vh,0) scale(.96,1.14)', offset: 0, easing: 'cubic-bezier(.55,0,.95,.45)' },
        { transform: 'translate3d(0,0,0) scale(1.1,.84)', offset: .58, easing: 'cubic-bezier(.2,.75,.35,1)' },
        { transform: 'translate3d(0,-9%,0) scale(.97,1.04)', offset: .77, easing: 'cubic-bezier(.55,0,.75,.4)' },
        { transform: 'translate3d(0,0,0) scale(1.02,.985)', offset: .9, easing: 'ease-out' },
        { transform: 'translate3d(0,0,0) scale(1,1)', offset: 1 }
      ], { duration: FALL, delay: START + i * STAGGER, fill: 'both' }));
    });
    const landed = START + (letters.length - 1) * STAGGER + FALL * .58;
    anims.push(rule.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }],
      { duration: 520, delay: landed + 80, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'both' }));
    anims.push(sub.animate([
      { opacity: 0, transform: 'translateY(10px)', letterSpacing: '.62em' },
      { opacity: 1, transform: 'none', letterSpacing: '.38em' }
    ], { duration: 620, delay: landed + 200, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'both' }));
    setTimeout(exit, landed + 860);
  }

  function exit() {
    if (finished) return;
    finished = true;
    resolveReveal();
    document.documentElement.classList.remove('intro-pending');
    word.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(-6vh) scale(.94)', opacity: 0 }],
      { duration: 520, easing: 'cubic-bezier(.7,0,.3,1)', fill: 'forwards' });
    sub.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' });
    const out = el.animate([
      { clipPath: 'inset(0 0 0 0)' },
      { clipPath: 'inset(0 0 100% 0)' }
    ], { duration: 760, delay: 140, easing: 'cubic-bezier(.76,0,.24,1)', fill: 'forwards' });
    out.onfinish = () => el.remove();
  }

  // Passer l'intro : clic, touche ou toucher
  const skip = () => { anims.forEach(a => a.finish()); exit(); };
  el.addEventListener('pointerdown', skip, { once: true });
  addEventListener('keydown', skip, { once: true });

  // On attend la police d'affichage (au plus 450 ms) pour éviter un saut de glyphes
  const font = document.fonts && document.fonts.load ? document.fonts.load('900 100px "Archivo"') : Promise.resolve();
  Promise.race([font, new Promise(r => setTimeout(r, 450))]).then(play, play);
})();
