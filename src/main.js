import { initSayrShell } from './ui/sayr-shell.js';
import { encodeWavArrayBufferFromChannels, triggerBlobDownload } from './core/wav-encoder.js';
import {
  MAX_PARTIALS,
  evaluateScoreAtTime,
  exportScoreToSvg,
  parseScoreFromSvg,
  renderOpticScoreOffline,
  snapYToGuide
} from './dsp/optic-score-model.js';
import { OPTIC_DEMO_PRESETS } from './dsp/optic-demo-presets.js';
import { OpticCanvasView } from './ui/optic-canvas.js';
import {
  MasterWavRecorder,
  SayrSyncBridge,
  mountStudioPerformanceBar
} from './core/sayr-studio-bridge.js';
import { Binaural3DStage, LiveAudioInput, exportSfzBundle, mountWave4SuiteBridge, quantizeFreqToScalaTable } from './core/sayr-wave4-engine.js';

const APP_SLUG = 'sayr-optic';
const SESSION_KEY = 'sayr-optic:session:v1';
const syncBridge = new SayrSyncBridge(APP_SLUG);
const masterRecorder = new MasterWavRecorder(APP_SLUG);
const binauralStage = new Binaural3DStage();
const liveInput = new LiveAudioInput();
let sessionSaveTimer = null;
const MAX_HISTORY = 40;

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('[SW] Registro falhou:', err);
    });
  });
}

const state = {
  playing: false,
  playMode: 'loop',
  playDir: 1,
  speed: 1.0,
  brushAmp: 1.0,
  smoothing: 0.25,
  inkLife: 0.25,
  tool: 'edit',
  selectedIndex: 0,
  timbre: 'sine',
  guide: 'harmonics',
  snapToGuide: false,
  durationSec: 10,
  playhead: 0,
  customTuningTable: null,
  customTuningName: null,
  bleActiveNotes: new Map(),
  layerGains: { sine: 1, odd: 1, noise: 1 },
  strokes: [
    {
      tool: 'line',
      timbre: 'sine',
      amp: 1.0,
      pan: -0.25,
      vibrato: 0.15,
      points: [
        { x: 0.08, y: 0.68 },
        { x: 0.35, y: 0.56 },
        { x: 0.65, y: 0.61 },
        { x: 0.92, y: 0.45 }
      ]
    },
    {
      tool: 'line',
      timbre: 'odd',
      amp: 0.9,
      pan: 0.25,
      vibrato: 0.1,
      points: [
        { x: 0.18, y: 0.42 },
        { x: 0.52, y: 0.34 },
        { x: 0.85, y: 0.40 }
      ]
    }
  ]
};

const undoStack = [];
const redoStack = [];

let audioCtx = null;
let workletNode = null;
let refSampleSource = null;
let lastFrameMs = performance.now();

const canvasEl = document.getElementById('primary-canvas');
const elStatus = document.getElementById('status-pill');
const btnAudio = document.getElementById('btn-audio-toggle');
const btnExportPng = document.getElementById('btn-export-png');
const btnExportWav = document.getElementById('btn-export');
const btnExportSvg = document.getElementById('btn-export-svg');
const btnClear = document.getElementById('btn-clear');
const btnUndo = document.getElementById('btn-undo');
const btnRedo = document.getElementById('btn-redo');
const btnFlipY = document.getElementById('btn-flip-y');
const btnReverseX = document.getElementById('btn-reverse-x');
const btnShiftDown = document.getElementById('btn-shift-down');
const btnShiftUp = document.getElementById('btn-shift-up');
const btnCanon = document.getElementById('btn-canon');
const btnMirrorX = document.getElementById('btn-mirror-x');
const btnGenChord = document.getElementById('btn-gen-chord');
const btnExportPack = document.getElementById('btn-export-pack');
const inpSayrPack = document.getElementById('inp-sayrpack');
const fileSvg = document.getElementById('file-svg');
const fileImageScore = document.getElementById('file-image-score');
const selDemoPreset = document.getElementById('sel-demo-preset');
const selOpticSample = document.getElementById('sel-optic-sample');
const toolButtons = Array.from(document.querySelectorAll('#tool-pills button[data-tool]'));
const selTimbre = document.getElementById('sel-timbre');
const selGuide = document.getElementById('sel-guide');
const chkSnap = document.getElementById('chk-snap');
const selPlayMode = document.getElementById('sel-playmode');
const rngDur = document.getElementById('rng-dur');
const valDur = document.getElementById('val-dur');
const rngSpeed = document.getElementById('rng-speed');
const valSpeed = document.getElementById('val-speed');
const rngSmooth = document.getElementById('rng-smooth');
const valSmooth = document.getElementById('val-smooth');
const rngInkLife = document.getElementById('rng-ink-life');
const valInkLife = document.getElementById('val-ink-life');
const rngBrushAmp = document.getElementById('rng-brush-amp');
const valBrushAmp = document.getElementById('val-brush-amp');
const rngGainSine = document.getElementById('rng-gain-sine');
const rngGainOdd = document.getElementById('rng-gain-odd');
const rngGainNoise = document.getElementById('rng-gain-noise');
const valGainSine = document.getElementById('val-gain-sine');
const valGainOdd = document.getElementById('val-gain-odd');
const valGainNoise = document.getElementById('val-gain-noise');
const elInspector = document.getElementById('stroke-inspector');
const selEditTimbre = document.getElementById('sel-edit-timbre');
const rngEditAmp = document.getElementById('rng-edit-amp');
const valEditAmp = document.getElementById('val-edit-amp');
const rngEditPan = document.getElementById('rng-edit-pan');
const valEditPan = document.getElementById('val-edit-pan');
const rngEditVib = document.getElementById('rng-edit-vib');
const valEditVib = document.getElementById('val-edit-vib');
const btnEditQuantize = document.getElementById('btn-edit-quantize');
const btnEditDup = document.getElementById('btn-edit-dup');
const btnEditFlip = document.getElementById('btn-edit-flip');
const btnEditEcho = document.getElementById('btn-edit-echo');
const btnEditRetro = document.getElementById('btn-edit-retro');
const btnEditHarm24 = document.getElementById('btn-edit-harm24');
const btnEditDel = document.getElementById('btn-edit-del');

function setTool(toolId) {
  state.tool = toolId;
  for (const b of toolButtons) {
    const active = b.dataset.tool === toolId;
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-pressed', String(active));
  }
  canvasEl.style.cursor = toolId === 'edit' ? 'pointer' : 'crosshair';
  syncStrokeInspector();
}

for (const b of toolButtons) {
  b.addEventListener('click', () => setTool(b.dataset.tool));
}

