/* Sayr Audio Labs · Atelier Shell v1.1.0 — 16 Temas WCAG × 4 Arquiteturas · Zero innerHTML · Strict CSP */
const THEME_KEY = 'sayr_theme_palette_v1';
const SHAPE_KEY = 'sayr_arch_shape_v1';
const CB_KEY = 'sayr_colorblind_v1';
const SVG_NS = 'http://www.w3.org/2000/svg';

const THEMES = [
  // 8 Escuros WCAG AA/AAA
  { id: 'damascus_oud', name: 'Damasco', tag: 'Sadaf · Nogueira', scheme: 'dark', motif: 'sadaf_octagram', material: 'wood', shape: 'fluid', swatches: ['#110e0b', '#211c17', '#dfb86c', '#7bb8de'] },
  { id: 'cairo_night', name: 'Cairo', tag: 'Shamsa · Índigo', scheme: 'dark', motif: 'cairo_shamsa', material: 'lacquer', shape: 'fluid', swatches: ['#0b1017', '#182230', '#e3bc6b', '#73bfe3'] },
  { id: 'istanbul_ebony', name: 'Istambul', tag: 'Tulipa · Laca', scheme: 'dark', motif: 'istanbul_tulip', material: 'lacquer', shape: 'editorial', swatches: ['#140d10', '#26191e', '#e3b96d', '#dda1bc'] },
  { id: 'baghdad_cedar', name: 'Bagdá', tag: 'Astrolábio · Cedro', scheme: 'dark', motif: 'baghdad_astrolabe', material: 'wood', shape: 'faceted', swatches: ['#130f0b', '#251d16', '#e6ae5c', '#7abed4'] },
  { id: 'isfahan_lapis', name: 'Isfahan', tag: 'Girih · Lápis', scheme: 'dark', motif: 'isfahan_girih', material: 'ceramic', shape: 'faceted', swatches: ['#0c121e', '#1a263d', '#e3bf6e', '#6bc9c4'] },
  { id: 'aleppo_obsidian', name: 'Alepo', tag: 'Hexagrama · Basalto', scheme: 'dark', motif: 'aleppo_hexagram', material: 'stone', shape: 'monolith', swatches: ['#0f1215', '#1f252c', '#dcc07b', '#7dc0e3'] },
  { id: 'chiaroscuro', name: 'Chiaroscuro', tag: 'Abertura · Ébano', scheme: 'dark', motif: 'chiaroscuro_aperture', material: 'obsidian', shape: 'monolith', swatches: ['#080808', '#1a1a1a', '#e5c87a', '#82bfe8'] },
  { id: 'samarqand_teal', name: 'Samarqand', tag: 'Mosaico · Turquesa', scheme: 'dark', motif: 'samarqand_mosaic', material: 'ceramic', shape: 'faceted', swatches: ['#0a1517', '#172b2f', '#e3bc6d', '#70cfe0'] },
  // 8 Claros WCAG AA/AAA
  { id: 'fez_ivory', name: 'Fez', tag: 'Zellige · Marfim', scheme: 'light', motif: 'fez_zellige', material: 'ceramic', shape: 'faceted', swatches: ['#f2ede4', '#f9f6f0', '#7c4d0e', '#165285'] },
  { id: 'tezhip_parchment', name: 'Tezhip', tag: 'Iluminura · Papel', scheme: 'light', motif: 'tezhip_shamsa', material: 'vellum', shape: 'editorial', swatches: ['#f2eadc', '#faf5eb', '#7e490a', '#702a73'] },
  { id: 'kufic_linen', name: 'Kufic', tag: 'Labirinto · Linho', scheme: 'light', motif: 'kufic_maze', material: 'linen', shape: 'monolith', swatches: ['#f1f2f4', '#fafafa', '#6e4b10', '#145082'] },
  { id: 'andalus_sand', name: 'Andalus', tag: 'Arco · Terracota', scheme: 'light', motif: 'andalus_arch', material: 'stone', shape: 'editorial', swatches: ['#f3eae2', '#fbf6f1', '#854312', '#16537d'] },
  { id: 'cordoba_stone', name: 'Córdoba', tag: 'Nervuras · Calcário', scheme: 'light', motif: 'cordoba_ribs', material: 'stone', shape: 'editorial', swatches: ['#eeece7', '#f7f6f2', '#754a12', '#174e7c'] },
  { id: 'nile_papyrus', name: 'Nilo', tag: 'Lótus · Papiro', scheme: 'light', motif: 'nile_lotus', material: 'vellum', shape: 'fluid', swatches: ['#edf2ec', '#f7faf6', '#6b4d0e', '#12633c'] },
  { id: 'levant_marble', name: 'Levante', tag: 'Ablaq · Mármore', scheme: 'light', motif: 'levant_ablaq', material: 'stone', shape: 'monolith', swatches: ['#f2eef2', '#faf8fa', '#754910', '#69298a'] },
  { id: 'bosphorus_day', name: 'Bósforo', tag: 'Rosa Náutica · Dia', scheme: 'light', motif: 'bosphorus_compass', material: 'ceramic', shape: 'fluid', swatches: ['#ecf1f6', '#f7fafc', '#734a0e', '#125088'] }
];

