// Sayr Dream Suite — Observatory Spatial Shell (v3.5.0)
// 6 Exclusive Observatory Themes · 4 Architectures · 3-Tier Control Hierarchy · SVG Arc Knobs · Zero innerHTML

const SVG_NS = 'http' + '://www.w3.org/2000/svg';
const KEY_THEME = 'sayr_theme_palette_v2';
const KEY_SUITE_THEME = 'sayr-dream-suite:theme';
const KEY_SHAPE = 'sayr_arch_shape_v1';
const KEY_CB = 'sayr_colorblind_v1';

const THEMES = [
  { id: 'abyssal_dichroic', label: 'Abyssal Dichroic', mode: 'dark', motif: 'dichroic', material: 'obsidian', swatches: ['#05060c', '#101426', '#36f5e1', '#b47cff'] },
  { id: 'obsidian_mercury', label: 'Obsidian Mercury', mode: 'dark', motif: 'geometric', material: 'mercury', swatches: ['#06070a', '#14171f', '#d4e4f7', '#48f0e0'] },
  { id: 'astral_velvet', label: 'Astral Velvet', mode: 'dark', motif: 'dichroic', material: 'velvet', swatches: ['#090514', '#180f2b', '#d978ff', '#ff5ea8'] },
  { id: 'volcanic_prism', label: 'Volcanic Prism', mode: 'dark', motif: 'geometric', material: 'basalt', swatches: ['#0b0709', '#1d1115', '#ff9248', '#2be4c8'] },
  { id: 'solar_caustic', label: 'Solar Caustic', mode: 'light', motif: 'dichroic', material: 'alabaster', swatches: ['#edf2f7', '#dce4f0', '#464ec8', '#d6336c'] },
  { id: 'opal_mist', label: 'Opal Mist', mode: 'light', motif: 'geometric', material: 'opal', swatches: ['#f1f5f4', '#dde8e6', '#0b7a78', '#7c4dff'] }
];

const SHAPES = [
  { id: 'fluid', label: 'Fluida' },
  { id: 'faceted', label: 'Facetada' },
  { id: 'editorial', label: 'Editorial' },
  { id: 'monolith', label: 'Monólito' }
];

const APP_GUIDE = {
  'sayr-tape': {
    title: 'Sayr Tape — Astrolábio Onírico',
    tagline: 'Quatro órbitas magnéticas em razões primas, deriva analógica e sobreposição espectral.',
    steps: [
      ['1. Desperte as Órbitas', 'Escolha uma receita onírica no topo do palco ou clique em Reproduzir para acionar as 4 fitas.'],
      ['2. Esculpa na Coroa', 'Gire os 8 dials orbitais à esquerda (fita ativa) e à direita (saturação, desgaste, drift e cascata).'],
      ['3. Congele & Capture', 'Use Reverse, Freeze ou Overdub nos satélites superiores e faça Bounce WAV no canto inferior direito.']
    ],
    shortcuts: [['Espaço', 'Tocar / Pausar'], ['1–4', 'Selecionar Órbita'], ['F', 'Modo Foco'], ['T', 'Temas Observatório'], ['?', 'Abrir Guia']]
  },
  'sayr-body': {
    title: 'Sayr Body — Relicário Acústico 3D',
    tagline: 'Modelagem modal e convolução de corpos não-euclidianos — cedro astral, cristal, oricalco, obsidiana e âmbar.',
    steps: [
      ['1. Excite o Relicário', 'Dispare Pulso, Singularidade ou Éter no trilho esquerdo para ouvir o corpo ressoar.'],
      ['2. Molde a Matéria', 'Combine geometria, material e arraste no palco 3D (ou gire os mini-dials X/Y/Z) para esculpir o espaço.'],
      ['3. Ajuste a Câmara', 'Equilibre Imersão e Horizonte RT60 à direita e abra Alquimia Espectral quando quiser camadas avançadas.']
    ],
    shortcuts: [['Espaço', 'Tocar / Pausar'], ['F', 'Modo Foco'], ['T', 'Temas Observatório'], ['?', 'Abrir Guia']]
  },
  'sayr-optic': {
    title: 'Sayr Optic — Prancheta Prismática',
    tagline: 'Síntese óptica direta: cada traço luminoso no espectro vira matéria sonora em tempo real.',
    steps: [
      ['1. Desenhe Luz Sonora', 'Escolha Pincel Livre, Curva, Harmônico ou Nuvem à esquerda e desenhe diretamente na prancheta.'],
      ['2. Edite Cada Onda', 'Selecione a ferramenta Editar (V) e clique em qualquer traço para abrir o inspetor flutuante.'],
      ['3. Transforme o Espectro', 'Use Espelho, Cânone, Transposição e o Mixer Prismático na doca inferior.']
    ],
    shortcuts: [['Espaço', 'Tocar / Pausar'], ['V / B / C / H / S / D / X', 'Ferramentas'], ['Cmd/Ctrl+Z', 'Desfazer'], ['F', 'Modo Foco'], ['?', 'Abrir Guia']]
  },
  'sayr-kinetix': {
    title: 'Sayr Kinetix — Planetário Gravitacional',
    tagline: 'Pêndulos, órbitas e partículas que disparam síntese física e expressão MIDI/MPE.',
    steps: [
      ['1. Aplique Gravidade', 'Gire o dial de Gravidade no canto superior esquerdo ou dispare Impulso para pôr o planetário em órbita.'],
      ['2. Recolha o Que Não Precisa', 'Cada painel de canto pode ser recolhido com 1 clique para liberar 90% da câmara gravitacional.'],
      ['3. Roteie a Matriz MPE', 'Abra a gaveta lateral Matriz MPE à direita para mapear velocidade, altura e energia para síntese ou DAW.']
    ],
    shortcuts: [['Espaço', 'Tocar / Pausar'], ['F', 'Modo Foco'], ['T', 'Temas Observatório'], ['?', 'Abrir Guia']]
  }
};

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'className') node.className = v;
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else if (v !== undefined && v !== null) node.setAttribute(k, String(v));
  }
  if (text) node.textContent = text;
  return node;
}

