/**
 * sayr-wave4-engine.js — Onda 4: Live In (Mic/Oud), Binaural 3D HRTF, SFZ/.sayrinst + Stems e Clock/Macro Sync
 * 100% standalone, native ES Modules, zero innerHTML.
 */

import { encodeWavArrayBufferFromChannels, triggerBlobDownload } from './wav-encoder.js';

export class Binaural3DStage {
  constructor() {
    this.ctx = null;
    this.input = null;
    this.dryGain = null;
    this.wetGain = null;
    this.panner = null;
    this.output = null;
    this.enabled = false;
    this.azimuthDeg = 0;
    this.elevationDeg = 12;
    this.distance = 1.8;
    this.autoOrbitHz = 0.14;
    this._phase = 0;
    this._raf = null;
    this._lastMs = 0;
  }

  attach(audioCtx, sourceNode, destinationNode) {
    if (this.ctx === audioCtx && this.input) return this.output;
    this.ctx = audioCtx;
    this.input = audioCtx.createGain();
    this.dryGain = audioCtx.createGain();
    this.wetGain = audioCtx.createGain();
    this.output = audioCtx.createGain();

    this.panner = audioCtx.createPanner();
    this.panner.panningModel = 'HRTF';
    this.panner.distanceModel = 'inverse';
    this.panner.refDistance = 1;
    this.panner.maxDistance = 12;
    this.panner.rolloffFactor = 0.8;

    sourceNode.connect(this.input);
    this.input.connect(this.dryGain);
    this.dryGain.connect(this.output);

    this.input.connect(this.panner);
    this.panner.connect(this.wetGain);
    this.wetGain.connect(this.output);

    if (destinationNode) this.output.connect(destinationNode);

    this._applyMix();
    this._applyCoords();
    return this.output;
  }

  _applyMix() {
    if (!this.ctx || !this.dryGain || !this.wetGain) return;
    const now = this.ctx.currentTime;
    this.dryGain.gain.setTargetAtTime(this.enabled ? 0.0 : 1.0, now, 0.025);
    this.wetGain.gain.setTargetAtTime(this.enabled ? 1.0 : 0.0, now, 0.025);
  }

  _applyCoords() {
    if (!this.ctx || !this.panner) return;
    const az = (this.azimuthDeg * Math.PI) / 180;
    const el = (this.elevationDeg * Math.PI) / 180;
    const r = Math.max(0.5, Math.min(8, this.distance));
    const x = r * Math.cos(el) * Math.sin(az);
    const y = r * Math.sin(el);
    const z = -r * Math.cos(el) * Math.cos(az);
    const now = this.ctx.currentTime;
    if (this.panner.positionX) {
      this.panner.positionX.setTargetAtTime(x, now, 0.03);
      this.panner.positionY.setTargetAtTime(y, now, 0.03);
      this.panner.positionZ.setTargetAtTime(z, now, 0.03);
    } else if (typeof this.panner.setPosition === 'function') {
      this.panner.setPosition(x, y, z);
    }
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
    this._applyMix();
    if (this.enabled && this.autoOrbitHz > 0) this._startOrbit();
    else this._stopOrbit();
  }

  setSpatial({ azimuthDeg, elevationDeg, distance, autoOrbitHz } = {}) {
    if (Number.isFinite(azimuthDeg)) this.azimuthDeg = azimuthDeg;
    if (Number.isFinite(elevationDeg)) this.elevationDeg = Math.max(-75, Math.min(75, elevationDeg));
    if (Number.isFinite(distance)) this.distance = Math.max(0.6, Math.min(8, distance));
    if (Number.isFinite(autoOrbitHz)) this.autoOrbitHz = Math.max(0, Math.min(2, autoOrbitHz));
    this._applyCoords();
    if (this.enabled && this.autoOrbitHz > 0) this._startOrbit();
    else if (this.autoOrbitHz === 0) this._stopOrbit();
  }

  _startOrbit() {
    if (this._raf) return;
    this._lastMs = performance.now();
    const step = (now) => {
      if (!this.enabled || this.autoOrbitHz <= 0) {
        this._raf = null;
        return;
      }
      const dt = Math.min(0.05, (now - this._lastMs) / 1000);
      this._lastMs = now;
      this.azimuthDeg = (this.azimuthDeg + dt * this.autoOrbitHz * 360) % 360;
      this._applyCoords();
      this._raf = requestAnimationFrame(step);
    };
    this._raf = requestAnimationFrame(step);
  }

  _stopOrbit() {
    if (this._raf) {
      cancelAnimationFrame(this._raf);
      this._raf = null;
    }
  }
}

export class LiveAudioInput {
  constructor() {
    this.stream = null;
    this.source = null;
    this.gainNode = null;
    this.analyser = null;
    this.active = false;
    this.timeData = null;
    this.freqData = null;
    this._connectedTargets = new Set();
  }