const ARCHITECTURES = [
  { id: 'fluid', label: 'Fluido' },
  { id: 'faceted', label: 'Facetado' },
  { id: 'editorial', label: 'Editorial' },
  { id: 'monolith', label: 'Monolito' }
];

const APP_GUIDES = {
  'sayr-body': {
    title: 'Sayr Body · Corpos Acústicos e IR',
    tagline: 'Esculpa caixas acústicas físicas (Madeira, Vidro, Latão, Pedra, Cerâmica) em tempo real sobre qualquer som seco e exporte Impulsos (IR) em WAV 24/32-bit para sua DAW.',
    steps: [
      { k: '1. Ouça a transformação', d: 'Clique em uma receita na faixa superior (ex.: Caixa de Madeira ou Câmara de Vidro). O áudio seco entra no banco modal de 12 ressonadores + convolver duplo.' },
      { k: '2. Compare Dry vs. Corpo', d: 'Alterne Madeira, Vidro e Latão nas pílulas e use o botão Dry / Wet no topo para ouvir exatamente o que o corpo acústico esculpiu.' },
      { k: '3. Esculpa no Palco 3D', d: 'Arraste o corpo 3D no canvas para redimensionar X/Y ao vivo, acompanhe o espectro FFT e exporte o IR em WAV 24/32-bit.' }
    ],
    shortcuts: [
      ['F', 'Modo Foco / Zen (palco em tela cheia)'],
      ['T', 'Abrir Galeria de 16 Temas e 4 Arquiteturas'],
      ['?', 'Abrir ou fechar este Guia Rápido'],
      ['Esc', 'Fechar popovers ou sair do Modo Foco']
    ]
  },
  'sayr-tape': {
    title: 'Sayr Tape · 4 Fitas Assíncronas',
    tagline: 'Estúdio de quatro loops de fita com comprimentos primos, varispeed contínuo, desgaste analógico, micro-loops In/Out e freio físico de capstan (Tape Stop).',
    steps: [
      { k: '1. Ative 4 fitas em 1 clique', d: 'Escolha uma receita na faixa superior (Polirritmia Prima ou Oitavas & Reverso) ou carregue as 3 amostras WAV na aba Amostras & Bounce.' },
      { k: '2. Misture no Mixer 4 Pistas', d: 'Use os 4 strips simultâneos para ajustar Volume, Velocidade, Mute, Solo e Reverso de cada rolo enquanto vê a mini-waveform e o playhead.' },
      { k: '3. Manipule a fita ao vivo', d: 'Arraste qualquer anel no canvas para scrub, segure Tape Stop no topo para frear o capstan e grave o resultado em Bounce WAV ou 4 Stems.' }
    ],
    shortcuts: [
      ['Duplo clique', 'Mutar / desmutar o rolo sob o cursor no canvas'],
      ['Arrastar WAV', 'Solte qualquer .wav/.mp3 direto no palco'],
      ['F', 'Modo Foco / Zen (palco em tela cheia)'],
      ['T / ?', 'Galeria de 16 Temas / Guia Rápido']
    ]
  },
  'sayr-optic': {
    title: 'Sayr Optic · Partitura Gráfica & Síntese Óptica',
    tagline: 'Desenhe e edite ondas sonoras diretamente no plano Tempo × Frequência com 128 parciais aditivos, pincel harmônico, audição ao arrastar nós e 3 camadas de timbre.',
    steps: [
      { k: '1. Edite uma onda imediatamente', d: 'O app já abre no modo Editar (V) com uma onda selecionada: arraste qualquer ponto branco no canvas para ouvir a altura mudar em tempo real.' },
      { k: '2. Desenhe novas camadas', d: 'Troque para Livre (B), Curva (C) ou Harmônico (H — desenha 3 parciais juntos) e alterne entre Âmbar (Senoide), Ciano (Ímpares) e Violeta (Banda).' },
      { k: '3. Modele no Inspetor e Transforme', d: 'Ajuste Amplitude, Pan, Vibrato e Quantizar no Inspetor da Onda, ou aplique Cânone 5ª, Espelho X e exporte em WAV / SVG / PNG.' }
    ],
    shortcuts: [
      ['V / B / C / H', 'Editar · Livre · Curva Bézier · Pincel Harmônico'],
      ['S / D / X', 'Nuvem Espectral · Ponto Percussivo · Borracha'],
      ['Cmd/Ctrl+Z', 'Desfazer / Shift+Z para Refazer'],
      ['F / T / ?', 'Modo Foco · Galeria de 16 Temas · Guia Rápido']
    ]
  },
  'sayr-kinetix': {
    title: 'Sayr Kinetix · Instrumento Cinético & Matriz MPE',
    tagline: 'Transforme física contínua (Pêndulo, Órbita Gravitacional e Câmara de Partículas) em música com sintetizador polifônico de 6 vozes (Corda Física, FM e Pad) e saída MIDI/MPE.',
    steps: [
      { k: '1. Dê movimento ao palco', d: 'Clique em uma receita na faixa superior ou clique e arremesse o pêndulo/planeta diretamente no canvas. A telemetria mostra a modulação física ao vivo.' },
      { k: '2. Troque o Motor Synth e Escala', d: 'Alterne entre Corda Física (Karplus-Strong), FM Orgânico e Pad Filtro, escolha uma escala 24-TET ou Pentatônica e esculpa Cutoff, Ressonância e Delay.' },
      { k: '3. Crie zonas e roteie MIDI/MPE', d: 'Ative Editar Zonas para desenhar áreas sonoras no palco, ou abra a aba Matriz MIDI/MPE para enviar Pitch/Pressão/CC para sua DAW.' }
    ],
    shortcuts: [
      ['Arrastar', 'Arremessar pêndulo, órbita ou partículas no palco'],
      ['F', 'Modo Foco / Zen (palco em tela cheia)'],
      ['T', 'Abrir Galeria de 16 Temas e 4 Arquiteturas'],
      ['? / Esc', 'Guia Rápido / Fechar painéis ou sair do Foco']
    ]
  }
};