function formatPan(p) {
  return Math.abs(p) < 0.05 ? 'C' : p < 0 ? `L${Math.round(-p * 100)}` : `R${Math.round(p * 100)}`;
}

function syncStrokeInspector() {
  if (!elInspector) return;
  const s = state.strokes[state.selectedIndex];
  if (!s) {
    elInspector.hidden = true;
    return;
  }
  elInspector.hidden = false;
  if (selEditTimbre) selEditTimbre.value = s.timbre || 'sine';
  const pct = Math.round((s.amp ?? 1.0) * 100);
  if (rngEditAmp) rngEditAmp.value = String(pct);
  if (valEditAmp) valEditAmp.textContent = `${pct}%`;
  const pan = Number.isFinite(s.pan) ? s.pan : 0;
  if (rngEditPan) rngEditPan.value = String(pan);
  if (valEditPan) valEditPan.textContent = formatPan(pan);
  const vib = Number.isFinite(s.vibrato) ? s.vibrato : 0;
  if (rngEditVib) rngEditVib.value = String(vib);
  if (valEditVib) valEditVib.textContent = `${Math.round(vib * 100)}%`;
}

function setStatus(t) { if (elStatus) elStatus.textContent = t; }

function saveSessionDebounced() {
  clearTimeout(sessionSaveTimer);
  sessionSaveTimer = setTimeout(() => {
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify({
        strokes: state.strokes,
        durationSec: state.durationSec,
        speed: state.speed,
        playMode: state.playMode,
        guide: state.guide,
        layerGains: state.layerGains,
        smoothing: state.smoothing,
        inkLife: state.inkLife
      }));
    } catch { /* ignore */ }
  }, 250);
}

function restoreSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (Array.isArray(saved?.strokes) && saved.strokes.length > 0) {
      state.strokes = cloneStrokes(saved.strokes);
      state.selectedIndex = 0;
    }
    if (typeof saved?.durationSec === 'number' && Number.isFinite(saved.durationSec)) {
      state.durationSec = saved.durationSec;
      rngDur.value = String(saved.durationSec);
      valDur.textContent = `${saved.durationSec}s`;
    }
    if (typeof saved?.speed === 'number' && Number.isFinite(saved.speed)) {
      state.speed = saved.speed;
      rngSpeed.value = String(saved.speed);
      valSpeed.textContent = `${saved.speed.toFixed(2)}×`;
    }
    if (saved?.playMode) { state.playMode = saved.playMode; selPlayMode.value = saved.playMode; }
    if (saved?.guide) { state.guide = saved.guide; selGuide.value = saved.guide; }
    if (saved?.layerGains && typeof saved.layerGains === 'object') {
      state.layerGains = { ...state.layerGains, ...saved.layerGains };
      rngGainSine.value = String(Math.round(state.layerGains.sine * 100));
      valGainSine.textContent = `${rngGainSine.value}%`;
      rngGainOdd.value = String(Math.round(state.layerGains.odd * 100));
      valGainOdd.textContent = `${rngGainOdd.value}%`;
      rngGainNoise.value = String(Math.round(state.layerGains.noise * 100));
      valGainNoise.textContent = `${rngGainNoise.value}%`;
    }
    if (typeof saved?.smoothing === 'number' && Number.isFinite(saved.smoothing)) {
      state.smoothing = Math.max(0, Math.min(1, saved.smoothing));
      if (rngSmooth) rngSmooth.value = String(Math.round(state.smoothing * 100));
      if (valSmooth) valSmooth.textContent = `${Math.round(state.smoothing * 100)}%`;
    }
    if (typeof saved?.inkLife === 'number' && Number.isFinite(saved.inkLife)) {
      state.inkLife = Math.max(0, Math.min(1, saved.inkLife));
      if (rngInkLife) rngInkLife.value = String(Math.round(state.inkLife * 100));
      if (valInkLife) valInkLife.textContent = `${Math.round(state.inkLife * 100)}%`;
    }
  } catch { /* ignore */ }
}

function cloneStrokes(strokes) {
  return strokes.map((s) => ({
    tool: s.tool,
    timbre: s.timbre,
    amp: s.amp ?? 1.0,
    pan: s.pan ?? 0,
    vibrato: s.vibrato ?? 0,
    points: s.points.map((p) => ({ x: p.x, y: p.y }))
  }));
}

function updateHistoryButtons() {
  btnUndo.disabled = undoStack.length === 0;
  btnRedo.disabled = redoStack.length === 0;
  saveSessionDebounced();
}

function pushHistorySnapshot() {
  undoStack.push(cloneStrokes(state.strokes));
  if (undoStack.length > MAX_HISTORY) undoStack.shift();
  redoStack.length = 0;
  updateHistoryButtons();
}

function undo() {
  if (undoStack.length === 0) return;
  redoStack.push(cloneStrokes(state.strokes));
  state.strokes = undoStack.pop();
  if (state.selectedIndex >= state.strokes.length) state.selectedIndex = state.strokes.length - 1;
  syncStrokeInspector();
  updateHistoryButtons();
  setStatus('Ação desfeita');
}

function redo() {
  if (redoStack.length === 0) return;
  undoStack.push(cloneStrokes(state.strokes));
  state.strokes = redoStack.pop();
  if (state.selectedIndex >= state.strokes.length) state.selectedIndex = state.strokes.length - 1;
  syncStrokeInspector();
  updateHistoryButtons();
  setStatus('Ação refeita');
}

async function ensureAudio() {
  if (!audioCtx) {
    audioCtx = new AudioContext({ latencyHint: 'interactive' });
    await audioCtx.audioWorklet.addModule('./src/dsp/sayr-optic-processor.js');
    workletNode = new AudioWorkletNode(audioCtx, 'sayr-optic-processor', {
      numberOfOutputs: 1, outputChannelCount: [2]
    });
    const stageOut = binauralStage.attach(audioCtx, workletNode, audioCtx.destination);
    await masterRecorder.attach(audioCtx, stageOut);
    workletNode.port.postMessage({ type: 'setLayerGains', gains: state.layerGains });
    workletNode.port.postMessage({ type: 'setSmoothing', value: state.smoothing });
    workletNode.port.postMessage({ type: 'setInkLife', value: state.inkLife });
  }
  if (audioCtx.state !== 'running') await audioCtx.resume();
}

async function toggleAudio() {
  await ensureAudio();
  state.playing = !state.playing;
  btnAudio.textContent = state.playing ? '❚❚ Pausar' : '▶ Sintetizar Luz';
  setStatus(state.playing ? 'Lendo partitura' : 'Pausado');
  if (!state.playing) workletNode?.port.postMessage({ type: 'silence' });
}