function svgEl(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

function getStored(key, fallback) {
  try { return localStorage.getItem(key) || fallback; } catch { return fallback; }
}
function setStored(key, val) {
  try { localStorage.setItem(key, val); } catch { /* noop */ }
}

export function applyDreamTheme(themeId) {
  const t = THEMES.find((x) => x.id === themeId) || THEMES[0];
  const root = document.documentElement;
  root.dataset.theme = t.id;
  root.dataset.mode = t.mode;
  root.dataset.motif = t.motif;
  root.dataset.material = t.material;
  setStored(KEY_THEME, t.id);
  document.querySelectorAll('.theme-card').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.themeId === t.id);
  });
}

function applyShape(shapeId) {
  const s = SHAPES.find((x) => x.id === shapeId) || SHAPES[0];
  document.documentElement.dataset.shape = s.id;
  setStored(KEY_SHAPE, s.id);
  document.querySelectorAll('.shape-pill').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.shapeId === s.id);
  });
  renderRosette(s.id);
}

function applyColorblind(on) {
  document.documentElement.dataset.colorblind = on ? '1' : '0';
  setStored(KEY_CB, on ? '1' : '0');
  const btn = document.getElementById('menu-toggle-cb');
  if (btn) btn.setAttribute('aria-pressed', on ? 'true' : 'false');
}