function mkEl(tag, attrs = {}, text = null) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') el.className = v;
    else if (v !== null && v !== undefined) el.setAttribute(k, String(v));
  }
  if (text !== null) el.textContent = text;
  return el;
}

function mkSvg(viewBox, paths, cls = 'sayr-ico') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.75');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', cls);
  for (const p of paths) {
    const node = document.createElementNS(SVG_NS, p.tag || 'path');
    for (const [k, v] of Object.entries(p)) {
      if (k !== 'tag') node.setAttribute(k, String(v));
    }
    svg.appendChild(node);
  }
  return svg;
}

const ICONS = {
  focus: () => mkSvg('0 0 24 24', [
    { d: 'M8 3H5a2 2 0 0 0-2 2v3' },
    { d: 'M21 8V5a2 2 0 0 0-2-2h-3' },
    { d: 'M3 16v3a2 2 0 0 0 2 2h3' },
    { d: 'M16 21h3a2 2 0 0 0 2-2v-3' }
  ]),
  help: () => mkSvg('0 0 24 24', [
    { tag: 'circle', cx: 12, cy: 12, r: 9 },
    { d: 'M9.2 9.2a2.8 2.8 0 0 1 5.4 1c0 1.8-2.6 2.1-2.6 3.8' },
    { tag: 'circle', cx: 12, cy: 17.2, r: 0.6, fill: 'currentColor' }
  ]),
  palette: () => mkSvg('0 0 24 24', [
    { d: 'M12 3a9 9 0 1 0 0 18h1.2a2.3 2.3 0 0 0 1.7-3.8 2.2 2.2 0 0 1 1.6-3.7H18a3 3 0 0 0 3-3A7.5 7.5 0 0 0 12 3z' },
    { tag: 'circle', cx: 7.5, cy: 10.5, r: 1, fill: 'currentColor' },
    { tag: 'circle', cx: 11.5, cy: 7.5, r: 1, fill: 'currentColor' },
    { tag: 'circle', cx: 16, cy: 9.5, r: 1, fill: 'currentColor' }
  ]),
  more: () => mkSvg('0 0 24 24', [
    { tag: 'circle', cx: 5, cy: 12, r: 1.5, fill: 'currentColor' },
    { tag: 'circle', cx: 12, cy: 12, r: 1.5, fill: 'currentColor' },
    { tag: 'circle', cx: 19, cy: 12, r: 1.5, fill: 'currentColor' }
  ])
};