async function applyDemoPreset(presetId) {
  const preset = OPTIC_DEMO_PRESETS[presetId];
  if (!preset) return;
  pushHistorySnapshot();
  state.strokes = cloneStrokes(preset.strokes);
  state.selectedIndex = state.strokes.length > 0 ? 0 : -1;
  syncStrokeInspector();
  state.guide = preset.guide;
  selGuide.value = preset.guide;
  state.playMode = preset.playMode;
  selPlayMode.value = preset.playMode;
  state.playDir = 1;
  state.playhead = 0;
  state.durationSec = preset.durationSec;
  rngDur.value = String(preset.durationSec);
  valDur.textContent = `${preset.durationSec}s`;
  state.speed = preset.speed;
  rngSpeed.value = String(preset.speed);
  valSpeed.textContent = `${preset.speed.toFixed(2)}×`;
  if (typeof preset.inkLife === 'number') {
    state.inkLife = preset.inkLife;
    if (rngInkLife) rngInkLife.value = String(Math.round(preset.inkLife * 100));
    if (valInkLife) valInkLife.textContent = `${Math.round(preset.inkLife * 100)}%`;
  }
  state.layerGains = { ...preset.layerGains };
  rngGainSine.value = String(Math.round(state.layerGains.sine * 100));
  valGainSine.textContent = `${rngGainSine.value}%`;
  rngGainOdd.value = String(Math.round(state.layerGains.odd * 100));
  valGainOdd.textContent = `${rngGainOdd.value}%`;
  rngGainNoise.value = String(Math.round(state.layerGains.noise * 100));
  valGainNoise.textContent = `${rngGainNoise.value}%`;

  await ensureAudio();
  workletNode?.port.postMessage({ type: 'setLayerGains', gains: state.layerGains });
  workletNode?.port.postMessage({ type: 'setInkLife', value: state.inkLife });
  state.playing = true;
  btnAudio.textContent = '❚❚ Pausar';
  setStatus(`Artefato: ${preset.label}`);
}

const canvasView = new OpticCanvasView(
  canvasEl,
  () => state,
  {
    onBeforeMutate: () => pushHistorySnapshot(),
    onMutated: () => updateHistoryButtons(),
    onSelectChange: () => syncStrokeInspector(),
    onEditAudition: (freq, stroke) => {
      if (state.playing) return;
      ensureAudio().then(() => {
        workletNode?.port.postMessage({
          type: 'setPartials',
          partials: [{
            freq,
            amp: 0.22 * (stroke.amp ?? 1.0),
            timbre: stroke.timbre || 'sine',
            pan: stroke.pan ?? 0,
            vibrato: stroke.vibrato ?? 0
          }]
        });
        setStatus(`Editando ${Math.round(freq)} Hz`);
      }).catch(() => {});
    },
    onEditAuditionEnd: () => {
      if (!state.playing) workletNode?.port.postMessage({ type: 'silence' });
    },
    onScrub: async (xNorm) => {
      state.playhead = xNorm;
      await ensureAudio();
      const rawPartials = evaluateScoreAtTime(state.strokes, state.playhead, MAX_PARTIALS);
      const partials = state.customTuningTable
        ? rawPartials.map((p) => ({ ...p, freq: quantizeFreqToScalaTable(p.freq, state.customTuningTable) }))
        : rawPartials;
      workletNode?.port.postMessage({ type: 'setPartials', partials });
    }
  }
);

function tick(nowMs) {
  const dt = Math.min(0.05, (nowMs - lastFrameMs) / 1000);
  lastFrameMs = nowMs;

  if (state.playing && state.playMode !== 'scrub') {
    const step = (dt * state.speed) / state.durationSec;
    if (state.playMode === 'pingpong') {
      state.playhead += step * state.playDir;
      if (state.playhead >= 1) { state.playhead = 1; state.playDir = -1; }
      else if (state.playhead <= 0) { state.playhead = 0; state.playDir = 1; }
    } else {
      state.playhead += step;
      if (state.playhead >= 1) {
        if (state.playMode === 'loop') state.playhead -= 1;
        else {
          state.playhead = 0;
          state.playing = false;
          btnAudio.textContent = '▶ Sintetizar Luz';
          workletNode?.port.postMessage({ type: 'silence' });
          setStatus('Fim da partitura');
        }
      }
    }

    if (state.playing) {
      const rawPartials = evaluateScoreAtTime(state.strokes, state.playhead, MAX_PARTIALS);
      const scorePartials = state.customTuningTable
        ? rawPartials.map((p) => ({ ...p, freq: quantizeFreqToScalaTable(p.freq, state.customTuningTable) }))
        : rawPartials;
      const blePartials = Array.from(state.bleActiveNotes.values());
      const partials = blePartials.length > 0 ? [...scorePartials.slice(0, Math.max(0, MAX_PARTIALS - blePartials.length)), ...blePartials] : scorePartials;
      workletNode?.port.postMessage({ type: 'setPartials', partials });
      setStatus(`${partials.length}/${MAX_PARTIALS} parciais${state.customTuningName ? ` · ${state.customTuningName}` : ''}`);
    }
  }

  canvasView.draw();
  requestAnimationFrame(tick);
}