function renderRosette(shapeId) {
  const host = document.getElementById('brand-rosette');
  if (!host) return;
  while (host.firstChild) host.removeChild(host.firstChild);
  const svg = svgEl('svg', { viewBox: '0 0 28 28', width: '24', height: '24', 'aria-hidden': 'true' });
  if (shapeId === 'faceted') {
    svg.appendChild(svgEl('polygon', { points: '14,2 25,8 25,20 14,26 3,20 3,8', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6' }));
    svg.appendChild(svgEl('polygon', { points: '14,6 21,14 14,22 7,14', fill: 'none', stroke: 'var(--sayr-thread, #dfb86c)', 'stroke-width': '1.2', opacity: '0.85' }));
  } else if (shapeId === 'monolith') {
    svg.appendChild(svgEl('rect', { x: '3', y: '3', width: '22', height: '22', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8' }));
    svg.appendChild(svgEl('rect', { x: '8', y: '8', width: '12', height: '12', fill: 'none', stroke: 'var(--sayr-thread, #dfb86c)', 'stroke-width': '1.2', opacity: '0.85' }));
  } else {
    svg.appendChild(svgEl('circle', { cx: '14', cy: '14', r: '11', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.5', 'stroke-dasharray': '5 3' }));
    svg.appendChild(svgEl('circle', { cx: '14', cy: '14', r: '6.5', fill: 'none', stroke: 'var(--sayr-thread, #dfb86c)', 'stroke-width': '1.2', opacity: '0.9' }));
  }
  svg.appendChild(svgEl('circle', { cx: '14', cy: '14', r: '2.3', fill: 'var(--sayr-thread, #dfb86c)' }));
  host.appendChild(svg);
}

// ============================================================================
// HIERARQUIA DE CONTROLES (3 Níveis + Pods Recolhíveis)
// ============================================================================
function initControlHierarchy() {
  const pods = [...document.querySelectorAll('.pod-collapsible, .corner-pod')];
  for (const pod of pods) {
    if (pod.dataset.collapseBound === '1') continue;
    pod.dataset.collapseBound = '1';
    const title = pod.querySelector('.pod-title');
    if (!title) continue;

    const btn = el('button', {
      type: 'button',
      className: 'pod-collapse-btn',
      title: 'Recolher / Expandir seção',
      'aria-label': 'Recolher ou expandir seção'
    }, '▾');

    const startCollapsed = pod.dataset.collapsed === 'true';
    function setCollapsed(flag) {
      pod.classList.toggle('is-collapsed', flag);
      btn.textContent = flag ? '▸' : '▾';
      btn.setAttribute('aria-expanded', String(!flag));
    }

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      setCollapsed(!pod.classList.contains('is-collapsed'));
    });

    title.appendChild(btn);
    setCollapsed(startCollapsed);
  }
}

// ============================================================================
// SAYR ARC KNOB — Tactile SVG Orbital Rotary Dial bound 1:1 to <input type="range">
// ============================================================================
function initArcKnobs() {
  const wraps = [...document.querySelectorAll('.dream-knob')];
  const updaters = [];

  for (const wrap of wraps) {
    const input = wrap.querySelector('input[type="range"]');
    if (!input || wrap.dataset.knobBound === '1') continue;
    wrap.dataset.knobBound = '1';

    const size = wrap.classList.contains('is-hero') ? 74 : wrap.classList.contains('is-micro') ? 38 : wrap.classList.contains('is-mini') ? 44 : 54;
    const cx = size / 2;
    const cy = size / 2;
    const r = (size / 2) - (wrap.classList.contains('is-micro') ? 4.5 : 5.5);
    const startDeg = 135;
    const sweepDeg = 270;
    const circumference = 2 * Math.PI * r;
    const arcLen = circumference * (sweepDeg / 360);

    const dial = el('div', { className: 'knob-dial', role: 'slider', tabindex: '0', 'aria-label': wrap.dataset.label || input.id });
    const svg = svgEl('svg', { viewBox: `0 0 ${size} ${size}`, width: size, height: size, class: 'knob-svg', 'aria-hidden': 'true' });

    svg.appendChild(svgEl('circle', {
      cx, cy, r: r + 3.2,
      fill: 'none', stroke: 'var(--sayr-thread, #dfb86c)', 'stroke-width': '0.7',
      'stroke-dasharray': '1.5 4.2', opacity: '0.32'
    }));

    const track = svgEl('circle', {
      cx, cy, r,
      fill: 'none', stroke: 'currentColor', 'stroke-width': wrap.classList.contains('is-hero') ? '4' : wrap.classList.contains('is-micro') ? '2.6' : '3.1',
      'stroke-linecap': 'round',
      'stroke-dasharray': `${arcLen} ${circumference}`,
      transform: `rotate(${startDeg} ${cx} ${cy})`,
      class: 'knob-track'
    });
    svg.appendChild(track);

    const fillArc = svgEl('circle', {
      cx, cy, r,
      fill: 'none', stroke: 'var(--accent)', 'stroke-width': wrap.classList.contains('is-hero') ? '4.2' : wrap.classList.contains('is-micro') ? '2.8' : '3.3',
      'stroke-linecap': 'round',
      'stroke-dasharray': `0 ${circumference}`,
      transform: `rotate(${startDeg} ${cx} ${cy})`,
      class: 'knob-fill'
    });
    svg.appendChild(fillArc);

    const orb = svgEl('circle', { cx, cy: cy - r, r: wrap.classList.contains('is-hero') ? '3.4' : wrap.classList.contains('is-micro') ? '2.2' : '2.6', class: 'knob-orb' });
    svg.appendChild(orb);

    dial.appendChild(svg);

    const valNode = wrap.querySelector('strong');
    if (valNode) {
      valNode.classList.add('knob-val');
      dial.appendChild(valNode);
    }

    wrap.insertBefore(dial, wrap.firstChild);

    const min = parseFloat(input.min || '0');
    const max = parseFloat(input.max || '1');
    const step = parseFloat(input.step || '0.01');
    const defVal = parseFloat(input.defaultValue || input.value || String(min));

    function updateVisual() {
      const v = parseFloat(input.value);
      const norm = max > min ? Math.max(0, Math.min(1, (v - min) / (max - min))) : 0;
      const dash = Math.max(0.001, norm * arcLen);
      fillArc.setAttribute('stroke-dasharray', `${dash} ${circumference}`);
      const angleRad = ((startDeg + norm * sweepDeg) * Math.PI) / 180;
      orb.setAttribute('cx', (cx + Math.cos(angleRad) * r).toFixed(2));
      orb.setAttribute('cy', (cy + Math.sin(angleRad) * r).toFixed(2));
      dial.setAttribute('aria-valuemin', String(min));
      dial.setAttribute('aria-valuemax', String(max));
      dial.setAttribute('aria-valuenow', String(v));
    }

    function setValue(next) {
      const clamped = Math.max(min, Math.min(max, next));
      const snapped = Math.round((clamped - min) / step) * step + min;
      const decimals = (String(step).split('.')[1] || '').length;
      const fixed = Number(snapped.toFixed(decimals));
      if (String(fixed) !== input.value) {
        input.value = String(fixed);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }
      updateVisual();
    }

    let dragging = false;
    let startY = 0;
    let startX = 0;
    let startVal = defVal;

    dial.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      dragging = true;
      startY = e.clientY;
      startX = e.clientX;
      startVal = parseFloat(input.value);
      dial.setPointerCapture(e.pointerId);
      wrap.classList.add('is-dragging');
    });

    dial.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dy = startY - e.clientY;
      const dx = (e.clientX - startX) * 0.45;
      const sens = e.shiftKey ? 520 : 150;
      const delta = ((dy + dx) / sens) * (max - min);
      setValue(startVal + delta);
    });

    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      wrap.classList.remove('is-dragging');
    };
    dial.addEventListener('pointerup', endDrag);
    dial.addEventListener('pointercancel', endDrag);

    dial.addEventListener('wheel', (e) => {
      e.preventDefault();
      const dir = e.deltaY < 0 ? 1 : -1;
      const mult = e.shiftKey ? 1 : 2;
      setValue(parseFloat(input.value) + dir * step * mult);
    }, { passive: false });

    dial.addEventListener('dblclick', () => setValue(defVal));

    dial.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); setValue(parseFloat(input.value) + step); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); setValue(parseFloat(input.value) - step); }
      else if (e.key === 'Home') { e.preventDefault(); setValue(min); }
      else if (e.key === 'End') { e.preventDefault(); setValue(max); }
    });

    input.addEventListener('input', updateVisual);
    input.addEventListener('change', updateVisual);
    updateVisual();
    updaters.push(updateVisual);
  }

  let lastSync = 0;
  function syncLoop(ts) {
    if (ts - lastSync > 160) {
      lastSync = ts;
      for (const fn of updaters) fn();
    }
    requestAnimationFrame(syncLoop);
  }
  if (updaters.length > 0) requestAnimationFrame(syncLoop);
}