  async start(audioCtx, { gain = 1.0, fftSize = 2048 } = {}) {
    if (this.active && this.source) return true;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Captura de áudio indisponível neste navegador');
    }
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false
      }
    });
    this.source = audioCtx.createMediaStreamSource(this.stream);
    this.gainNode = audioCtx.createGain();
    this.gainNode.gain.value = gain;
    this.analyser = audioCtx.createAnalyser();
    this.analyser.fftSize = fftSize;
    this.analyser.smoothingTimeConstant = 0.65;
    this.source.connect(this.gainNode);
    this.gainNode.connect(this.analyser);
    this.timeData = new Float32Array(this.analyser.fftSize);
    this.freqData = new Float32Array(this.analyser.frequencyBinCount);
    this.active = true;
    return true;
  }

  connectTo(node) {
    if (!this.gainNode || !node) return;
    this.gainNode.connect(node);
    this._connectedTargets.add(node);
  }

  getRmsLevel() {
    if (!this.active || !this.analyser || !this.timeData) return 0;
    this.analyser.getFloatTimeDomainData(this.timeData);
    let sum = 0;
    for (let i = 0; i < this.timeData.length; i++) {
      const v = this.timeData[i];
      sum += v * v;
    }
    return Math.sqrt(sum / this.timeData.length);
  }

  getSpectralPeaks(sampleRate, maxPeaks = 6) {
    if (!this.active || !this.analyser || !this.freqData) return [];
    this.analyser.getFloatFrequencyData(this.freqData);
    const binHz = sampleRate / this.analyser.fftSize;
    const peaks = [];
    for (let i = 3; i < this.freqData.length - 3; i++) {
      const db = this.freqData[i];
      if (db < -58) continue;
      if (db > this.freqData[i - 1] && db >= this.freqData[i + 1]) {
        const freq = i * binHz;
        if (freq >= 65 && freq <= 5500) {
          peaks.push({ freq, db, amp: Math.max(0.2, Math.min(1.2, (db + 65) / 55)) });
        }
      }
    }
    peaks.sort((a, b) => b.db - a.db);
    return peaks.slice(0, maxPeaks);
  }

  stop() {
    this.active = false;
    for (const target of this._connectedTargets) {
      try { this.gainNode?.disconnect(target); } catch { /* ignore */ }
    }
    this._connectedTargets.clear();
    try { this.source?.disconnect(); } catch { /* ignore */ }
    try { this.gainNode?.disconnect(); } catch { /* ignore */ }
    if (this.stream) {
      for (const track of this.stream.getTracks()) track.stop();
    }
    this.stream = null;
    this.source = null;
    this.gainNode = null;
    this.analyser = null;
  }
}

export function buildSfzDocument({ sampleFileName, presetName = 'Sayr Artifact', rootNote = 60, loopMode = 'loop_continuous' }) {
  return [
    `// Sayr Studio v2.1 — SFZ Instrument Definition`,
    `// Artifact: ${presetName}`,
    `<control>`,
    `default_path=`,
    `<global>`,
    `ampeg_attack=0.015`,
    `ampeg_release=0.45`,
    `loop_mode=${loopMode}`,
    `<group>`,
    `lovel=0 hivel=127`,
    `<region>`,
    `sample=${sampleFileName}`,
    `pitch_keycenter=${rootNote}`,
    `lokey=24`,
    `hikey=108`,
    ``
  ].join('\n');
}

export function exportSfzBundle({
  appSlug,
  presetName = 'artifact',
  channels,
  sampleRate = 48000,
  rootNote = 60,
  loopMode = 'loop_continuous',
  metadata = {}
}) {
  const safeName = `${appSlug}-${String(presetName).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'artifact'}`;
  const wavName = `${safeName}.wav`;
  const sfzName = `${safeName}.sfz`;
  const instName = `${safeName}.sayrinst.json`;

  const wavAb = encodeWavArrayBufferFromChannels(channels, sampleRate, {
    bitDepth: 24,
    normalize: true,
    removeDcOffset: true
  });
  triggerBlobDownload(new Blob([wavAb], { type: 'audio/wav' }), wavName);

  const sfzText = buildSfzDocument({ sampleFileName: wavName, presetName, rootNote, loopMode });
  setTimeout(() => {
    triggerBlobDownload(new Blob([sfzText], { type: 'text/plain;charset=utf-8' }), sfzName);
  }, 120);

  const sayrInst = {
    schema: 'sayrinst/v1',
    sourceApp: appSlug,
    name: presetName,
    createdAt: new Date().toISOString(),
    sampleRate,
    bitDepth: 24,
    tuningSystem: '24-TET',
    rootMidiNote: rootNote,
    files: { wav: wavName, sfz: sfzName },
    metadata
  };
  setTimeout(() => {
    triggerBlobDownload(new Blob([JSON.stringify(sayrInst, null, 2)], { type: 'application/json' }), instName);
  }, 240);

  return { wavName, sfzName, instName };
}