// ── Onda 2: Imagem (PNG/JPG/WEBP) → Partitura Espectral Editável ──
async function extractStrokesFromImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Falha ao decodificar imagem'));
      el.src = url;
    });
    const W = 72;
    const H = 56;
    const off = document.createElement('canvas');
    off.width = W;
    off.height = H;
    const ctx = off.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, W, H);
    const { data } = ctx.getImageData(0, 0, W, H);

    // Extrai até 5 cristas luminosas por coluna e encadeia em traços editáveis
    const tracks = [];
    const maxTracks = 5;
    for (let x = 0; x < W; x++) {
      const peaks = [];
      for (let y = 2; y < H - 2; y++) {
        const idx = (y * W + x) * 4;
        const r = data[idx] / 255;
        const g = data[idx + 1] / 255;
        const b = data[idx + 2] / 255;
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        if (lum < 0.28) continue;
        const upIdx = ((y - 1) * W + x) * 4;
        const dnIdx = ((y + 1) * W + x) * 4;
        const lumUp = (0.299 * data[upIdx] + 0.587 * data[upIdx + 1] + 0.114 * data[upIdx + 2]) / 255;
        const lumDn = (0.299 * data[dnIdx] + 0.587 * data[dnIdx + 1] + 0.114 * data[dnIdx + 2]) / 255;
        if (lum >= lumUp && lum >= lumDn) {
          const timbre = b > r * 1.15 && b > g ? 'noise' : g > r * 1.05 ? 'odd' : 'sine';
          peaks.push({ yNorm: y / (H - 1), lum, timbre });
        }
      }
      peaks.sort((a, b) => b.lum - a.lum);
      const topPeaks = peaks.slice(0, maxTracks);
      const xNorm = 0.04 + (x / (W - 1)) * 0.92;

      for (const pk of topPeaks) {
        let matched = null;
        let bestDist = 0.085;
        for (const tr of tracks) {
          if (x - tr.lastCol > 2) continue;
          const lastPt = tr.points[tr.points.length - 1];
          const d = Math.abs(lastPt.y - pk.yNorm);
          if (d < bestDist) { bestDist = d; matched = tr; }
        }
        if (matched) {
          matched.points.push({ x: Number(xNorm.toFixed(4)), y: Number(pk.yNorm.toFixed(4)) });
          matched.lastCol = x;
          matched.lumSum += pk.lum;
        } else {
          tracks.push({
            tool: 'line',
            timbre: pk.timbre,
            lastCol: x,
            lumSum: pk.lum,
            points: [{ x: Number(xNorm.toFixed(4)), y: Number(pk.yNorm.toFixed(4)) }]
          });
        }
      }
    }

    const strokes = tracks
      .filter((tr) => tr.points.length >= 3)
      .sort((a, b) => b.points.length - a.points.length)
      .slice(0, 14)
      .map((tr, i) => ({
        tool: 'line',
        timbre: tr.timbre,
        amp: Number(Math.max(0.45, Math.min(1.25, (tr.lumSum / tr.points.length) * 1.25)).toFixed(2)),
        pan: Number((((i % 5) / 4) * 1.1 - 0.55).toFixed(2)),
        vibrato: 0.12,
        points: tr.points
      }));

    if (strokes.length === 0) throw new Error('Nenhuma crista luminosa encontrada');
    return strokes;
  } finally {
    URL.revokeObjectURL(url);
  }
}

btnAudio.addEventListener('click', toggleAudio);
selDemoPreset.addEventListener('change', () => {
  if (selDemoPreset.value) applyDemoPreset(selDemoPreset.value);
});