// ============================================================================
// FLOATING POPOVERS, DRAWERS & MODALS
// ============================================================================
function buildAppearancePopover() {
  let pop = document.getElementById('appearance-popover');
  if (pop) return pop;
  pop = el('div', { id: 'appearance-popover', className: 'floating-popover appearance-popover', hidden: 'true', role: 'dialog', 'aria-label': 'Observatório Dream — 6 Temas' });

  const head = el('div', { className: 'pop-head' });
  head.appendChild(el('span', { className: 'pop-title' }, 'Observatório Dream · 6 Temas'));
  const closeBtn = el('button', { type: 'button', className: 'icon-btn-sm', 'aria-label': 'Fechar' }, '×');
  closeBtn.addEventListener('click', () => { pop.hidden = true; });
  head.appendChild(closeBtn);
  pop.appendChild(head);

  const archRow = el('div', { className: 'shape-row' });
  for (const s of SHAPES) {
    const b = el('button', { type: 'button', className: 'shape-pill', dataset: { shapeId: s.id } }, s.label);
    b.addEventListener('click', () => applyShape(s.id));
    archRow.appendChild(b);
  }
  pop.appendChild(archRow);

  const grid = el('div', { className: 'theme-grid-2col' });
  for (const mode of ['dark', 'light']) {
    const col = el('div', { className: 'theme-col' });
    col.appendChild(el('div', { className: 'theme-col-title' }, mode === 'dark' ? 'Noturnos (4)' : 'Diurnos (2)'));
    for (const t of THEMES.filter((x) => x.mode === mode)) {
      const card = el('button', { type: 'button', className: 'theme-card', dataset: { themeId: t.id } });
      const sw = el('span', { className: 'theme-swatches' });
      for (const c of t.swatches) {
        const dot = el('span', { className: 'sw-dot' });
        dot.style.background = c;
        sw.appendChild(dot);
      }
      card.appendChild(sw);
      card.appendChild(el('span', { className: 'theme-name' }, t.label));
      card.addEventListener('click', () => applyDreamTheme(t.id));
      col.appendChild(card);
    }
    grid.appendChild(col);
  }
  pop.appendChild(grid);
  document.body.appendChild(pop);
  return pop;
}

