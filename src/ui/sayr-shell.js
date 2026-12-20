/* Sayr Instrumentarium Standalone Shell — Zero innerHTML, Strict CSP */
const UI_STORAGE_KEY = 'sayr-lab:appearance:v1';

const THEMES = [
  { id: 'damascus_oud', label: 'Damascus Oud', scheme: 'dark' },
  { id: 'cairo_night', label: 'Cairo Night', scheme: 'dark' },
  { id: 'isfahan_lapis', label: 'Isfahan Lapis', scheme: 'dark' },
  { id: 'chiaroscuro', label: 'Chiaroscuro', scheme: 'dark' },
  { id: 'fez_ivory', label: 'Fez Ivory', scheme: 'light' },
  { id: 'bosphorus_day', label: 'Bosphorus Day', scheme: 'light' }
];

const SHAPES = [
  { id: 'fluid', label: 'Fluid · Roseta' },
  { id: 'faceted', label: 'Faceted · Astrolábio' },
  { id: 'editorial', label: 'Editorial · Filigrana' },
  { id: 'monolith', label: 'Monolith · Precisão' }
];

function applyAppearance(themeId, shapeId) {
  const theme = THEMES.find((t) => t.id === themeId) || THEMES[0];
  const shape = SHAPES.find((s) => s.id === shapeId) || SHAPES[0];
  const root = document.documentElement;
  root.setAttribute('data-sayr-theme', theme.id);
  root.setAttribute('data-color-scheme', theme.scheme);
  root.setAttribute('data-shape', shape.id);
  try {
    localStorage.setItem(UI_STORAGE_KEY, JSON.stringify({ theme: theme.id, shape: shape.id }));
  } catch { /* ignore */ }
  window.dispatchEvent(new Event('resize'));
}

export function initSayrShell() {
  let saved = { theme: 'damascus_oud', shape: 'fluid' };
  try {
    const raw = localStorage.getItem(UI_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.theme) saved.theme = parsed.theme;
      if (parsed?.shape) saved.shape = parsed.shape;
    }
  } catch { /* ignore */ }
  applyAppearance(saved.theme, saved.shape);

  // Appearance popover
  const btnApp = document.getElementById('btn-appearance');
  const pop = document.getElementById('appearance-popover');
  const selTheme = document.getElementById('sel-sayr-theme');
  const selShape = document.getElementById('sel-sayr-shape');

  if (selTheme) {
    selTheme.textContent = '';
    for (const t of THEMES) {
      const opt = document.createElement('option');
      opt.value = t.id;
      opt.textContent = t.label;
      if (t.id === saved.theme) opt.selected = true;
      selTheme.appendChild(opt);
    }
    selTheme.addEventListener('change', () => {
      saved.theme = selTheme.value;
      applyAppearance(saved.theme, saved.shape);
    });
  }

  if (selShape) {
    selShape.textContent = '';
    for (const s of SHAPES) {
      const opt = document.createElement('option');
      opt.value = s.id;
      opt.textContent = s.label;
      if (s.id === saved.shape) opt.selected = true;
      selShape.appendChild(opt);
    }
    selShape.addEventListener('change', () => {
      saved.shape = selShape.value;
      applyAppearance(saved.theme, saved.shape);
    });
  }

  if (btnApp && pop) {
    const togglePop = (open) => {
      const next = typeof open === 'boolean' ? open : pop.hidden;
      pop.hidden = !next;
      btnApp.setAttribute('aria-expanded', String(next));
      btnApp.classList.toggle('is-active', next);
    };
    btnApp.addEventListener('click', (e) => {
      e.stopPropagation();
      togglePop();
    });
    document.addEventListener('click', (e) => {
      if (!pop.hidden && !pop.contains(e.target) && e.target !== btnApp) togglePop(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !pop.hidden) togglePop(false);
    });
  }

  // Deck tabs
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
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  };
  for (const t of tabs) {
    t.addEventListener('click', () => activateTab(t.getAttribute('data-deck-tab')));
  }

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
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.body.dataset.zen === 'true') setFocusMode(false);
  });
}