selOpticSample?.addEventListener('change', async () => {
  const file = selOpticSample.value;
  if (refSampleSource) { try { refSampleSource.stop(); } catch {} refSampleSource.disconnect(); refSampleSource = null; }
  if (!file) return;
  try {
    await ensureAudio();
    const res = await fetch(`./assets/samples/${file}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const decoded = await audioCtx.decodeAudioData(await res.arrayBuffer());
    refSampleSource = audioCtx.createBufferSource();
    refSampleSource.buffer = decoded;
    refSampleSource.connect(audioCtx.destination);
    refSampleSource.onended = () => { setStatus('Ref. WAV finalizada'); };
    refSampleSource.start(0);
    setStatus(`Ouvindo ref: ${file}`);
  } catch {
    setStatus('Erro ao carregar WAV ref');
  }
});

selEditTimbre?.addEventListener('change', () => {
  const s = state.strokes[state.selectedIndex];
  if (!s) return;
  pushHistorySnapshot();
  s.timbre = selEditTimbre.value;
  setStatus('Timbre da onda atualizado');
});

rngEditAmp?.addEventListener('input', () => {
  const s = state.strokes[state.selectedIndex];
  if (!s) return;
  const pct = Number(rngEditAmp.value) || 100;
  s.amp = pct / 100;
  if (valEditAmp) valEditAmp.textContent = `${pct}%`;
  saveSessionDebounced();
});

rngEditPan?.addEventListener('input', () => {
  const s = state.strokes[state.selectedIndex];
  if (!s) return;
  s.pan = Number(rngEditPan.value) || 0;
  if (valEditPan) valEditPan.textContent = formatPan(s.pan);
  saveSessionDebounced();
});

rngEditVib?.addEventListener('input', () => {
  const s = state.strokes[state.selectedIndex];
  if (!s) return;
  s.vibrato = Number(rngEditVib.value) || 0;
  if (valEditVib) valEditVib.textContent = `${Math.round(s.vibrato * 100)}%`;
  saveSessionDebounced();
});

btnEditQuantize?.addEventListener('click', () => {
  const s = state.strokes[state.selectedIndex];
  if (!s) return;
  pushHistorySnapshot();
  const guide = state.guide === 'free' ? 'microtonal' : state.guide;
  for (const p of s.points) p.y = snapYToGuide(p.y, guide);
  setStatus(`Onda quantizada (${guide})`);
});

btnEditDup?.addEventListener('click', () => {
  const s = state.strokes[state.selectedIndex];
  if (!s) return;
  pushHistorySnapshot();
  const copy = {
    tool: s.tool,
    timbre: s.timbre,
    amp: s.amp ?? 1.0,
    pan: s.pan ?? 0,
    vibrato: s.vibrato ?? 0,
    points: s.points.map((p) => ({ x: Math.min(0.98, p.x + 0.04), y: Math.max(0.02, p.y - 0.04) }))
  };
  state.strokes.push(copy);
  state.selectedIndex = state.strokes.length - 1;
  syncStrokeInspector();
  setStatus('Onda duplicada');
});

btnEditFlip?.addEventListener('click', () => {
  const s = state.strokes[state.selectedIndex];
  if (!s) return;
  pushHistorySnapshot();
  for (const p of s.points) p.y = 1 - p.y;
  setStatus('Onda invertida');
});

// ── Onda 1: Transformações Generativas de Traço ──
btnEditEcho?.addEventListener('click', () => {
  const s = state.strokes[state.selectedIndex];
  if (!s) return;
  pushHistorySnapshot();
  for (let k = 1; k <= 3; k++) {
    state.strokes.push({
      tool: s.tool,
      timbre: k === 2 ? 'odd' : s.timbre,
      amp: Number(Math.max(0.28, (s.amp ?? 1) * Math.pow(0.68, k)).toFixed(2)),
      pan: Math.max(-1, Math.min(1, (s.pan ?? 0) + (k % 2 === 0 ? -0.35 : 0.35))),
      vibrato: Math.min(1, (s.vibrato ?? 0) + k * 0.06),
      points: s.points.map((p) => ({
        x: Math.min(0.99, p.x + k * 0.075),
        y: Math.max(0.03, Math.min(0.97, p.y - k * 0.022))
      }))
    });
  }
  setStatus('Eco espectral (+3 camadas)');
});

btnEditRetro?.addEventListener('click', () => {
  const s = state.strokes[state.selectedIndex];
  if (!s || s.points.length < 2) return;
  pushHistorySnapshot();
  const minX = Math.min(...s.points.map((p) => p.x));
  const maxX = Math.max(...s.points.map((p) => p.x));
  for (const p of s.points) p.x = minX + (maxX - p.x);
  s.points.reverse();
  setStatus('Traço em retrógrado');
});

btnEditHarm24?.addEventListener('click', () => {
  const s = state.strokes[state.selectedIndex];
  if (!s) return;
  pushHistorySnapshot();
  // Intervalos 24-TET: terça neutra (+3.5 semitons), quinta justa (+7), sétima neutra (+10.5)
  const intervalsSemi = [3.5, 7, 10.5];
  const timbres = ['odd', 'sine', 'noise'];
  intervalsSemi.forEach((semi, idx) => {
    const dy = -(semi / (12 * 7));
    state.strokes.push({
      tool: s.tool,
      timbre: timbres[idx],
      amp: Number(Math.max(0.35, (s.amp ?? 1) * (0.72 - idx * 0.14)).toFixed(2)),
      pan: idx === 0 ? -0.45 : idx === 1 ? 0.45 : 0,
      vibrato: Math.min(1, (s.vibrato ?? 0.1) + 0.08),
      points: s.points.map((p) => ({ x: p.x, y: Math.max(0.02, Math.min(0.98, p.y + dy)) }))
    });
  });
  setStatus('Harmonizado em 24-TET (+3 vozes)');
});

btnEditDel?.addEventListener('click', () => {
  if (state.selectedIndex < 0 || state.selectedIndex >= state.strokes.length) return;
  pushHistorySnapshot();
  state.strokes.splice(state.selectedIndex, 1);
  state.selectedIndex = Math.min(state.selectedIndex, state.strokes.length - 1);
  syncStrokeInspector();
  setStatus('Onda removida');
});

selTimbre.addEventListener('change', () => { state.timbre = selTimbre.value; });
selGuide.addEventListener('change', () => { state.guide = selGuide.value; saveSessionDebounced(); });
chkSnap.addEventListener('change', () => {
  state.snapToGuide = chkSnap.checked;
  setStatus(state.snapToGuide ? 'Snap à grade ativo' : 'Desenho livre');
});
selPlayMode.addEventListener('change', () => {
  state.playMode = selPlayMode.value;
  state.playDir = 1;
  saveSessionDebounced();
});

btnUndo.addEventListener('click', undo);
btnRedo.addEventListener('click', redo);

btnFlipY.addEventListener('click', () => {
  if (state.strokes.length === 0) return;
  pushHistorySnapshot();
  for (const s of state.strokes) {
    for (const p of s.points) p.y = 1 - p.y;
  }
  setStatus('Altura invertida');
});

btnReverseX.addEventListener('click', () => {
  if (state.strokes.length === 0) return;
  pushHistorySnapshot();
  for (const s of state.strokes) {
    for (const p of s.points) p.x = 1 - p.x;
    s.points.reverse();
  }
  setStatus('Tempo revertido');
});

function shiftScoreOctaves(octaves) {
  if (state.strokes.length === 0) return;
  pushHistorySnapshot();
  const dy = -(octaves / 7);
  for (const s of state.strokes) {
    for (const p of s.points) p.y = Math.max(0.02, Math.min(0.98, p.y + dy));
  }
  setStatus(`Transposto ${octaves > 0 ? '+1' : '-1'} oitava`);
}

btnShiftDown?.addEventListener('click', () => shiftScoreOctaves(-1));
btnShiftUp?.addEventListener('click', () => shiftScoreOctaves(1));

btnCanon?.addEventListener('click', () => {
  if (state.strokes.length === 0) return;
  pushHistorySnapshot();
  const fifthShiftY = -(Math.log2(1.5) / 7);
  const clones = state.strokes.map((s) => ({
    tool: s.tool,
    timbre: s.timbre === 'sine' ? 'odd' : s.timbre,
    amp: Math.max(0.35, (s.amp ?? 1) * 0.78),
    pan: -(s.pan ?? 0),
    vibrato: s.vibrato ?? 0,
    points: s.points.map((p) => ({
      x: Math.min(0.99, p.x + 0.14),
      y: Math.max(0.02, Math.min(0.98, p.y + fifthShiftY))
    }))
  }));
  state.strokes.push(...clones);
  setStatus(`Cânone em 5ª (+${clones.length} traços)`);
});

btnMirrorX?.addEventListener('click', () => {
  if (state.strokes.length === 0) return;
  pushHistorySnapshot();
  const mirrored = state.strokes.map((s) => ({
    tool: s.tool,
    timbre: s.timbre,
    amp: s.amp ?? 1.0,
    pan: -(s.pan ?? 0),
    vibrato: s.vibrato ?? 0,
    points: [...s.points].reverse().map((p) => ({ x: 1 - p.x, y: p.y }))
  }));
  state.strokes.push(...mirrored);
  setStatus(`Espelho temporal (+${mirrored.length} traços)`);
});

btnGenChord?.addEventListener('click', () => {
  pushHistorySnapshot();
  const baseF = 110;
  const ratios = [1, 2, 3, 4, 5, 6];
  const timbres = ['sine', 'sine', 'odd', 'sine', 'odd', 'noise'];
  state.strokes = ratios.map((r, i) => {
    const y = 1 - Math.log2((baseF * r) / 55) / 7;
    const clampedY = Math.max(0.05, Math.min(0.95, y));
    return {
      tool: 'line',
      timbre: timbres[i],
      amp: Number((1.0 / (1 + i * 0.22)).toFixed(2)),
      pan: (i / 5) * 1.2 - 0.6,
      vibrato: 0.08,
      points: [{ x: 0.06 + i * 0.03, y: clampedY }, { x: 0.5, y: Math.max(0.04, clampedY - 0.015) }, { x: 0.94, y: clampedY }]
    };
  });
  state.selectedIndex = 0;
  syncStrokeInspector();
  setStatus('Série harmônica gerada (6 parciais)');
});

rngSmooth?.addEventListener('input', () => {
  const pct = Number(rngSmooth.value) || 0;
  state.smoothing = pct / 100;
  if (valSmooth) valSmooth.textContent = `${pct}%`;
  workletNode?.port.postMessage({ type: 'setSmoothing', value: state.smoothing });
  saveSessionDebounced();
});

rngInkLife?.addEventListener('input', () => {
  const pct = Number(rngInkLife.value) || 0;
  state.inkLife = pct / 100;
  if (valInkLife) valInkLife.textContent = `${pct}%`;
  workletNode?.port.postMessage({ type: 'setInkLife', value: state.inkLife });
  saveSessionDebounced();
});

btnExportPack.addEventListener('click', () => {
  const pack = {
    schema: 'sayrpack/v3',
    app: APP_SLUG,
    version: '2.0.0',
    durationSec: state.durationSec,
    speed: state.speed,
    playMode: state.playMode,
    guide: state.guide,
    smoothing: state.smoothing,
    inkLife: state.inkLife,
    layerGains: { ...state.layerGains },
    strokes: cloneStrokes(state.strokes)
  };
  triggerBlobDownload(new Blob([JSON.stringify(pack, null, 2)], { type: 'application/json' }), 'sayr-optic-score.sayrpack');
  setStatus('.sayrpack v3 salvo');
});

inpSayrPack.addEventListener('change', async () => {
  const file = inpSayrPack.files?.[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    if (parsed?.app !== APP_SLUG || !Array.isArray(parsed.strokes)) throw new Error('inválido');
    pushHistorySnapshot();
    state.strokes = cloneStrokes(parsed.strokes);
    state.selectedIndex = state.strokes.length > 0 ? 0 : -1;
    syncStrokeInspector();
    if (typeof parsed.durationSec === 'number') { state.durationSec = parsed.durationSec; rngDur.value = String(parsed.durationSec); valDur.textContent = `${parsed.durationSec}s`; }
    if (typeof parsed.speed === 'number') { state.speed = parsed.speed; rngSpeed.value = String(parsed.speed); valSpeed.textContent = `${parsed.speed.toFixed(2)}×`; }
    if (typeof parsed.inkLife === 'number') {
      state.inkLife = parsed.inkLife;
      if (rngInkLife) rngInkLife.value = String(Math.round(parsed.inkLife * 100));
      if (valInkLife) valInkLife.textContent = `${Math.round(parsed.inkLife * 100)}%`;
      workletNode?.port.postMessage({ type: 'setInkLife', value: state.inkLife });
    }
    if (parsed.playMode) { state.playMode = parsed.playMode; selPlayMode.value = parsed.playMode; }
    if (parsed.guide) { state.guide = parsed.guide; selGuide.value = parsed.guide; }
    if (parsed.layerGains) {
      state.layerGains = { ...state.layerGains, ...parsed.layerGains };
      workletNode?.port.postMessage({ type: 'setLayerGains', gains: state.layerGains });
    }
    setStatus('.sayrpack carregado');
  } catch {
    setStatus('.sayrpack inválido');
  } finally {
    inpSayrPack.value = '';
  }
});

window.addEventListener('keydown', (ev) => {
  if (!['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(document.activeElement?.tagName)) {
    if (ev.code === 'Space') { ev.preventDefault(); toggleAudio(); return; }
    if ((ev.key === 'Delete' || ev.key === 'Backspace') && state.selectedIndex >= 0) { ev.preventDefault(); btnEditDel?.click(); return; }
    const k = ev.key.toLowerCase();
    const toolKeys = { '0': 'edit', 'v': 'edit', '1': 'line', 'b': 'line', '2': 'bezier', 'c': 'bezier', 'h': 'harmonic', '3': 'spray', 's': 'spray', '4': 'dot', 'd': 'dot', '5': 'erase', 'x': 'erase' };
    if (toolKeys[k]) { setTool(toolKeys[k]); return; }
    if (ev.key === '[') { shiftScoreOctaves(-1); return; }
    if (ev.key === ']') { shiftScoreOctaves(1); return; }
  }
  if (!(ev.metaKey || ev.ctrlKey)) return;
  const k = ev.key.toLowerCase();
  if (k === 'z' && !ev.shiftKey) { ev.preventDefault(); undo(); }
  else if ((k === 'z' && ev.shiftKey) || k === 'y') { ev.preventDefault(); redo(); }
});

btnClear.addEventListener('click', () => {
  if (state.strokes.length === 0) return;
  pushHistorySnapshot();
  state.strokes = [];
  state.selectedIndex = -1;
  syncStrokeInspector();
  workletNode?.port.postMessage({ type: 'silence' });
  setStatus('Canvas limpo');
});

rngDur.addEventListener('input', () => {
  state.durationSec = Number(rngDur.value);
  valDur.textContent = `${state.durationSec}s`;
  saveSessionDebounced();
});

rngSpeed.addEventListener('input', () => {
  state.speed = Number(rngSpeed.value);
  valSpeed.textContent = `${state.speed.toFixed(2)}×`;
  saveSessionDebounced();
});

rngBrushAmp.addEventListener('input', () => {
  const pct = Number(rngBrushAmp.value);
  state.brushAmp = pct / 100;
  valBrushAmp.textContent = `${pct}%`;
});

function bindLayerGain(inputEl, valEl, key) {
  inputEl.addEventListener('input', () => {
    const pct = Number(inputEl.value);
    state.layerGains[key] = pct / 100;
    valEl.textContent = `${pct}%`;
    workletNode?.port.postMessage({ type: 'setLayerGains', gains: state.layerGains });
    saveSessionDebounced();
  });
}

bindLayerGain(rngGainSine, valGainSine, 'sine');
bindLayerGain(rngGainOdd, valGainOdd, 'odd');
bindLayerGain(rngGainNoise, valGainNoise, 'noise');

fileSvg.addEventListener('change', async () => {
  const file = fileSvg.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = parseScoreFromSvg(text);
    pushHistorySnapshot();
    state.strokes = parsed.strokes;
    state.selectedIndex = state.strokes.length > 0 ? 0 : -1;
    syncStrokeInspector();
    state.durationSec = parsed.durationSec;
    rngDur.value = String(parsed.durationSec);
    valDur.textContent = `${parsed.durationSec}s`;
    setStatus(`SVG importado (${parsed.strokes.length} traços)`);
  } catch (err) {
    setStatus('SVG inválido');
    console.warn('[sayr-optic] Falha ao importar SVG:', err);
  } finally {
    fileSvg.value = '';
  }
});

fileImageScore?.addEventListener('change', async () => {
  const file = fileImageScore.files?.[0];
  if (!file) return;
  try {
    setStatus('Extraindo espectrograma da imagem…');
    const strokes = await extractStrokesFromImage(file);
    pushHistorySnapshot();
    state.strokes = strokes;
    state.selectedIndex = 0;
    syncStrokeInspector();
    setStatus(`Imagem → ${strokes.length} traços espectrais`);
  } catch (err) {
    setStatus('Falha ao extrair imagem');
    console.warn('[sayr-optic] Imagem→Partitura:', err);
  } finally {
    fileImageScore.value = '';
  }
});

btnExportPng.addEventListener('click', () => {
  canvasEl.toBlob((blob) => {
    if (!blob) return;
    triggerBlobDownload(blob, 'sayr-optic-score.png');
    setStatus('PNG exportado');
  }, 'image/png');
});

btnExportSvg.addEventListener('click', () => {
  const svg = exportScoreToSvg(state.strokes, state.durationSec);
  triggerBlobDownload(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), 'sayr-optic-score.svg');
  setStatus('SVG exportado');
});

btnExportWav.addEventListener('click', () => {
  setStatus('Renderizando WAV...');
  const sr = audioCtx ? audioCtx.sampleRate : 48000;
  const { left, right } = renderOpticScoreOffline(state.strokes, state.durationSec, sr, state.layerGains);
  const ab = encodeWavArrayBufferFromChannels([left, right], sr, {
    bitDepth: 24, normalize: true, removeDcOffset: true
  });
  triggerBlobDownload(new Blob([ab], { type: 'audio/wav' }), 'sayr-optic-render.wav');
  setStatus('WAV exportado');
});

// ── Onda 2 & 3: Sync CV + Studio Performance Bar (Cenas A–D, Morph, MIDI Learn, WAV Live, Envio → Tape) ──
syncBridge.onCV((msg) => {
  if (typeof msg.energy === 'number') {
    const life = Math.max(0, Math.min(1, 0.15 + msg.energy * 0.85));
    state.inkLife = life;
    if (rngInkLife) rngInkLife.value = String(Math.round(life * 100));
    if (valInkLife) valInkLife.textContent = `${Math.round(life * 100)}%`;
    workletNode?.port.postMessage({ type: 'setInkLife', value: life });
  }
});

mountStudioPerformanceBar({
  appSlug: APP_SLUG,
  onStatus: setStatus,
  captureSnapshot: () => ({
    durationSec: state.durationSec,
    speed: state.speed,
    smoothing: state.smoothing,
    inkLife: state.inkLife,
    layerGains: { ...state.layerGains }
  }),
  applySnapshot: (snap) => {
    if (typeof snap.durationSec === 'number') {
      state.durationSec = Math.max(4, Math.min(30, Math.round(snap.durationSec)));
      rngDur.value = String(state.durationSec);
      valDur.textContent = `${state.durationSec}s`;
    }
    if (typeof snap.speed === 'number') {
      state.speed = Math.max(0.25, Math.min(2.0, snap.speed));
      rngSpeed.value = String(state.speed);
      valSpeed.textContent = `${state.speed.toFixed(2)}×`;
    }
    if (typeof snap.smoothing === 'number') {
      state.smoothing = Math.max(0, Math.min(0.9, snap.smoothing));
      if (rngSmooth) rngSmooth.value = String(Math.round(state.smoothing * 100));
      if (valSmooth) valSmooth.textContent = `${Math.round(state.smoothing * 100)}%`;
      workletNode?.port.postMessage({ type: 'setSmoothing', value: state.smoothing });
    }
    if (typeof snap.inkLife === 'number') {
      state.inkLife = Math.max(0, Math.min(1, snap.inkLife));
      if (rngInkLife) rngInkLife.value = String(Math.round(state.inkLife * 100));
      if (valInkLife) valInkLife.textContent = `${Math.round(state.inkLife * 100)}%`;
      workletNode?.port.postMessage({ type: 'setInkLife', value: state.inkLife });
    }
    if (snap.layerGains) {
      state.layerGains = { ...state.layerGains, ...snap.layerGains };
      rngGainSine.value = String(Math.round(state.layerGains.sine * 100));
      valGainSine.textContent = `${rngGainSine.value}%`;
      rngGainOdd.value = String(Math.round(state.layerGains.odd * 100));
      valGainOdd.textContent = `${rngGainOdd.value}%`;
      rngGainNoise.value = String(Math.round(state.layerGains.noise * 100));
      valGainNoise.textContent = `${rngGainNoise.value}%`;
      workletNode?.port.postMessage({ type: 'setLayerGains', gains: state.layerGains });
    }
  },
  onToggleRecordWav: async () => {
    await ensureAudio();
    if (!masterRecorder.recording) {
      masterRecorder.start();
      setStatus('Gravando Master WAV ao vivo…');
      return true;
    }
    await masterRecorder.stop(true);
    setStatus('Master WAV ao vivo salvo');
    return false;
  },
  onToggleCvLink: (enabled) => {
    syncBridge.setCvEnabled(enabled);
    setStatus(enabled ? 'Link CV ativo (escutando Kinetix)' : 'Link CV desativado');
  },
  sendAudioLabel: '↗ Enviar → Tape',
  onSendAudio: () => {
    if (state.strokes.length === 0) { setStatus('Desenhe algo antes de enviar'); return; }
    const sr = audioCtx ? audioCtx.sampleRate : 48000;
    const dur = Math.min(12, state.durationSec);
    const { left, right } = renderOpticScoreOffline(state.strokes, dur, sr, state.layerGains);
    const mono = new Float32Array(left.length);
    for (let i = 0; i < left.length; i++) mono[i] = (left[i] + right[i]) * 0.5;
    syncBridge.sendAudioTransfer('sayr-tape', mono, sr, `Optic (${dur}s)`);
    setStatus('Partitura renderizada e enviada → Sayr Tape');
  }
});

restoreSession();
setTool('edit');
updateHistoryButtons();
requestAnimationFrame(tick);
console.info(`[${APP_SLUG}] standalone v2.0.0 pronto.`);

initSayrShell();


// ── Onda 4: Live In (FFT Espectral → Traços Editáveis), Binaural 3D HRTF, Stems+SFZ e Sync ──
mountWave4SuiteBridge({
  appSlug: APP_SLUG,
  liveInLabel: '🎙 Capturar Espectro',
  sfzLabel: '📦 Stems+SFZ',
  onToggleLiveIn: async (btn) => {
    try {
      await ensureAudio();
      await liveInput.start(audioCtx, { fftSize: 2048 });
      btn.textContent = '● Escutando 1.8s…';
      setStatus('Captando espectro ao vivo (toque ou cante)…');
      const slices = 10;
      const tracks = [[], [], [], [], []];
      for (let sIdx = 0; sIdx < slices; sIdx++) {
        await new Promise((r) => setTimeout(r, 180));
        const peaks = liveInput.getSpectralPeaks(audioCtx.sampleRate, 5);
        const xNorm = 0.06 + (sIdx / (slices - 1)) * 0.88;
        peaks.forEach((pk, k) => {
          const yNorm = Math.max(0.04, Math.min(0.96, 1 - Math.log2(Math.max(55, pk.freq) / 55) / 7));
          tracks[k].push({ x: Number(xNorm.toFixed(4)), y: Number(yNorm.toFixed(4)), amp: pk.amp });
        });
      }
      liveInput.stop();
      btn.textContent = '🎙 Capturar Espectro';
      const timbres = ['sine', 'odd', 'sine', 'odd', 'noise'];
      const newStrokes = tracks
        .filter((pts) => pts.length >= 2)
        .map((pts, idx) => ({
          tool: 'line',
          timbre: timbres[idx % timbres.length],
          amp: Number(Math.max(0.45, Math.min(1.2, pts[0].amp)).toFixed(2)),
          pan: Number(((idx / 4) * 1.1 - 0.55).toFixed(2)),
          vibrato: 0.1,
          points: pts.map(({ x, y }) => ({ x, y }))
        }));
      if (newStrokes.length > 0) {
        pushHistorySnapshot();
        state.strokes = newStrokes;
        state.selectedIndex = 0;
        syncStrokeInspector();
        setStatus(`Espectro vivo convertido em ${newStrokes.length} traços`);
      } else {
        setStatus('Nenhum pico espectral forte detectado');
      }
      return false;
    } catch (err) {
      liveInput.stop();
      btn.textContent = '🎙 Capturar Espectro';
      setStatus(err?.message || 'Permissão de microfone recusada');
      return false;
    }
  },
  onToggleBinaural: async (enabled) => {
    await ensureAudio();
    binauralStage.setEnabled(enabled);
    setStatus(enabled ? 'Binaural 3D HRTF ativo' : 'Binaural 3D desativado');
    return enabled;
  },
  onExportSfzStems: () => {
    if (state.strokes.length === 0) { setStatus('Desenhe algo antes de exportar'); return; }
    const sr = audioCtx ? audioCtx.sampleRate : 48000;
    const dur = Math.min(12, state.durationSec);
    const full = renderOpticScoreOffline(state.strokes, dur, sr, state.layerGains);
    exportSfzBundle({
      appSlug: APP_SLUG,
      presetName: selDemoPreset?.value || 'optic-score',
      channels: [full.left, full.right],
      sampleRate: sr,
      rootNote: 60,
      loopMode: 'loop_continuous',
      metadata: { durationSec: dur, inkLife: state.inkLife, strokes: state.strokes.length }
    });
    // Exporta stems individuais por camada (Âmbar/Senoide, Ciano/Ímpares, Violeta/Banda)
    const layers = [
      { name: 'stem-sine', gains: { sine: state.layerGains.sine, odd: 0, noise: 0 } },
      { name: 'stem-odd', gains: { sine: 0, odd: state.layerGains.odd, noise: 0 } },
      { name: 'stem-noise', gains: { sine: 0, odd: 0, noise: state.layerGains.noise } }
    ];
    layers.forEach((layer, idx) => {
      setTimeout(() => {
        const r = renderOpticScoreOffline(state.strokes, dur, sr, layer.gains);
        const ab = encodeWavArrayBufferFromChannels([r.left, r.right], sr, { bitDepth: 24, normalize: true, removeDcOffset: true });
        triggerBlobDownload(new Blob([ab], { type: 'audio/wav' }), `sayr-optic-${layer.name}.wav`);
      }, 360 + idx * 140);
    });
    setStatus('Full + 3 Stems WAV + SFZ + .sayrinst exportados');
  },
  onClockTick: (msg) => {
    if (msg.playing === false && state.playing) toggleAudio();
    else if (msg.playing === true && !state.playing) toggleAudio();
  },
  onMacroXY: (msg) => {
    if (typeof msg.x === 'number') {
      state.inkLife = Math.max(0, Math.min(1, msg.x));
      if (rngInkLife) rngInkLife.value = String(Math.round(state.inkLife * 100));
      if (valInkLife) valInkLife.textContent = `${Math.round(state.inkLife * 100)}%`;
      workletNode?.port.postMessage({ type: 'setInkLife', value: state.inkLife });
    }
    if (typeof msg.y === 'number') {
      state.speed = Number((0.3 + msg.y * 1.65).toFixed(2));
      if (rngSpeed) rngSpeed.value = String(state.speed);
      if (valSpeed) valSpeed.textContent = `${state.speed.toFixed(2)}×`;
    }
  },
  onBinauralUpdate: (msg) => {
    if (typeof msg.enabled === 'boolean') binauralStage.setEnabled(msg.enabled);
    binauralStage.setSpatial(msg);
  },
  onSetlistRecall: (cue) => {
    if (cue?.presetId) applyDemoPreset(cue.presetId);
  },
  onThemeSync: (themeId) => {
    document.documentElement.dataset.theme = themeId;
  },
  onTuningSync: (msg) => {
    if (Array.isArray(msg.tableHz) && msg.tableHz.length === 128) {
      state.customTuningTable = msg.tableHz;
      state.customTuningName = msg.name || 'Scala';
      setStatus(`Afinação Scala: ${state.customTuningName}`);
    }
  },
  onBleMidi: async (events) => {
    await ensureAudio();
    let notesChanged = false;
    for (const ev of events) {
      if (ev.kind === 'noteon') {
        const freq = state.customTuningTable
          ? state.customTuningTable[Math.max(0, Math.min(127, ev.note))]
          : 440 * Math.pow(2, (ev.note - 69) / 12);
        state.bleActiveNotes.set(ev.note, {
          freq,
          amp: Math.max(0.15, (ev.velocity || 0.7) * 0.35),
          timbre: state.timbre || 'sine',
          pan: ((ev.note % 12) / 11) * 1.2 - 0.6,
          vibrato: 0.12
        });
        notesChanged = true;
        setStatus(`BLE MIDI ${Math.round(freq)} Hz (${state.bleActiveNotes.size} nota(s))`);
      } else if (ev.kind === 'noteoff') {
        state.bleActiveNotes.delete(ev.note);
        notesChanged = true;
      } else if (ev.kind === 'cc' && (ev.cc === 1 || ev.cc === 74)) {
        state.inkLife = Math.max(0, Math.min(1, ev.value || 0));
        if (rngInkLife) rngInkLife.value = String(Math.round(state.inkLife * 100));
        if (valInkLife) valInkLife.textContent = `${Math.round(state.inkLife * 100)}%`;
        workletNode?.port.postMessage({ type: 'setInkLife', value: state.inkLife });
      }
    }
    if (notesChanged && !state.playing) {
      const blePartials = Array.from(state.bleActiveNotes.values());
      if (blePartials.length > 0) workletNode?.port.postMessage({ type: 'setPartials', partials: blePartials });
      else workletNode?.port.postMessage({ type: 'silence' });
    }
  }
});