function buildMoreMenu() {
  let pop = document.getElementById('more-menu-popover');
  if (pop) return pop;
  pop = el('div', { id: 'more-menu-popover', className: 'floating-popover more-menu-popover', hidden: 'true', role: 'menu' });

  const z1 = el('div', { className: 'menu-zone' });
  z1.appendChild(el('div', { className: 'menu-zone-title' }, 'Visual & Acessibilidade'));
  const btnMode = el('button', { type: 'button', className: 'menu-item' }, 'Alternar Claro / Escuro');
  btnMode.addEventListener('click', () => {
    const cur = document.documentElement.dataset.mode || 'dark';
    applyDreamTheme(cur === 'dark' ? 'solar_caustic' : 'abyssal_dichroic');
  });
  const btnCb = el('button', { type: 'button', id: 'menu-toggle-cb', className: 'menu-item', 'aria-pressed': 'false' }, 'Alto Contraste / Daltônico');
  btnCb.addEventListener('click', () => applyColorblind(document.documentElement.dataset.colorblind !== '1'));
  const btnZen = el('button', { type: 'button', className: 'menu-item' }, 'Modo Foco Imersivo (F)');
  btnZen.addEventListener('click', () => { pop.hidden = true; toggleZen(); });
  z1.append(btnMode, btnCb, btnZen);

  const z2 = el('div', { className: 'menu-zone' });
  z2.appendChild(el('div', { className: 'menu-zone-title' }, 'Guia & Sessão'));
  const btnGuide = el('button', { type: 'button', className: 'menu-item' }, 'Guia Rápido & Atalhos (?)');
  btnGuide.addEventListener('click', () => { pop.hidden = true; openHelpModal(); });
  z2.appendChild(btnGuide);

  const z3 = el('div', { className: 'menu-zone menu-badge-zone' });
  z3.appendChild(el('span', { className: 'menu-eco-badge' }, 'SAYR DREAM SUITE · OBSERVATORY v3.6'));

  pop.append(z1, z2, z3);
  document.body.appendChild(pop);
  return pop;
}

