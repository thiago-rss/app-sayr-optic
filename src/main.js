import { encodeWavArrayBufferFromChannels, triggerBlobDownload } from './core/wav-encoder.js';
import {
  MAX_PARTIALS,
  evaluateScoreAtTime,
  exportScoreToSvg,
  parseScoreFromSvg,
  renderOpticScoreOffline
} from './dsp/optic-score-model.js';
import { OpticCanvasView } from './ui/optic-canvas.js';

const APP_SLUG = 'sayr-optic';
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
  tool: 'line',
  timbre: 'sine',
  guide: 'harmonics',
  snapToGuide: false,
  durationSec: 10,
  playhead: 0,
  layerGains: { sine: 1, odd: 1, noise: 1 },
  strokes: [
    {
      tool: 'line',
      timbre: 'sine',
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
let lastFrameMs = performance.now();

const elStatus = document.getElementById('status-pill');
const btnAudio = document.getElementById('btn-audio-toggle');
const btnExportWav = document.getElementById('btn-export');
const btnExportSvg = document.getElementById('btn-export-svg');
const btnClear = document.getElementById('btn-clear');
const btnUndo = document.getElementById('btn-undo');
const btnRedo = document.getElementById('btn-redo');
const fileSvg = document.getElementById('file-svg');
const selTool = document.getElementById('sel-tool');
const selTimbre = document.getElementById('sel-timbre');
const selGuide = document.getElementById('sel-guide');
const chkSnap = document.getElementById('chk-snap');
const selPlayMode = document.getElementById('sel-playmode');
const rngDur = document.getElementById('rng-dur');
const valDur = document.getElementById('val-dur');
const rngGainSine = document.getElementById('rng-gain-sine');
const rngGainOdd = document.getElementById('rng-gain-odd');
const rngGainNoise = document.getElementById('rng-gain-noise');
const valGainSine = document.getElementById('val-gain-sine');
const valGainOdd = document.getElementById('val-gain-odd');
const valGainNoise = document.getElementById('val-gain-noise');

function setStatus(t) { if (elStatus) elStatus.textContent = t; }

function cloneStrokes(strokes) {
  return strokes.map((s) => ({
    tool: s.tool,
    timbre: s.timbre,
    points: s.points.map((p) => ({ x: p.x, y: p.y }))
  }));
}

function updateHistoryButtons() {
  btnUndo.disabled = undoStack.length === 0;
  btnRedo.disabled = redoStack.length === 0;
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
  updateHistoryButtons();
  setStatus('Ação desfeita');
}

function redo() {
  if (redoStack.length === 0) return;
  undoStack.push(cloneStrokes(state.strokes));
  state.strokes = redoStack.pop();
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
    workletNode.connect(audioCtx.destination);
    workletNode.port.postMessage({ type: 'setLayerGains', gains: state.layerGains });
  }
  if (audioCtx.state !== 'running') await audioCtx.resume();
}

async function toggleAudio() {
  await ensureAudio();
  state.playing = !state.playing;
  btnAudio.textContent = state.playing ? 'Pausar' : 'Tocar';
  setStatus(state.playing ? 'Lendo partitura' : 'Pausado');
  if (!state.playing) workletNode?.port.postMessage({ type: 'silence' });
}

const canvasView = new OpticCanvasView(
  document.getElementById('primary-canvas'),
  () => state,
  {
    onBeforeMutate: () => pushHistorySnapshot(),
    onMutated: () => updateHistoryButtons(),
    onScrub: async (xNorm) => {
      state.playhead = xNorm;
      await ensureAudio();
      workletNode?.port.postMessage({
        type: 'setPartials',
        partials: evaluateScoreAtTime(state.strokes, state.playhead, MAX_PARTIALS)
      });
    }
  }
);

function tick(nowMs) {
  const dt = Math.min(0.05, (nowMs - lastFrameMs) / 1000);
  lastFrameMs = nowMs;

  if (state.playing && state.playMode !== 'scrub') {
    state.playhead += dt / state.durationSec;
    if (state.playhead >= 1) {
      if (state.playMode === 'loop') state.playhead -= 1;
      else {
        state.playhead = 0;
        state.playing = false;
        btnAudio.textContent = 'Tocar';
        workletNode?.port.postMessage({ type: 'silence' });
        setStatus('Fim da partitura');
      }
    }
    if (state.playing) {
      workletNode?.port.postMessage({
        type: 'setPartials',
        partials: evaluateScoreAtTime(state.strokes, state.playhead, MAX_PARTIALS)
      });
    }
  }

  canvasView.draw();
  requestAnimationFrame(tick);
}

btnAudio.addEventListener('click', toggleAudio);
selTool.addEventListener('change', () => { state.tool = selTool.value; });
selTimbre.addEventListener('change', () => { state.timbre = selTimbre.value; });
selGuide.addEventListener('change', () => { state.guide = selGuide.value; });
chkSnap.addEventListener('change', () => {
  state.snapToGuide = chkSnap.checked;
  setStatus(state.snapToGuide ? 'Snap à grade ativo' : 'Desenho livre');
});
selPlayMode.addEventListener('change', () => { state.playMode = selPlayMode.value; });

btnUndo.addEventListener('click', undo);
btnRedo.addEventListener('click', redo);

window.addEventListener('keydown', (ev) => {
  if (!(ev.metaKey || ev.ctrlKey)) return;
  const k = ev.key.toLowerCase();
  if (k === 'z' && !ev.shiftKey) { ev.preventDefault(); undo(); }
  else if ((k === 'z' && ev.shiftKey) || k === 'y') { ev.preventDefault(); redo(); }
});

btnClear.addEventListener('click', () => {
  if (state.strokes.length === 0) return;
  pushHistorySnapshot();
  state.strokes = [];
  workletNode?.port.postMessage({ type: 'silence' });
  setStatus('Canvas limpo');
});

rngDur.addEventListener('input', () => {
  state.durationSec = Number(rngDur.value);
  valDur.textContent = `${state.durationSec}s`;
});

function bindLayerGain(inputEl, valEl, key) {
  inputEl.addEventListener('input', () => {
    const pct = Number(inputEl.value);
    state.layerGains[key] = pct / 100;
    valEl.textContent = `${pct}%`;
    workletNode?.port.postMessage({ type: 'setLayerGains', gains: state.layerGains });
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

updateHistoryButtons();
requestAnimationFrame(tick);
console.info(`[${APP_SLUG}] standalone v0.2.0-mvp pronto.`);
