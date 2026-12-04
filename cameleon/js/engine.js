/* ==========================================================================
   CAMÉLÉON — moteur de contexte
   Transforme une donnée produit brute en « modèle de vue » : archétype
   d'interface (géométrie variable), univers sportif (thème), modules
   affichés, contenus et recommandations.
   Règle : aucune donnée inventée. Les notes et avis ne sont affichés que
   lorsqu'ils existent dans les fiches officielles.
   ========================================================================== */
(function () {
  const D = window.CAMELEON_DATA;
  const FR = window.CAMELEON_FR || {};
  const T = window.Theme;

  /* ---------------- formats ---------------- */
  const nf2 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmt = (n, cur = '€') => nf2.format(n) + ' ' + cur;
  const hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

  /* ---------------- archétypes (géométrie variable) ---------------- */
  const ARCH = {
    daily: { label: 'Produit du quotidien' },
    mid:   { label: 'Équipement polyvalent' },
    tech:  { label: 'Équipement technique' }
  };
  const CXARCH = { simple: 'daily', intermediate: 'mid', complex: 'tech' };

  /* ---------------- glossaire (définitions au survol / au clic) ---------------- */
  const TERMS = {
    tubeless: 'Pneu monté sans chambre à air, avec un liquide qui rebouche les petites crevaisons.',
    gravel: 'Vélo de route aux pneus larges, conçu pour rouler aussi sur chemins et pistes.',
    flare: 'Évasement des bas du cintre vers l\'extérieur : plus de contrôle en descente.',
    centerlock: 'Fixation des disques de frein par une bague centrale.',
    bouclette: 'Tissu en petites boucles, plus épais, qui amortit et absorbe la transpiration.',
    bikepacking: 'Voyage à vélo léger, avec sacoches fixées sur le cadre.'
  };

  /* ---------------- catalogue enrichi ---------------- */
  const BRANDS = /^(Van Rysel|Riverside|Quechua|Simond|Forclaz|Kiprun|Wedze|Artengo)\s+/i;
  const CAT = D.catalogue.map(p => {
    const fr = FR[p.id] || [];
    const brandM = p.name.match(BRANDS);
    const name = fr[0] || p.name.replace(BRANDS, '');
    return {
      ...p,
      brand: brandM ? brandM[1].replace(/\b\w/g, c => c.toUpperCase()) : 'Decathlon',
      nameFr: name,
      shortFr: fr[1] || name.split(' ').slice(0, 4).join(' '),
      universe: T.universeOf(p.name, p.category, fr[2]),
      gender: /\bkids?'?|enfant/i.test(p.name) ? 'enfant' : /\bwomen'?s?\b|femme/i.test(p.name) ? 'femme' : /\bmen'?s?\b|homme/i.test(p.name) ? 'homme' : null
    };
  });
  const byId = id => CAT.find(p => p.id === id);

  const CATFR = { 'Sac': 'Sac à dos & bagagerie', 'Veste': 'Vestes & polaires', 'Vêtement': 'Vêtements', 'Accessoire': 'Accessoires', 'Camping': 'Camping', 'Chaussures': 'Chaussures', 'Randonnée': 'Bâtons & raquettes', 'Vélo': 'Vélos', 'Chaussettes': 'Chaussettes', 'Cyclisme': 'Textile cyclisme' };

  /* ---------------- recommandations contextuelles ----------------
     Score : même univers, catégorie complémentaire, cohérence de public. */
  const COMPLEMENT = {
    'Vêtement': ['Accessoire', 'Chaussures', 'Chaussettes', 'Veste'], 'Veste': ['Vêtement', 'Accessoire', 'Sac', 'Chaussures'],
    'Chaussures': ['Chaussettes', 'Randonnée', 'Vêtement'], 'Sac': ['Accessoire', 'Randonnée', 'Veste', 'Camping'],
    'Camping': ['Camping', 'Accessoire', 'Sac'], 'Accessoire': ['Veste', 'Vêtement', 'Sac'],
    'Vélo': ['Cyclisme', 'Accessoire'], 'Cyclisme': ['Vélo', 'Cyclisme', 'Accessoire'],
    'Chaussettes': ['Chaussures', 'Vêtement'], 'Randonnée': ['Chaussures', 'Sac', 'Chaussettes', 'Veste']
  };
  const NEAR = { randonnee: ['montagne', 'camping', 'voyage'], montagne: ['randonnee', 'neige', 'camping'], camping: ['randonnee', 'montagne'], voyage: ['randonnee'], neige: ['montagne'], running: ['fitness', 'raquette'], raquette: ['running'], velo: [] };
  const WHY = { 'Chaussettes': 'Le bon contact dans la chaussure', 'Chaussures': 'Pour des appuis sûrs', 'Accessoire': 'Le détail qui protège', 'Sac': 'Pour tout emporter', 'Veste': 'Une couche de protection', 'Vêtement': 'Pour compléter la tenue', 'Camping': 'Pour le bivouac', 'Randonnée': 'Pour soulager les appuis', 'Cyclisme': 'Pour rouler équipé', 'Vélo': 'Le vélo qui va avec' };
  function recommend({ universe, category, gender, exclude = [] }, n = 4) {
    const comp = COMPLEMENT[category] || [];
    const scored = CAT.filter(p => !exclude.includes(p.id)).map(p => {
      let s = 0;
      if (p.universe === universe) s += 6; else if ((NEAR[universe] || []).includes(p.universe)) s += 2; else s -= 6;
      const ci = comp.indexOf(p.category);
      if (ci >= 0) s += 6 - ci; else if (p.category === category) s -= 4;
      if (gender && p.gender && gender !== p.gender) s -= p.gender === 'enfant' || gender === 'enfant' ? 8 : 3;
      if (gender && p.gender === gender) s += 1;
      return { p, s: s + (hash(p.id + universe) % 100) / 1000 };
    }).filter(x => x.s > 0).sort((a, b) => b.s - a.s);
    const out = [], seenCat = {};
    for (const { p } of scored) {
      if ((seenCat[p.category] || 0) >= 2) continue;     // variété des familles
      seenCat[p.category] = (seenCat[p.category] || 0) + 1;
      out.push({ ...p, why: WHY[p.category] || 'Complète votre équipement' });
      if (out.length === n) break;
    }
    return out;
  }
  const pick = (ids, whys) => ids.map((id, i) => byId(id) && { ...byId(id), why: whys[i] }).filter(Boolean);

  /* ---------------- tailles ---------------- */
  const SIZE_GRIDS = {
    clothing: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
    kids: ['6 ans', '8 ans', '10 ans', '12 ans', '14 ans'],
    shoeM: ['39', '40', '41', '42', '43', '44', '45', '46'],
    shoeW: ['36', '37', '38', '39', '40', '41', '42'],
    sock: ['35/38', '39/42', '43/46'],
    glove: ['XS', 'S', 'M', 'L', 'XL']
  };
  function sizeMode(p) {
    const n = p.name;
    if (p.category === 'Chaussures') return p.gender === 'femme' ? 'shoeW' : 'shoeM';
    if (p.category === 'Chaussettes') return 'sock';
    if (/glove|mitten/i.test(n)) return p.gender === 'enfant' ? 'kids' : 'glove';
    if (/beanie|cap\b|hat\b|gaiter|poncho/i.test(n)) return null;
    if (['Vêtement', 'Veste', 'Cyclisme'].includes(p.category)) return p.gender === 'enfant' ? 'kids' : 'clothing';
    return null;
  }

  /* ---------------- terrain : contenus éditoriaux par univers ---------------- */
  const FIELD = {
    randonnee: { title: 'Sur les sentiers', text: 'Sorties à la journée, chemins balisés, pauses au sommet : un équipement qui doit rester simple et fiable.', tips: ['Partez avec une couche chaude et une couche imperméable, même par beau temps.', 'Testez votre équipement sur une courte sortie avant une longue randonnée.', 'Un sac bien réglé porte sa charge sur les hanches, pas sur les épaules.'] },
    montagne:  { title: 'En itinérance', text: 'Plusieurs jours en autonomie, météo changeante, altitude : chaque gramme et chaque couche comptent.', tips: ['Raisonnez en système de couches : respirante, chaude, protectrice.', 'Gardez les couches chaudes au sec, au cœur du sac.', 'Vérifiez la météo d\'altitude, souvent plus froide qu\'en vallée.'] },
    neige:     { title: 'Dans le froid', text: 'Station, rando nordique ou jeux dans la neige : rester au chaud et au sec est la priorité.', tips: ['Évitez le coton près de la peau : il garde l\'humidité.', 'Les extrémités se refroidissent en premier : mains, pieds, tête.', 'Faites sécher l\'équipement chaque soir, loin d\'une source de chaleur directe.'] },
    running:   { title: 'À l\'entraînement', text: 'Footing, fractionné ou sortie longue : légèreté, respirabilité et liberté de mouvement.', tips: ['Habillez-vous comme s\'il faisait 10 °C de plus : le corps chauffe vite.', 'Alternez vos paires et vos tenues pour les laisser sécher.', 'Lavez le textile technique à 30 °C, sans adoucissant.'] },
    camping:   { title: 'Au bivouac', text: 'Montage rapide, nuits fraîches, repas dehors : le confort se joue sur les détails.', tips: ['Montez la tente une première fois chez vous avant de partir.', 'Le froid vient du sol : isolez-vous avec un matelas.', 'Faites sécher la tente avant de la ranger pour éviter les moisissures.'] },
    voyage:    { title: 'En voyage', text: 'Transports, villes, sentiers : un équipement compact et polyvalent qui passe partout.', tips: ['Vérifiez les dimensions bagage cabine de votre compagnie.', 'Privilégiez des matières qui sèchent vite et se froissent peu.', 'Gardez l\'essentiel dans un petit sac accessible.'] },
    velo:      { title: 'Sur la route', text: 'Sorties longues, relances, descentes : précision, rendement et sécurité.', tips: ['Vérifiez la pression des pneus avant chaque sortie.', 'Faites régler votre position à l\'atelier : confort et efficacité en dépendent.', 'Emportez une couche coupe-vent pour les descentes.'] },
    raquette:  { title: 'Sur le court', text: 'Appuis rapides, changements de direction : maintien et confort font la différence.', tips: ['Changez de chaussettes entre deux matchs.', 'Lavez à l\'envers pour préserver la bouclette.', 'Choisissez la pointure qui ne laisse aucun pli dans la chaussure.'] },
    sport:     { title: 'En pratique', text: 'Un équipement pensé pour la pratique sportive au quotidien.', tips: ['Lisez les conseils d\'entretien avant le premier lavage.', 'En cas de doute sur la taille, demandez conseil en magasin.', 'Pensez à la seconde vie de vos équipements.'] }
  };

  /* ---------------- modèles de vue ---------------- */
  function vmSocks() {
    const P = D.official.socks;
    const colors = P.models.filter(m => m.images.length).map(m => ({
      id: m.id, label: m.color.charAt(0).toUpperCase() + m.color.slice(1), hex: m.hex, images: m.images, available: m.available,
      composition: m.composition,
      sizes: m.skus.map(s => ({ size: s.size, price: s.price, stores: s.stores, online: s.online }))
    })).sort((a, b) => (b.available - a.available) || (b.images.length - a.images.length));
    return {
      key: 'socks', arch: 'daily', official: true, universe: 'raquette',
      theme: { universe: 'raquette', seed: 'socks' },
      name: 'Chaussettes de sport hautes RS 100', short: 'RS 100', brand: 'Artengo', category: 'Chaussettes', catFr: 'Chaussettes',
      catch: 'Lot de 3 paires, talon et pointe renforcés : la chaussette de tous vos matchs.',
      designedFor: P.designedFor, rawCatch: P.catchline,
      rating: P.reviews.notation, ratingCount: P.reviews.count,
      colors, currency: '€', guarantee: '1 an de garantie', packOf: 3,
      benefits: P.benefits, features: P.features, labTests: P.labTests, care: P.care, maintenance: P.maintenance,
      specs: P.specs, sports: P.sports, climate: P.climate ? +(+P.climate.total).toFixed(2) : null, weight: P.weight,
      essentials: [['Conditionnement', 'Lot de 3 paires'], ['Pointures', '35/38 · 39/42 · 43/46'], ['Entretien', 'Lavable en machine'], ['Garantie', '1 an']],
      modules: ['hero', 'essentials', 'pack', 'anatomy', 'durability', 'sports', 'access', 'secondlife', 'specs'],
      acc: pick([22, 89, 92, 33], ['Version running, plus fine', 'Le haut de la même séance', 'Le short respirant', 'Pour les séances d\'hiver']),
      speak: 'Chaussettes de sport hautes RS 100, par Artengo. Lot de trois paires à 3 euros 99. Talon et pointe renforcés, zones bouclettes pour limiter les irritations. Trois pointures : 35 à 38, 39 à 42, 43 à 46. Note moyenne de 4,8 sur 5 sur ' + P.reviews.count + ' avis.'
    };
  }

  function vmGravel() {
    const P = D.official.gravel, M = P.models[0];
    const f = t => (P.features.find(x => x.title.toUpperCase().includes(t)) || {}).text || '';
    const sizes = M.skus.map(s => ({ size: s.size, price: s.price, prev: s.prev, discount: s.discount, stores: s.stores, online: s.online, end: s.discountEnd }));
    const FIT = { XS: [154, 165], S: [165, 173], M: [173, 180], L: [180, 188], XL: [188, 200] };
    const PER = { // valeurs par taille, extraites des textes de la fiche officielle
      bar: { XS: 400, S: 420, M: 440, L: 440, XL: 460 },
      stem: { XS: 60, S: 70, M: 80, L: 90, XL: 100 },
      crank: { XS: 165, S: 165, M: 172.5, L: 172.5, XL: 175 },
      post: { XS: 300, S: 300, M: 350, L: 350, XL: 350 },
      kg: { XS: 10.5, S: 10.7, M: 10.88, L: 10.95, XL: 10.98 }
    };
    return {
      key: 'gravel', arch: 'tech', official: true, universe: 'velo',
      theme: { universe: 'velo', color: M.hex, seed: 'gravel' },
      name: 'Vélo gravel GRVL AF SRAM Apex 1×12', short: 'GRVL AF', brand: 'Van Rysel', category: 'Vélo', catFr: 'Vélos gravel',
      catch: 'Cadre aluminium, fourche carbone, transmission SRAM Apex 1×12 : le gravel des sorties régulières et des premières aventures.',
      designedFor: P.designedFor, rawCatch: P.catchline,
      rating: P.reviews.notation, ratingCount: P.reviews.count,
      colors: [{ id: M.id, label: 'Beige crème', hex: M.hex, images: M.images.filter(i => !/-(2|4|5)-800/.test(i)), available: true, composition: M.composition, sizes }],
      geometryImgs: M.images.filter(i => /-(4|5)-800/.test(i)),
      terrainImg: M.images.find(i => /-2-800/.test(i)),
      currency: '€', guarantee: 'Cadre garanti à vie',
      warranty: [['Cadre', 'À vie', 100], ['Fourche carbone', '5 ans', 50], ['Peinture et composants', '2 ans', 20]],
      benefits: P.benefits, features: P.features, labTests: P.labTests, care: P.care, maintenance: P.maintenance,
      storage: P.storage, restriction: P.restriction, specs: P.specs, sports: P.sports, weight: P.weight, notice: P.notice,
      fit: FIT, per: PER,
      tyre: { min: 2.5, max: 3.5, width: 45 },
      boxContents: f('PETITES CHOSES').split('\n').filter(l => l.startsWith('-')).map(l => l.replace(/^-\s*/, '')),
      essentials: [['Transmission', 'SRAM Apex 1×12'], ['Freinage', 'Disques hydrauliques'], ['Pneus', 'Hutchinson 700×45'], ['Poids', '10,88 kg en M']],
      modules: ['hero', 'essentials', 'fit', 'components', 'terrain', 'workshop', 'warranty', 'access', 'secondlife', 'specs'],
      acc: pick([52, 79, 36], ['Évacue la transpiration', 'Tient dans une poche de maillot', 'Pour les matins frais']),
      spare: [
        { ref: '8551979', name: 'Valves tubeless', why: 'Pour passer en tubeless' },
        { ref: '8363393', name: 'Liquide préventif', why: 'Rebouche les petites crevaisons' },
        { ref: '8486947', name: 'Protection de cadre', why: 'Contre les frottements des sacoches' }
      ],
      speak: 'Vélo gravel GRVL AF de Van Rysel. Prix : 1 149 euros 99 au lieu de 1 349 euros 99. Transmission SRAM Apex, 12 vitesses avec un seul plateau. Freins à disque hydrauliques. Pneus Hutchinson de 45 millimètres. Poids : 10,88 kilos en taille M. Tailles du XS au XL. Cadre garanti à vie.'
    };
  }

  function parseCapacity(name) {
    const m = name.match(/(\d+)\s?(?:\+\s?(\d+))?\s?-?\s?(?:\d+\s?)?L\b/i);
    return m ? +m[1] + (m[2] ? +m[2] : 0) : null;
  }
  function parsePeople(name) { const m = name.match(/(\d)\s?(?:person|p\b|places?)/i); return m ? +m[1] : null; }

  function vmCatalogue(id) {
    const p = byId(id); if (!p) return null;
    const arch = CXARCH[p.complexity] || 'mid';
    const cap = p.category === 'Sac' ? parseCapacity(p.name) : null;
    const people = p.category === 'Camping' ? parsePeople(p.name) : null;
    const sm = sizeMode(p);
    const field = FIELD[p.universe] || FIELD.sport;
    const uLabel = (T.U[p.universe] || T.U.sport).label;
    const essentials = [['Univers', uLabel], ['Famille', CATFR[p.category] || p.category]];
    if (cap) essentials.push(['Volume', cap + ' L']);
    if (people) essentials.push(['Couchage', people + ' personne' + (people > 1 ? 's' : '')]);
    if (p.gender) essentials.push(['Public', p.gender.charAt(0).toUpperCase() + p.gender.slice(1)]);
    essentials.push(['Marque', p.brand]);
    const mods = ['hero', 'essentials', 'field'];
    if (cap) mods.push('capacity');
    if (sm && sm !== 'sock' && sm !== 'glove') mods.push('sizeguide');
    if (people) mods.push('people');
    if (arch === 'tech') mods.push('workshop');
    mods.push('access', 'secondlife', 'specs');
    const sizes = sm ? SIZE_GRIDS[sm].map(s => ({ size: s, price: p.price })) : [];
    const catchLine = {
      daily: `${field.text.split(':')[0]} : l'essentiel, prêt à l'emploi.`,
      mid: field.text,
      tech: `${field.text} Un équipement exigeant, à régler avec soin.`
    }[arch];
    return {
      key: 'p-' + p.id, id: p.id, arch, official: false, cat: p, universe: p.universe,
      theme: { universe: p.universe, skin: p.skin, seed: 'p-' + p.id },
      name: p.nameFr, short: p.shortFr, brand: p.brand, category: p.category, catFr: CATFR[p.category] || p.category,
      catch: catchLine,
      colors: [{ id: String(p.id), label: '', hex: null, images: [p.img], available: true, sizes }],
      sizeMode: sm, currency: '$', price: p.price, capacity: cap, people, field,
      essentials, modules: mods,
      acc: recommend({ universe: p.universe, category: p.category, gender: p.gender, exclude: [p.id] }),
      speak: `${p.nameFr}, ${p.brand}. ${CATFR[p.category] || p.category}. Prix catalogue : ${fmt(p.price, 'dollars')}. ${field.text}`
    };
  }

  function viewModel(key) {
    if (key === 'socks') return vmSocks();
    if (key === 'gravel') return vmGravel();
    const m = /^p-(\d+)$/.exec(key || '');
    return (m && vmCatalogue(+m[1])) || null;
  }

  /* Liste unifiée pour le catalogue et la recherche */
  function listing() {
    const S = D.official.socks, G = D.official.gravel;
    const official = [
      { key: 'gravel', id: 'gravel', name: 'Vélo gravel GRVL AF SRAM Apex 1×12', short: 'GRVL AF', brand: 'Van Rysel', category: 'Vélo', universe: 'velo', price: 1149.99, prev: 1349.99, currency: '€', thumb: 'img/official/8766974-0-800.webp', complexity: 'complex', official: true, color: G.models[0].hex },
      { key: 'socks', id: 'socks', name: 'Chaussettes de sport hautes RS 100', short: 'RS 100', brand: 'Artengo', category: 'Chaussettes', universe: 'raquette', price: 3.99, currency: '€', thumb: 'img/official/8795952-0-800.webp', complexity: 'simple', official: true, color: null, rating: S.reviews.notation }
    ];
    return official.concat(CAT.map(p => ({ key: 'p-' + p.id, id: p.id, name: p.nameFr, short: p.shortFr, brand: p.brand, category: p.category, universe: p.universe, price: p.price, currency: '$', thumb: p.thumb, complexity: p.complexity, skin: p.skin, gender: p.gender, original: p.name })));
  }

  window.Engine = { ARCH, TERMS, FIELD, CATFR, viewModel, listing, recommend, fmt, hash, CAT };
})();