function buildHelpModal(slug) {
  let modal = document.getElementById('atelier-help-modal');
  if (modal) return modal;
  const info = APP_GUIDE[slug] || APP_GUIDE['sayr-tape'];
  modal = el('div', { id: 'atelier-help-modal', className: 'atelier-modal-backdrop', hidden: 'true', role: 'dialog', 'aria-modal': 'true' });
  const card = el('div', { className: 'atelier-modal-card' });

  const head = el('div', { className: 'pop-head' });
  head.appendChild(el('h2', { className: 'modal-title' }, info.title));
  const close = el('button', { type: 'button', className: 'icon-btn-sm', 'aria-label': 'Fechar' }, '×');
  close.addEventListener('click', () => { modal.hidden = true; });
  head.appendChild(close);

  card.appendChild(head);
  card.appendChild(el('p', { className: 'modal-tagline' }, info.tagline));

  const grid = el('div', { className: 'modal-steps-grid' });
  for (const [t, d] of info.steps) {
    const s = el('div', { className: 'modal-step-card' });
    s.appendChild(el('strong', {}, t));
    s.appendChild(el('p', {}, d));
    grid.appendChild(s);
  }
  card.appendChild(grid);

  const sc = el('div', { className: 'modal-shortcuts' });
  for (const [k, label] of info.shortcuts) {
    const row = el('div', { className: 'sc-pill' });
    row.appendChild(el('kbd', {}, k));
    row.appendChild(el('span', {}, label));
    sc.appendChild(row);
  }
  card.appendChild(sc);

  modal.addEventListener('click', (e) => { if (e.target === modal) modal.hidden = true; });
  modal.appendChild(card);
  document.body.appendChild(modal);
  return modal;
}

function openHelpModal() {
  const slug = document.body.dataset.appSlug || 'sayr-tape';
  const m = buildHelpModal(slug);
  m.hidden = false;
}

function toggleZen() {
  const next = !document.body.classList.contains('is-zen');
  document.body.classList.toggle('is-zen', next);
  const exitBtn = document.getElementById('btn-zen-exit');
  if (exitBtn) exitBtn.hidden = !next;
  window.dispatchEvent(new Event('resize'));
}

function initDrawers() {
  const toggles = [...document.querySelectorAll('[data-drawer-toggle]')];
  const drawers = [...document.querySelectorAll('.dream-drawer')];

  function closeAllDrawers(exceptId = null) {
    for (const d of drawers) {
      if (d.id !== exceptId) d.hidden = true;
    }
    for (const t of toggles) {
      t.classList.toggle('is-active', t.dataset.drawerToggle === exceptId && !document.getElementById(exceptId)?.hidden);
    }
  }

  for (const btn of toggles) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const targetId = btn.dataset.drawerToggle;
      const drawer = document.getElementById(targetId);
      if (!drawer) return;
      const willOpen = drawer.hidden;
      closeAllDrawers(willOpen ? targetId : null);
      drawer.hidden = !willOpen;
      btn.classList.toggle('is-active', willOpen);
    });
  }

  for (const btn of document.querySelectorAll('[data-drawer-close]')) {
    btn.addEventListener('click', () => closeAllDrawers(null));
  }

  document.addEventListener('click', (e) => {
    const insideDrawer = e.target.closest('.dream-drawer, [data-drawer-toggle]');
    if (!insideDrawer) closeAllDrawers(null);
  });

  return { closeAllDrawers };
}