function renderMedallion(shapeId) {
  const slot = document.querySelector('.brand-rosette');
  if (!slot) return;
  slot.textContent = '';
  const join = shapeId === 'monolith' ? 'miter' : 'round';
  const add = (tag, attrs) => {
    const n = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    slot.appendChild(n);
  };
  if (shapeId === 'monolith') {
    add('rect', { x: 5, y: 5, width: 38, height: 38, rx: 3, stroke: 'currentColor', 'stroke-width': 1.6, opacity: 0.85 });
    add('rect', { x: 11, y: 11, width: 26, height: 26, rx: 1, stroke: 'currentColor', 'stroke-width': 1.0, opacity: 0.4 });
  } else if (shapeId === 'editorial') {
    add('circle', { cx: 24, cy: 24, r: 20, stroke: 'currentColor', 'stroke-width': 1.5, opacity: 0.85 });
    add('circle', { cx: 24, cy: 24, r: 15.5, stroke: 'currentColor', 'stroke-width': 0.9, 'stroke-dasharray': '2.5 2.5', opacity: 0.5 });
  } else if (shapeId === 'faceted') {
    add('polygon', { points: '15,4 33,4 44,15 44,33 33,44 15,44 4,33 4,15', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linejoin': join, opacity: 0.9 });
    add('polygon', { points: '24,7 41,24 24,41 7,24', stroke: 'currentColor', 'stroke-width': 1.0, 'stroke-linejoin': join, opacity: 0.45 });
  } else {
    add('polygon', { points: '16.5,4 31.5,4 44,16.5 44,31.5 31.5,44 16.5,44 4,31.5 4,16.5', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linejoin': join, opacity: 0.85 });
    add('polygon', { points: '24,8 35.3,12.7 40,24 35.3,35.3 24,40 12.7,35.3 8,24 12.7,12.7', stroke: 'currentColor', 'stroke-width': 1.0, 'stroke-linejoin': join, opacity: 0.42 });
  }
  add('path', { d: 'M13.5 25 C16.8 14.5, 22.2 14.5, 24 24 C25.8 33.5, 31.2 33.5, 34.5 23', stroke: 'currentColor', 'stroke-width': 2.1, 'stroke-linecap': 'round' });
}

export function initSayrShell() {
  const slug = document.body.dataset.appSlug || 'sayr-body';
  const welcomeKey = 'sayr_welcome_hidden_' + slug;
  const state = {
    theme: 'damascus_oud',
    shape: 'fluid',
    colorblind: false
  };

  try {
    const t = localStorage.getItem(THEME_KEY);
    if (t && THEMES.some((x) => x.id === t)) state.theme = t;
    const s = localStorage.getItem(SHAPE_KEY);
    if (s && ARCHITECTURES.some((x) => x.id === s)) state.shape = s;
    state.colorblind = localStorage.getItem(CB_KEY) === '1';
  } catch { /* ignore */ }

  const applyVisuals = () => {
    const th = THEMES.find((t) => t.id === state.theme) || THEMES[0];
    const sh = ARCHITECTURES.find((a) => a.id === state.shape) || ARCHITECTURES[0];
    const root = document.documentElement;
    root.setAttribute('data-sayr-theme', th.id);
    root.setAttribute('data-color-scheme', th.scheme);
    root.setAttribute('data-motif', th.motif);
    root.setAttribute('data-material', th.material);
    root.setAttribute('data-shape', sh.id);
    document.body.dataset.colorblind = state.colorblind ? '1' : '0';
    renderMedallion(sh.id);
    try {
      localStorage.setItem(THEME_KEY, th.id);
      localStorage.setItem(SHAPE_KEY, sh.id);
      localStorage.setItem(CB_KEY, state.colorblind ? '1' : '0');
    } catch { /* ignore */ }
    document.querySelectorAll('[data-theme-card]').forEach((el) => {
      el.classList.toggle('is-active', el.getAttribute('data-theme-card') === th.id);
    });
    document.querySelectorAll('[data-arch-pill]').forEach((el) => {
      el.classList.toggle('is-active', el.getAttribute('data-arch-pill') === sh.id);
    });
    const cbBtn = document.getElementById('btn-menu-colorblind');
    if (cbBtn) cbBtn.setAttribute('aria-pressed', String(state.colorblind));
    window.dispatchEvent(new Event('resize'));
  };

  // Inject crisp SVG icons into topbar circular buttons
  const iconTargets = [
    ['btn-stage-focus', 'focus'],
    ['btn-help-modal', 'help'],
    ['btn-appearance', 'palette'],
    ['btn-more-menu', 'more']
  ];
  for (const [id, key] of iconTargets) {
    const btn = document.getElementById(id);
    if (btn && ICONS[key]) {
      btn.textContent = '';
      btn.appendChild(ICONS[key]());
    }
  }

  // Build Floating 2-Column Theme Gallery (16 Temas × 4 Arquiteturas)
  const popTheme = document.getElementById('appearance-popover');
  const btnTheme = document.getElementById('btn-appearance');
  if (popTheme) {
    popTheme.textContent = '';
    popTheme.appendChild(mkEl('div', { class: 'pop-head' }, 'Galeria Visual · 16 Temas'));

    const archRow = mkEl('div', { class: 'arch-pill-row', role: 'group', 'aria-label': 'Arquitetura visual' });
    for (const a of ARCHITECTURES) {
      const b = mkEl('button', { type: 'button', class: 'arch-pill', 'data-arch-pill': a.id }, a.label);
      b.addEventListener('click', () => {
        state.shape = a.id;
        applyVisuals();
      });
      archRow.appendChild(b);
    }
    popTheme.appendChild(archRow);

    const buildGroup = (label, list) => {
      popTheme.appendChild(mkEl('div', { class: 'pop-section-lbl' }, label));
      const grid = mkEl('div', { class: 'theme-gallery-grid' });
      for (const th of list) {
        const card = mkEl('button', { type: 'button', class: 'theme-card', 'data-theme-card': th.id });
        const meta = mkEl('div', { class: 'theme-card-meta' });
        meta.appendChild(mkEl('strong', {}, th.name));
        meta.appendChild(mkEl('span', {}, th.tag));
        const swRow = mkEl('div', { class: 'theme-swatches', 'aria-hidden': 'true' });
        for (const c of th.swatches) {
          const dot = mkEl('span', { class: 'theme-swatch' });
          dot.style.backgroundColor = c;
          swRow.appendChild(dot);
        }
        card.append(meta, swRow);
        card.addEventListener('click', () => {
          state.theme = th.id;
          state.shape = th.shape;
          applyVisuals();
        });
        grid.appendChild(card);
      }
      popTheme.appendChild(grid);
    };

    buildGroup('Atmosferas Escuras (8)', THEMES.filter((t) => t.scheme === 'dark'));
    buildGroup('Atmosferas Claras (8)', THEMES.filter((t) => t.scheme === 'light'));
  }

  // Build Floating 4-Zone Unified Menu (⋯)
  const popMore = document.getElementById('more-menu-popover');
  const btnMore = document.getElementById('btn-more-menu');
  const closeAllPopovers = () => {
    for (const [b, p] of [[btnTheme, popTheme], [btnMore, popMore]]) {
      if (p) p.hidden = true;
      if (b) {
        b.setAttribute('aria-expanded', 'false');
        b.classList.remove('is-active');
      }
    }
  };

  const togglePopover = (btn, pop) => {
    if (!btn || !pop) return;
    const willOpen = pop.hidden;
    closeAllPopovers();
    if (willOpen) {
      pop.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
      btn.classList.add('is-active');
    }
  };

  btnTheme?.addEventListener('click', (e) => { e.stopPropagation(); togglePopover(btnTheme, popTheme); });
  btnMore?.addEventListener('click', (e) => { e.stopPropagation(); togglePopover(btnMore, popMore); });
  document.addEventListener('click', (e) => {
    if (popTheme && !popTheme.hidden && !popTheme.contains(e.target) && e.target !== btnTheme) closeAllPopovers();
    if (popMore && !popMore.hidden && !popMore.contains(e.target) && e.target !== btnMore) closeAllPopovers();
  });

  // Help / Quick Guide Modal (?)
  let helpModal = document.getElementById('atelier-help-modal');
  const guide = APP_GUIDES[slug] || APP_GUIDES['sayr-body'];
  if (!helpModal) {
    helpModal = mkEl('div', { id: 'atelier-help-modal', class: 'atelier-modal-backdrop', hidden: '', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'help-modal-title' });
    const card = mkEl('div', { class: 'atelier-modal-card' });
    const head = mkEl('div', { class: 'atelier-modal-head' });
    const hWrap = mkEl('div');
    hWrap.appendChild(mkEl('span', { class: 'pop-kicker' }, 'Sayr Audio Labs · Guia Rápido'));
    hWrap.appendChild(mkEl('h2', { id: 'help-modal-title' }, guide.title));
    const closeBtn = mkEl('button', { type: 'button', class: 'modal-close-btn', 'aria-label': 'Fechar guia' }, '×');
    closeBtn.addEventListener('click', () => { helpModal.hidden = true; });
    head.append(hWrap, closeBtn);

    const desc = mkEl('p', { class: 'modal-tagline' }, guide.tagline);
    const stepsGrid = mkEl('div', { class: 'modal-steps-grid' });
    for (const st of guide.steps) {
      const box = mkEl('div', { class: 'modal-step-card' });
      box.appendChild(mkEl('strong', {}, st.k));
      box.appendChild(mkEl('p', {}, st.d));
      stepsGrid.appendChild(box);
    }

    const scHead = mkEl('div', { class: 'pop-section-lbl' }, 'Atalhos de Estúdio');
    const scList = mkEl('div', { class: 'modal-shortcuts' });
    for (const [k, v] of guide.shortcuts) {
      const row = mkEl('div', { class: 'shortcut-row' });
      row.appendChild(mkEl('kbd', {}, k));
      row.appendChild(mkEl('span', {}, v));
      scList.appendChild(row);
    }

    card.append(head, desc, stepsGrid, scHead, scList);
    helpModal.appendChild(card);
    helpModal.addEventListener('click', (e) => { if (e.target === helpModal) helpModal.hidden = true; });
    document.body.appendChild(helpModal);
  }

  const openHelp = () => {
    closeAllPopovers();
    helpModal.hidden = false;
  };
  document.getElementById('btn-help-modal')?.addEventListener('click', openHelp);

  // Populate Unified 4-Zone Menu (⋯)
  const welcomeStrip = document.getElementById('atelier-welcome-strip');
  const showWelcome = (show) => {
    if (!welcomeStrip) return;
    welcomeStrip.hidden = !show;
    try { localStorage.setItem(welcomeKey, show ? '0' : '1'); } catch { /* ignore */ }
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  };
  try {
    if (localStorage.getItem(welcomeKey) === '1' && welcomeStrip) welcomeStrip.hidden = true;
  } catch { /* ignore */ }
  document.getElementById('btn-dismiss-welcome')?.addEventListener('click', () => showWelcome(false));

  if (popMore) {
    popMore.textContent = '';
    const addSec = (lbl) => popMore.appendChild(mkEl('div', { class: 'pop-section-lbl' }, lbl));
    const addItem = (label, onClick, attrs = {}) => {
      const b = mkEl('button', { type: 'button', class: 'menu-row-btn', ...attrs }, label);
      b.addEventListener('click', () => { onClick(b); closeAllPopovers(); });
      popMore.appendChild(b);
      return b;
    };

    addSec('Visual & Acessibilidade');
    addItem('Modo Daltonismo & Contornos', () => {
      state.colorblind = !state.colorblind;
      applyVisuals();
    }, { id: 'btn-menu-colorblind', 'aria-pressed': String(state.colorblind) });
    addItem('Alternar Claro / Escuro', () => {
      const cur = THEMES.find((t) => t.id === state.theme) || THEMES[0];
      state.theme = cur.scheme === 'dark' ? 'fez_ivory' : 'damascus_oud';
      applyVisuals();
    });
    addItem('Modo Foco / Zen (F)', () => {
      document.getElementById('btn-stage-focus')?.click();
    });

    addSec('Guia & Receitas');
    addItem('Manual Rápido & Atalhos (?)', () => openHelp());
    addItem('Exibir Faixa de Receitas (1 Clique)', () => showWelcome(true));

    addSec('Sessão & Exportação');
    if (document.getElementById('btn-export')) {
      addItem('Exportar Principal (WAV / IR / Patch)', () => document.getElementById('btn-export')?.click());
    }
    if (document.getElementById('btn-export-pack')) {
      addItem('Salvar Sessão (.sayrpack)', () => document.getElementById('btn-export-pack')?.click());
    }

    addSec('Ecossistema Sayr Audio Labs');
    popMore.appendChild(mkEl('div', { class: 'menu-eco-note' }, 'Atelier Standalone v1.1.0 · Offline PWA · SayrSync ativo'));
  }

  // 1-Click Recipe Chips -> trigger #sel-demo-preset seamlessly
  const selDemo = document.getElementById('sel-demo-preset');
  const quickChips = Array.from(document.querySelectorAll('[data-quick-demo]'));
  const syncChips = (val) => {
    for (const c of quickChips) {
      c.classList.toggle('is-active', Boolean(val) && c.getAttribute('data-quick-demo') === val);
    }
  };
  for (const chip of quickChips) {
    chip.addEventListener('click', () => {
      const val = chip.getAttribute('data-quick-demo');
      if (selDemo && val) {
        selDemo.value = val;
        selDemo.dispatchEvent(new Event('change', { bubbles: true }));
        syncChips(val);
      }
    });
  }
  selDemo?.addEventListener('change', () => syncChips(selDemo.value));

  // Deck Tabs
  const tabs = Array.from(document.querySelectorAll('[data-deck-tab]'));
  const panels = Array.from(document.querySelectorAll('[data-deck-panel]'));
  const activateTab = (tabId) => {
    for (const t of tabs) {
      const active = t.getAttribute('data-deck-tab') === tabId;
      t.setAttribute('aria-selected', String(active));
      t.classList.toggle('is-active', active);
    }
    for (const p of panels) {
      p.hidden = p.getAttribute('data-deck-panel') !== tabId;
    }
    if (document.body.dataset.deckCollapsed === 'true') {
      document.body.dataset.deckCollapsed = 'false';
      const btnCol = document.getElementById('btn-deck-collapse');
      if (btnCol) btnCol.textContent = '▾ Ocultar Controles';
    }
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  };
  for (const t of tabs) {
    t.addEventListener('click', () => activateTab(t.getAttribute('data-deck-tab')));
  }

  // Deck Collapse Toggle inside Stage HUD
  const btnCollapse = document.getElementById('btn-deck-collapse');
  btnCollapse?.addEventListener('click', () => {
    const next = document.body.dataset.deckCollapsed !== 'true';
    document.body.dataset.deckCollapsed = next ? 'true' : 'false';
    btnCollapse.textContent = next ? '▴ Mostrar Controles' : '▾ Ocultar Controles';
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  });

  // Stage Focus / Zen mode
  const btnFocus = document.getElementById('btn-stage-focus');
  const btnZenExit = document.getElementById('btn-zen-exit');
  const setFocusMode = (on) => {
    document.body.dataset.zen = on ? 'true' : 'false';
    if (btnFocus) {
      btnFocus.setAttribute('aria-pressed', String(on));
      btnFocus.classList.toggle('is-active', on);
    }
    if (btnZenExit) btnZenExit.hidden = !on;
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  };
  btnFocus?.addEventListener('click', () => setFocusMode(document.body.dataset.zen !== 'true'));
  btnZenExit?.addEventListener('click', () => setFocusMode(false));

  // Global Studio Shortcuts (F, T, ?, Esc)
  window.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Escape') {
      if (helpModal && !helpModal.hidden) { helpModal.hidden = true; return; }
      if (popTheme && !popTheme.hidden) { closeAllPopovers(); return; }
      if (popMore && !popMore.hidden) { closeAllPopovers(); return; }
      if (document.body.dataset.zen === 'true') setFocusMode(false);
    } else if (e.key === '?') {
      e.preventDefault();
      if (helpModal.hidden) openHelp(); else helpModal.hidden = true;
    } else if (e.key.toLowerCase() === 'f') {
      setFocusMode(document.body.dataset.zen !== 'true');
    } else if (e.key.toLowerCase() === 't') {
      togglePopover(btnTheme, popTheme);
    }
  });

  applyVisuals();
}