export function quantizeFreqToScalaTable(freqHz, tableHz) {
  if (!Number.isFinite(freqHz) || freqHz <= 0 || !Array.isArray(tableHz) || tableHz.length === 0) {
    return freqHz;
  }
  let best = tableHz[0];
  let bestDiff = Math.abs(freqHz - best);
  for (let i = 1; i < tableHz.length; i++) {
    const candidate = tableHz[i];
    if (!Number.isFinite(candidate) || candidate <= 0) continue;
    const diff = Math.abs(freqHz - candidate);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = candidate;
    }
  }
  return best;
}

export function mountWave4SuiteBridge({
  appSlug,
  onToggleLiveIn,
  onToggleBinaural,
  onExportSfzStems,
  onClockTick,
  onMacroXY,
  onBinauralUpdate,
  onSetlistRecall,
  onThemeSync,
  onTuningSync,
  onBleMidi,
  liveInLabel = '🎙 Live In',
  sfzLabel = '📦 SFZ/Stems'
}) {
  const bar = document.querySelector('.sayr-studio-bar');
  let btnLive = null;
  let btn3d = null;
  let btnSfz = null;

  if (bar) {
    if (typeof onToggleLiveIn === 'function') {
      btnLive = document.createElement('button');
      btnLive.type = 'button';
      btnLive.id = 'btn-wave4-livein';
      btnLive.className = 'studio-pill-btn';
      btnLive.textContent = liveInLabel;
      btnLive.title = 'Entrada de áudio ao vivo (Microfone / Oud / Interface)';
      btnLive.addEventListener('click', async () => {
        const active = await onToggleLiveIn(btnLive);
        btnLive.classList.toggle('is-recording', Boolean(active));
      });
      bar.appendChild(btnLive);
    }

    if (typeof onToggleBinaural === 'function') {
      btn3d = document.createElement('button');
      btn3d.type = 'button';
      btn3d.id = 'btn-wave4-binaural';
      btn3d.className = 'studio-pill-btn';
      btn3d.textContent = '🎧 3D HRTF';
      btn3d.title = 'Espacialização Binaural 3D (fones de ouvido)';
      let on = false;
      btn3d.addEventListener('click', async () => {
        on = !on;
        const res = await onToggleBinaural(on);
        on = typeof res === 'boolean' ? res : on;
        btn3d.classList.toggle('is-active', on);
      });
      bar.appendChild(btn3d);
    }

    if (typeof onExportSfzStems === 'function') {
      btnSfz = document.createElement('button');
      btnSfz.type = 'button';
      btnSfz.id = 'btn-wave4-sfz';
      btnSfz.className = 'studio-pill-btn';
      btnSfz.textContent = sfzLabel;
      btnSfz.title = 'Exportar WAV 24-bit + SFZ + .sayrinst (pronto para DAW)';
      btnSfz.addEventListener('click', () => onExportSfzStems());
      bar.appendChild(btnSfz);
    }
  }

  const ch = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('sayr-sync-v1') : null;
  if (ch) {
    ch.addEventListener('message', (ev) => {
      const msg = ev.data;
      if (!msg || msg.source === appSlug) return;
      if (msg.type === 'clock') onClockTick?.(msg);
      else if (msg.type === 'macro') onMacroXY?.(msg);
      else if (msg.type === 'binaural') {
        if (typeof msg.enabled === 'boolean' && btn3d) btn3d.classList.toggle('is-active', msg.enabled);
        onBinauralUpdate?.(msg);
      } else if (msg.type === 'setlist-recall') {
        if (!msg.targets || msg.targets[appSlug]) onSetlistRecall?.(msg.targets ? msg.targets[appSlug] : msg);
      } else if (msg.type === 'theme-sync' && msg.theme) {
        if (typeof document !== 'undefined' && document.documentElement) {
          document.documentElement.dataset.theme = msg.theme;
          document.documentElement.dataset.mode = msg.mode || ((msg.theme === 'solar_caustic' || msg.theme === 'opal_mist') ? 'light' : 'dark');
          if (msg.observatoryMode) {
            document.documentElement.dataset.dreamObservatory = '1';
            if (msg.accentHex) document.documentElement.style.setProperty('--sayr-dream-accent', msg.accentHex);
            if (msg.sayrThread) document.documentElement.style.setProperty('--sayr-thread', msg.sayrThread);
          }
        }
        onThemeSync?.(msg.theme);
      } else if (msg.type === 'tuning-sync' && Array.isArray(msg.tableHz)) {
        onTuningSync?.(msg);
      } else if (msg.type === 'ble-midi' && Array.isArray(msg.events)) {
        onBleMidi?.(msg.events, msg);
      }
    });
  }

  if (typeof window !== 'undefined' && ch) {
    window.addEventListener('keydown', (ev) => {
      if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'k') {
        ev.preventDefault();
        ch.postMessage({ source: appSlug, type: 'open-palette' });
      }
    });
  }

  return { btnLive, btn3d, btnSfz, channel: ch };
}