export function initSayrShell() {
  // Detecta se está rodando embutido na Sayr Dream Suite para eliminar redundância de cabeçalho
  try {
    if (window.self !== window.top) document.body.classList.add('in-dream-suite');
  } catch { /* cross-origin safe */ }

  const initialTheme = getStored(KEY_SUITE_THEME, '') || getStored(KEY_THEME, 'abyssal_dichroic');
  applyDreamTheme(initialTheme);
  applyShape(getStored(KEY_SHAPE, 'fluid'));
  applyColorblind(getStored(KEY_CB, '0') === '1');

  // Escuta direta de postMessage da Suite (garante sync instantâneo mesmo antes do BroadcastChannel)
  window.addEventListener('message', (ev) => {
    if (ev.origin !== window.location.origin) return;
    const msg = ev.data;
    if (msg && msg.type === 'theme-sync' && msg.theme) {
      applyDreamTheme(msg.theme);
    }
  });

  const appPop = buildAppearancePopover();
  const morePop = buildMoreMenu();
  const { closeAllDrawers } = initDrawers();

  const btnApp = document.getElementById('btn-appearance');
  const btnMore = document.getElementById('btn-more-menu');
  const btnHelp = document.getElementById('btn-help-modal');
  const btnFocus = document.getElementById('btn-stage-focus');
  const btnZenExit = document.getElementById('btn-zen-exit');

  // Compartimentação da barra de performance (sayr-studio-bar) em 1 clique
  const utilityCluster = document.querySelector('.utility-cluster');
  if (utilityCluster && !document.getElementById('btn-studio-bar-toggle')) {
    const btnStudio = el('button', {
      type: 'button',
      id: 'btn-studio-bar-toggle',
      className: 'btn-sigil btn-studio-toggle',
      title: 'Mostrar/ocultar barra de performance (Rec WAV, Cenas A–D, Morph, MIDI, 3D)',
      'aria-pressed': 'false'
    }, '✦ Estúdio');
    btnStudio.addEventListener('click', () => {
      const open = document.body.classList.toggle('studio-bar-open');
      btnStudio.classList.toggle('is-active', open);
      btnStudio.setAttribute('aria-pressed', String(open));
      window.dispatchEvent(new Event('resize'));
    });
    utilityCluster.insertBefore(btnStudio, utilityCluster.firstChild);
  }

  if (btnApp) {
    btnApp.addEventListener('click', (e) => {
      e.stopPropagation();
      morePop.hidden = true;
      appPop.hidden = !appPop.hidden;
    });
  }
  if (btnMore) {
    btnMore.addEventListener('click', (e) => {
      e.stopPropagation();
      appPop.hidden = true;
      morePop.hidden = !morePop.hidden;
    });
  }
  if (btnHelp) btnHelp.addEventListener('click', () => openHelpModal());
  if (btnFocus) btnFocus.addEventListener('click', () => toggleZen());
  if (btnZenExit) btnZenExit.addEventListener('click', () => toggleZen());

  document.addEventListener('click', (e) => {
    if (!e.target.closest('#appearance-popover, #btn-appearance')) appPop.hidden = true;
    if (!e.target.closest('#more-menu-popover, #btn-more-menu')) morePop.hidden = true;
  });

  const selDemo = document.getElementById('sel-demo-preset');
  const recipeBtns = [...document.querySelectorAll('[data-quick-demo]')];
  for (const btn of recipeBtns) {
    btn.addEventListener('click', () => {
      if (!selDemo) return;
      selDemo.value = btn.dataset.quickDemo;
      selDemo.dispatchEvent(new Event('change', { bubbles: true }));
      recipeBtns.forEach((x) => x.classList.toggle('is-active', x === btn));
    });
  }

  document.addEventListener('keydown', (e) => {
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target?.tagName)) return;
    if (e.key === 'Escape') {
      appPop.hidden = true;
      morePop.hidden = true;
      const m = document.getElementById('atelier-help-modal');
      if (m) m.hidden = true;
      closeAllDrawers(null);
      if (document.body.classList.contains('is-zen')) toggleZen();
    } else if (e.key === '?') {
      e.preventDefault();
      openHelpModal();
    } else if ((e.key === 'f' || e.key === 'F') && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      toggleZen();
    } else if ((e.key === 't' || e.key === 'T') && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      morePop.hidden = true;
      appPop.hidden = !appPop.hidden;
    }
  });

  initControlHierarchy();
  initArcKnobs();
}

export function showToast(msg) {
  let host = document.getElementById('sayr-toast-host');
  if (!host) {
    host = el('div', { id: 'sayr-toast-host', className: 'sayr-toast-host' });
    document.body.appendChild(host);
  }
  const t = el('div', { className: 'sayr-toast' }, msg);
  host.appendChild(t);
  setTimeout(() => {
    t.classList.add('is-fading');
    setTimeout(() => t.remove(), 260);
  }, 2400);
}
