/* ==========================================================================
   CAMÉLÉON — fiche adaptée par l'IA (niveau 4 du défi)
   La fiche se réécrit selon le niveau (débutant / intermédiaire / expert) et
   l'usage choisi : L'essentiel · Bénéfices en pratique ou Fiche technique ·
   Avis pertinents. Le serveur produit les vues débutant et expert d'un coup ;
   la vue intermédiaire les combine (résumé technique, bénéfices expliqués,
   avis des deux classements) sans rien rédiger de plus. Changer de niveau est
   instantané ; changer d'usage recharge la lecture (mise en cache côté serveur).
   Le niveau peut aussi être estimé d'après la navigation (js/profil.js).
   Le niveau est partagé avec le conseiller (évènement « cameleon:level »).
   ========================================================================== */
(function () {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const get = (k, d, st = localStorage) => { try { return JSON.parse(st.getItem(k)) ?? d; } catch { return d; } };
  const set = (k, v, st = localStorage) => { try { st.setItem(k, JSON.stringify(v)); } catch {} };
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('a-still');
  const LV = [['debutant', 'Débutant'], ['intermediaire', 'Intermédiaire'], ['expert', 'Expert']];
  const LVNAME = { debutant: 'débutant', intermediaire: 'intermédiaire', expert: 'expert' };
  /** Vue serveur utilisée pour un niveau : l'intermédiaire lit le résumé expert. */
  const srv = l => (l === 'debutant' ? 'debutant' : 'expert');

  let level = get('cameleon-level', null);
  if (!LV.some(l => l[0] === level)) { const a = get('cameleon-ai-level', ''); level = LV.some(l => l[0] === a) ? a : 'debutant'; }
  const usages = get('cameleon-usage', {}, sessionStorage);       // usage choisi, par produit
  const cache = new Map();
  let vm = null, data = null, ctrl = null, root = null, io = null;

  /* ---------------- gabarit de la section ---------------- */
  function html(v) {
    return `
<section class="block lecture" id="lecture" aria-labelledby="lecT"><div class="wrap">
  <div class="lec-head reveal">
    <div>
      <p class="eyebrow">Fiche adaptée</p>
      <h2 class="h2" id="lecT">Lue pour <em>vous.</em></h2>
    </div>
    <div class="lec-ctl">
      <p class="lec-lv"><span>Fiche lue pour un</span> <b id="lecLvName">${LVNAME[level]}</b><small class="lec-auto" id="lecAuto" hidden> · estimé d'après votre navigation</small>
        <button type="button" class="link-btn" data-call-bot>Changer avec le conseiller</button></p>
      <label class="select lec-usage" hidden><span>Usage</span><select id="lecUsage"></select></label>
    </div>
  </div>
  <div class="lec-body" id="lecBody" aria-live="polite" aria-busy="true">${skeleton()}</div>
</div></section>`;
  }
  const skeleton = () => `<div class="lec-grid lec-skel" aria-hidden="true">${'<div class="lec-card"><i></i><i></i><i></i><i></i></div>'.repeat(3)}</div><p class="sr-only">Adaptation de la fiche en cours…</p>`;

  /* ---------------- rendu des trois blocs ---------------- */
  const usageLabel = () => { const u = (data.usages || []).find(x => x.id === data.usage); return u ? u.label : ''; };

  function essentiel() {
    const lim = data.limites || [];
    return `<article class="lec-card lec-ess">
      <h3>L'essentiel</h3>
      <p class="lec-lead">${esc(data.essentiel?.[srv(level)] || '')}</p>
      ${lim.length ? `<h4>À savoir</h4><ul class="lec-lim">${lim.map(l => `<li${l.usage && data.usage ? ' class="hot"' : ''}>${esc(l.texte)}${l.usage && data.usage ? `<small>Important pour ${esc(usageLabel().toLowerCase())}</small>` : ''}</li>`).join('')}</ul>` : ''}
    </article>`;
  }

  function benefices() {
    const b = data.benefices || [], t = data.termes || [];
    if (!b.length) return `<article class="lec-card"><h3>Bénéfices en pratique</h3><p class="lec-empty">Les données de ce produit ne détaillent pas ses caractéristiques : aucun bénéfice n'est avancé sans source.</p></article>`;
    return `<article class="lec-card lec-ben">
      <h3>Bénéfices en pratique</h3>
      <ol>${b.map(x => `<li><b>${esc(x.titre)}</b><p>${esc(x.effet)}</p>${x.caracteristique ? `<small>Grâce à : ${esc(x.caracteristique)}</small>` : ''}</li>`).join('')}</ol>
      ${t.length ? `<h4>Les mots à connaître</h4><dl class="lec-terms">${t.map(x => `<div><dt>${esc(x.terme)}</dt><dd>${esc(x.explication)}</dd></div>`).join('')}</dl>` : ''}
    </article>`;
  }

  function fiche() {
    const f = data.fiche || [], m = data.manquants || [];
    return `<article class="lec-card lec-tech">
      <h3>Fiche technique</h3>
      ${f.map(g => `<table class="lec-table">
        <caption>${esc(g.groupe)}</caption>
        <thead><tr><th scope="col">Élément</th><th scope="col">Valeur annoncée</th><th scope="col">En pratique</th></tr></thead>
        <tbody>${g.lignes.map(l => `<tr>
          <th scope="row">${esc(l.element)}</th>
          <td${l.valeur === 'non renseigné' ? ' class="nr"' : ''}>${esc(l.valeur)}${l.condition ? `<small>Mesure : ${esc(l.condition)}</small>` : ''}${l.compatibilite ? `<small>Compatibilité : ${esc(l.compatibilite)}</small>` : ''}</td>
          <td>${esc(l.implication) || '<span class="nr">—</span>'}</td></tr>`).join('')}</tbody>
      </table>`).join('') || '<p class="lec-empty">Aucune caractéristique technique dans les données de ce produit.</p>'}
      ${m.length ? `<p class="lec-missing"><b>Non renseigné :</b> ${m.map(esc).join(' · ')}</p>` : ''}
    </article>`;
  }

  function avis() {
    const n = data.nombre_avis, note = data.note;
    const head = note ? `<p class="lec-score"><b>${note.toFixed(1).replace('.', ',')}</b><span>/ 5 · ${new Intl.NumberFormat('fr-FR').format(n)} avis</span></p>` : '';
    if (!data.avis_textes) {
      return `<article class="lec-card lec-avis"><h3>Avis pertinents</h3>${head}
        <p class="lec-empty">${note ? 'Seuls la note moyenne et le nombre d\'avis figurent dans les données de ce produit. Aucun commentaire client n\'est cité ni résumé ici.' : 'Aucun avis client ne figure dans les données de ce produit.'}</p></article>`;
    }
    const a = data.avis || {}, cl = a.classement || {};
    let list = cl[level] || [];
    if (level === 'intermediaire') {        // avis utiles aux deux profils, en alternance, sans doublon
      const d = cl.debutant || [], x = cl.expert || [], seen = new Set();
      list = [];
      for (let i = 0; i < Math.max(d.length, x.length); i++) [x[i], d[i]].forEach(r => { if (r && !seen.has(r.id)) { seen.add(r.id); list.push(r); } });
    }
    const refs = ids => `<span class="lec-ref">${ids.map(i => `<a href="#avis-${esc(i)}">${esc(i)}</a>`).join(', ')}</span>`;
    const syn = (t, items, cls) => items && items.length ? `<div class="lec-syn ${cls}"><h4>${t}</h4><ul>${items.map(x => `<li>${esc(x.texte)} ${refs(x.ids)}</li>`).join('')}</ul></div>` : '';
    const demo = data.avis_fictifs ? `<p class="lec-demo" role="note"><b>Avis fictifs.</b> Les données du défi ne contiennent aucun texte d'avis : ces avis ont été rédigés pour montrer comment l'IA les trie selon votre niveau. Ce ne sont pas de vrais avis clients. La note et le nombre d'avis ci-dessus sont, eux, réels.</p>` : '';
    return `<article class="lec-card lec-avis"><h3>Avis pertinents</h3>${head}${demo}
      ${syn('Points forts', a.forts, 'up')}${syn('Limites', a.limites, 'down')}${syn('Avis partagés', a.desaccords, 'mixed')}
      <ol class="lec-reviews">${list.map(r => `<li id="avis-${esc(r.id)}">
        <blockquote><p>${esc(r.texte)}</p></blockquote>
        <p class="lec-meta">${r.auteur ? esc(r.auteur) + ' · ' : ''}${r.note != null ? r.note.toString().replace('.', ',') + '/5 · ' : ''}${r.date ? esc(r.date) + ' · ' : ''}${r.fictif ? 'avis fictif ' : 'avis '}${esc(r.id)}</p>
        ${r.pourquoi ? `<p class="lec-why">${esc(r.pourquoi)}</p>` : ''}</li>`).join('')}</ol>
    </article>`;
  }

  function paint(animate) {
    const body = root && root.querySelector('#lecBody');
    if (!body || !data) return;
    body.innerHTML = `<div class="lec-grid" data-level="${level}">${essentiel()}${level === 'expert' ? fiche() : benefices()}${avis()}</div>`;
    body.setAttribute('aria-busy', 'false');
    const ess = data.essentiel && data.essentiel[srv(level)], c = document.querySelector('#view .p-catch');
    if (c && ess) { c.textContent = ess; c.dataset.ai = `Résumé ${srv(level) === 'expert' ? 'expert' : 'débutant'}, rédigé par l'IA`; }
    if (animate && !still()) {
      [...body.querySelectorAll('.lec-card')].forEach((c, i) => c.animate(
        [{ opacity: 0, transform: 'translateY(12px)', filter: 'blur(3px)' }, { opacity: 1, transform: 'none', filter: 'none' }],
        { duration: 500, delay: i * 40, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' }));
    }
  }

  function error(msg) {
    const body = root && root.querySelector('#lecBody');
    if (!body) return;
    body.setAttribute('aria-busy', 'false');
    body.innerHTML = `<div class="lec-error"><p>${esc(msg)}</p><button type="button" class="btn btn-ghost" data-lec-retry>Réessayer</button></div>`;
  }

  /* ---------------- chargement ---------------- */
  async function load(attempt = 0) {
    if (!vm || !root) return;
    const usage = usages[vm.key] || '';
    const ck = vm.key + '|' + usage;
    if (cache.has(ck)) { data = cache.get(ck); fillUsages(); paint(true); return; }
    if (ctrl) ctrl.abort();
    ctrl = new AbortController();
    const body = root.querySelector('#lecBody');
    body.setAttribute('aria-busy', 'true');
    if (data) body.innerHTML = skeleton();
    const forKey = vm.key;
    try {
      const res = await fetch(`/api/lecture/${encodeURIComponent(vm.key)}${usage ? '?usage=' + encodeURIComponent(usage) : ''}`, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
      const j = await res.json().catch(() => ({}));
      if (!vm || vm.key !== forKey) return;
      // service momentanément saturé : nouvel essai automatique, la page garde son squelette de chargement
      const wait = +(res.headers.get('Retry-After') || 0);
      if ((res.status === 429 || res.status === 503) && attempt < 3 && wait > 0 && wait <= 30) {
        setTimeout(() => { if (vm && vm.key === forKey) load(attempt + 1); }, wait * 1000);
        return;
      }
      if (!res.ok) return error(res.status === 429 || res.status === 503 ? 'La fiche adaptée est très demandée en ce moment.' : res.status === 404 && !j.error ? 'La fiche adaptée n\'est pas disponible sur cette version du site.' : j.error || 'La fiche adaptée n\'a pas pu être chargée.');
      cache.set(ck, j); data = j; fillUsages(); paint(true);
    } catch (e) {
      if (e.name !== 'AbortError') error('Connexion impossible : la fiche adaptée n\'a pas pu être chargée.');
    }
  }

  function fillUsages() {
    const lab = root.querySelector('.lec-usage'), sel = root.querySelector('#lecUsage');
    const list = data.usages || [];
    lab.hidden = !list.length;
    if (!list.length || sel.options.length) { if (sel.options.length) sel.value = data.usage || ''; return; }
    sel.innerHTML = `<option value="">Non précisé</option>` + list.map(u => `<option value="${esc(u.id)}">${esc(u.label)}</option>`).join('');
    sel.value = data.usage || '';
  }

  /* ---------------- niveau ---------------- */
  /* Le niveau se choisit avec le robot (bulle ou panneau du conseiller) : évènement « cameleon:level ».
     Il est posé sur <html data-level>, ce qui réordonne la fiche (app.js), et réécrit l'accroche
     et la section « Lue pour vous ». */
  document.documentElement.dataset.level = level;
  function syncSeg() {
    const n = root && root.querySelector('#lecLvName');
    if (n) n.textContent = LVNAME[level];
    const a = root && root.querySelector('#lecAuto');
    if (a) a.hidden = !(window.Profil && Profil.state().auto);
  }
  function setLevel(l) {
    if (!LV.some(x => x[0] === l) || l === level) return;
    const apply = () => {
      level = l; set('cameleon-level', l);
      document.documentElement.dataset.level = l;
      syncSeg();
      if (data) paint(false);
      window.dispatchEvent(new CustomEvent('cameleon:arrange'));
    };
    // transition douce entre les deux versions de la fiche
    if (document.startViewTransition && !still() && vm) document.startViewTransition(apply); else apply();
  }
  window.addEventListener('cameleon:level', e => setLevel(e.detail.level));
  window.addEventListener('cameleon:profil', syncSeg);

  document.addEventListener('click', e => {
    if (e.target.closest('[data-lec-retry]')) load();
    if (e.target.closest('[data-call-bot]')) window.dispatchEvent(new CustomEvent('cameleon:callbot'));
  });
  document.addEventListener('change', e => {
    if (e.target.id !== 'lecUsage' || !vm) return;
    usages[vm.key] = e.target.value; set('cameleon-usage', usages, sessionStorage);
    load();
  });

  /* ---------------- API utilisée par app.js ---------------- */
  window.Lecture = {
    html,
    mount(v) {
      vm = v; data = null; root = document.getElementById('lecture');
      if (io) io.disconnect();
      io = null;
      if (!root) return;
      syncSeg();
      load();     // dès l'ouverture : l'accroche en haut de fiche dépend aussi du niveau (fiches pré-générées : réponse immédiate)
    },
    unmount() { if (ctrl) ctrl.abort(); if (io) io.disconnect(); io = null; vm = null; data = null; root = null; },
    get level() { return level; }
  };
})();
