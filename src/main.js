import { encodeWavArrayBufferFromChannels, triggerBlobDownload } from './core/wav-encoder.js';
import {
  evaluateScoreAtTime,
  exportScoreToSvg,
  renderOpticScoreOffline
} from './dsp/optic-score-model.js';
import { OpticCanvasView } from './ui/optic-canvas.js';

const APP_SLUG = 'sayr-optic';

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
  durationSec: 10,
  playhead: 0,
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

let audioCtx = null;
let workletNode = null;
let lastFrameMs = performance.now();

const elStatus = document.getElementById('status-pill');
const btnAudio = document.getElementById('btn-audio-toggle');
const btnExportWav = document.getElementById('btn-export');
const btnExportSvg = document.getElementById('btn-export-svg');
const btnClear = document.getElementById('btn-clear');
const selTool = document.getElementById('sel-tool');
const selTimbre = document.getElementById('sel-timbre');
const selGuide = document.getElementById('sel-guide');
const selPlayMode = document.getElementById('sel-playmode');
const rngDur = document.getElementById('rng-dur');
const valDur = document.getElementById('val-dur');

function setStatus(t) { if (elStatus) elStatus.textContent = t; }

async function ensureAudio() {
  if (!audioCtx) {
    audioCtx = new AudioContext({ latencyHint: 'interactive' });
    await audioCtx.audioWorklet.addModule('./src/dsp/sayr-optic-processor.js');
    workletNode = new AudioWorkletNode(audioCtx, 'sayr-optic-processor', {
      numberOfOutputs: 1, outputChannelCount: [2]
    });
    workletNode.connect(audioCtx.destination);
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
    onScrub: async (xNorm) => {
      state.playhead = xNorm;
      await ensureAudio();
      workletNode?.port.postMessage({
        type: 'setPartials',
        partials: evaluateScoreAtTime(state.strokes, state.playhead, 64)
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
        partials: evaluateScoreAtTime(state.strokes, state.playhead, 64)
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
selPlayMode.addEventListener('change', () => { state.playMode = selPlayMode.value; });

btnClear.addEventListener('click', () => {
  state.strokes = [];
  workletNode?.port.postMessage({ type: 'silence' });
  setStatus('Canvas limpo');
});

rngDur.addEventListener('input', () => {
  state.durationSec = Number(rngDur.value);
  valDur.textContent = `${state.durationSec}s`;
});

btnExportSvg.addEventListener('click', () => {
  const svg = exportScoreToSvg(state.strokes, state.durationSec);
  triggerBlobDownload(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), 'sayr-optic-score.svg');
  setStatus('SVG exportado');
});

btnExportWav.addEventListener('click', () => {
  setStatus('Renderizando WAV...');
  const sr = audioCtx ? audioCtx.sampleRate : 48000;
  const { left, right } = renderOpticScoreOffline(state.strokes, state.durationSec, sr);
  const ab = encodeWavArrayBufferFromChannels([left, right], sr, {
    bitDepth: 24, normalize: true, removeDcOffset: true
  });
  triggerBlobDownload(new Blob([ab], { type: 'audio/wav' }), 'sayr-optic-render.wav');
  setStatus('WAV exportado');
});

requestAnimationFrame(tick);
console.info(`[${APP_SLUG}] standalone pronto.`);
