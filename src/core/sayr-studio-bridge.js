/**
 * sayr-studio-bridge.js — Núcleo compartilhado Sayr Studio v2.0 (100% standalone, zero innerHTML)
 */

import { encodeWavArrayBufferFromChannels, triggerBlobDownload } from './wav-encoder.js';

export class MasterWavRecorder {
  constructor(appSlug) {
    this.appSlug = appSlug;
    this.node = null;
    this.silentGain = null;
    this.recording = false;
    this._resolveStop = null;
    this._attachedCtx = null;
  }

  async attach(audioCtx, sourceNode) {
    if (this._attachedCtx === audioCtx && this.node) return;
    await audioCtx.audioWorklet.addModule('./src/dsp/master-recorder-worklet.js');
    this.node = new AudioWorkletNode(audioCtx, 'master-recorder-worklet', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [2]
    });
    this.silentGain = audioCtx.createGain();
    this.silentGain.gain.value = 0;
    sourceNode.connect(this.node);
    this.node.connect(this.silentGain);
    this.silentGain.connect(audioCtx.destination);
    this._attachedCtx = audioCtx;
    this.node.port.onmessage = (ev) => {
      const msg = ev.data || {};
      if (msg.type === 'recorded' && this._resolveStop) {
        const res = this._resolveStop;
        this._resolveStop = null;
        res({ left: msg.left, right: msg.right, sampleRate: msg.sampleRate });
      }
    };
  }

  start() {
    if (!this.node) throw new Error('MasterWavRecorder não conectado ao grafo de áudio.');
    this.recording = true;
    this.node.port.postMessage({ type: 'start' });
  }

  stop(autoDownload = true) {
    if (!this.node || !this.recording) return Promise.resolve(null);
    this.recording = false;
    return new Promise((resolve) => {
      this._resolveStop = (data) => {
        if (autoDownload && data && data.left.length > 0) {
          const ab = encodeWavArrayBufferFromChannels([data.left, data.right], data.sampleRate, {
            bitDepth: 24,
            normalize: true,
            removeDcOffset: true
          });
          const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
          triggerBlobDownload(new Blob([ab], { type: 'audio/wav' }), `${this.appSlug}-live-${stamp}.wav`);
        }
        resolve(data);
      };
      this.node.port.postMessage({ type: 'stop' });
    });
  }
}

export class SayrSyncBridge {
  constructor(appSlug) {
    this.appSlug = appSlug;
    this.channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('sayr-sync-v1') : null;
    this.cvEnabled = false;
    this._lastCvSent = 0;
    this._cvHandlers = [];
    this._audioHandlers = [];

    if (this.channel) {
      this.channel.onmessage = (ev) => {
        const msg = ev.data;
        if (!msg || msg.source === this.appSlug) return;
        if (msg.type === 'cv' && this.cvEnabled) {
          this._cvHandlers.forEach((fn) => fn(msg));
        } else if (msg.type === 'audio-transfer') {
          if (!msg.target || msg.target === this.appSlug || msg.target === 'any') {
            this._audioHandlers.forEach((fn) => fn(msg));
          }
        }
      };
    }
  }

  setCvEnabled(flag) { this.cvEnabled = Boolean(flag); }

  sendCV(payload) {
    if (!this.channel) return;
    const now = performance.now();
    if (now - this._lastCvSent < 33) return;
    this._lastCvSent = now;
    this.channel.postMessage({ source: this.appSlug, type: 'cv', ...payload });
  }

  onCV(fn) { this._cvHandlers.push(fn); }

  sendAudioTransfer(targetApp, samplesFloat32, sampleRate, label = '') {
    if (!this.channel || !samplesFloat32 || samplesFloat32.length === 0) return false;
    const copy = new Float32Array(samplesFloat32);
    this.channel.postMessage({
      source: this.appSlug,
      target: targetApp,
      type: 'audio-transfer',
      samples: copy,
      sampleRate,
      label
    });
    return true;
  }

  onAudioTransfer(fn) { this._audioHandlers.push(fn); }
}

function deepLerp(a, b, t) {
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * t;
  if (Array.isArray(a) && Array.isArray(b)) {
    const len = Math.min(a.length, b.length);
    const out = [];
    for (let i = 0; i < len; i++) out.push(deepLerp(a[i], b[i], t));
    return out;
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const out = {};
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of keys) {
      if (k in a && k in b) out[k] = deepLerp(a[k], b[k], t);
      else out[k] = t < 0.5 ? a[k] : b[k];
    }
    return out;
  }
  return t < 0.5 ? a : b;
}

export class SceneBank {
  constructor(appSlug) {
    this.storageKey = `${appSlug}:scenes:v2`;
    this.slots = [null, null, null, null];
    this.activeSlot = 0;
    this._loadStorage();
  }

  _loadStorage() {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length === 4) this.slots = parsed;
    } catch { /* ignore */ }
  }

  _saveStorage() {
    try { localStorage.setItem(this.storageKey, JSON.stringify(this.slots)); } catch { /* ignore */ }
  }

  save(idx, snapshot) {
    if (idx < 0 || idx > 3) return;
    this.slots[idx] = JSON.parse(JSON.stringify(snapshot));
    this.activeSlot = idx;
    this._saveStorage();
  }

  load(idx) {
    if (idx < 0 || idx > 3 || !this.slots[idx]) return null;
    this.activeSlot = idx;
    return JSON.parse(JSON.stringify(this.slots[idx]));
  }

  has(idx) { return Boolean(this.slots[idx]); }

  morph(slotA, slotB, t) {
    const a = this.slots[slotA];
    const b = this.slots[slotB];
    if (!a || !b) return null;
    return deepLerp(a, b, Math.max(0, Math.min(1, t)));
  }
}

export class MidiLearnController {
  constructor(appSlug, onStatus = () => {}) {
    this.storageKey = `${appSlug}:midi-learn:v2`;
    this.onStatus = onStatus;
    this.learning = false;
    this.armedInputId = null;
    this.mappings = {};
    this.midiAccess = null;
    this._loadStorage();
    this._bindGlobalRangeClicks();
  }

  _loadStorage() {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (raw) this.mappings = JSON.parse(raw) || {};
    } catch { /* ignore */ }
  }

  _saveStorage() {
    try { localStorage.setItem(this.storageKey, JSON.stringify(this.mappings)); } catch { /* ignore */ }
  }

  async initMidi() {
    if (this.midiAccess) return true;
    if (!navigator.requestMIDIAccess) {
      this.onStatus('Web MIDI indisponível neste navegador');
      return false;
    }
    try {
      this.midiAccess = await navigator.requestMIDIAccess();
      const attachInputs = () => {
        for (const input of this.midiAccess.inputs.values()) {
          input.onmidimessage = (ev) => this._handleMidi(ev);
        }
      };
      attachInputs();
      this.midiAccess.onstatechange = attachInputs;
      return true;
    } catch {
      this.onStatus('Permissão MIDI recusada');
      return false;
    }
  }

  _bindGlobalRangeClicks() {
    document.addEventListener('pointerdown', (ev) => {
      if (!this.learning) return;
      const el = ev.target;
      if (el && el.tagName === 'INPUT' && el.type === 'range' && el.id) {
        this.armedInputId = el.id;
        document.querySelectorAll('.is-midi-armed').forEach((n) => n.classList.remove('is-midi-armed'));
        el.classList.add('is-midi-armed');
        this.onStatus(`MIDI Learn: mova um knob CC para "${el.id}"`);
      }
    }, true);
  }

  _handleMidi(ev) {
    const [status, d1, d2] = ev.data || [];
    if ((status & 0xf0) !== 0xb0) return;
    const cc = String(d1);
    const norm = d2 / 127;

    if (this.learning && this.armedInputId) {
      this.mappings[cc] = this.armedInputId;
      this._saveStorage();
      document.querySelectorAll('.is-midi-armed').forEach((n) => n.classList.remove('is-midi-armed'));
      this.onStatus(`MIDI CC${cc} mapeado → ${this.armedInputId}`);
      this.armedInputId = null;
      return;
    }

    const targetId = this.mappings[cc];
    if (!targetId) return;
    const inp = document.getElementById(targetId);
    if (!inp) return;
    const min = Number(inp.min || 0);
    const max = Number(inp.max || 1);
    const step = Number(inp.step || 0.01);
    let val = min + norm * (max - min);
    if (step > 0) val = Math.round(val / step) * step;
    inp.value = String(Math.max(min, Math.min(max, val)));
    inp.dispatchEvent(new Event('input', { bubbles: true }));
  }

  async toggleLearnMode() {
    if (!this.learning) {
      await this.initMidi();
      this.learning = true;
      document.body.classList.add('is-midi-learning');
      this.onStatus('MIDI Learn ativo: clique em um slider e mova um CC');
    } else {
      this.learning = false;
      this.armedInputId = null;
      document.body.classList.remove('is-midi-learning');
      document.querySelectorAll('.is-midi-armed').forEach((n) => n.classList.remove('is-midi-armed'));
      this.onStatus('MIDI Learn encerrado');
    }
    return this.learning;
  }

  clearMappings() {
    this.mappings = {};
    this._saveStorage();
    this.onStatus('Mapeamentos MIDI limpos');
  }
}

export function mountStudioPerformanceBar(options) {
  const {
    appSlug,
    captureSnapshot,
    applySnapshot,
    onToggleRecordWav,
    onToggleCvLink,
    onSendAudio,
    sendAudioLabel,
    extraButtons = [],
    onStatus = () => {}
  } = options;

  const sceneBank = new SceneBank(appSlug);
  const midiLearn = new MidiLearnController(appSlug, onStatus);

  const bar = document.createElement('div');
  bar.className = 'sayr-studio-bar';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'Sayr Studio v2.0 Performance Bar');

  const btnRec = document.createElement('button');
  btnRec.type = 'button';
  btnRec.id = 'btn-live-wav';
  btnRec.className = 'studio-pill-btn';
  btnRec.textContent = '● Gravar WAV';
  btnRec.addEventListener('click', async () => {
    const isRec = await onToggleRecordWav();
    btnRec.classList.toggle('is-recording', Boolean(isRec));
    btnRec.textContent = isRec ? '■ Parar WAV' : '● Gravar WAV';
  });
  bar.appendChild(btnRec);

  for (const extra of extraButtons) {
    const b = document.createElement('button');
    b.type = 'button';
    if (extra.id) b.id = extra.id;
    b.className = 'studio-pill-btn';
    b.textContent = extra.label;
    b.addEventListener('click', async () => {
      const res = await extra.onClick(b);
      if (typeof res === 'boolean') b.classList.toggle('is-recording', res);
    });
    bar.appendChild(b);
  }

  const btnCv = document.createElement('button');
  btnCv.type = 'button';
  btnCv.id = 'btn-link-cv';
  btnCv.className = 'studio-pill-btn';
  btnCv.textContent = '⟡ Link CV';
  btnCv.title = 'Conectar modulação CV ao vivo entre apps Sayr (BroadcastChannel)';
  let cvOn = false;
  btnCv.addEventListener('click', () => {
    cvOn = !cvOn;
    btnCv.classList.toggle('is-active', cvOn);
    onToggleCvLink?.(cvOn);
  });
  bar.appendChild(btnCv);

  if (typeof onSendAudio === 'function') {
    const btnSend = document.createElement('button');
    btnSend.type = 'button';
    btnSend.id = 'btn-send-audio-bridge';
    btnSend.className = 'studio-pill-btn';
    btnSend.textContent = sendAudioLabel || '↗ Enviar Áudio';
    btnSend.addEventListener('click', () => onSendAudio());
    bar.appendChild(btnSend);
  }

  const sceneWrap = document.createElement('div');
  sceneWrap.className = 'studio-scene-group';

  const sceneBtns = [];
  const labels = ['A', 'B', 'C', 'D'];
  let saveArmed = false;

  const btnSave = document.createElement('button');
  btnSave.type = 'button';
  btnSave.id = 'btn-scene-save';
  btnSave.className = 'studio-pill-btn';
  btnSave.textContent = 'Salvar';
  btnSave.addEventListener('click', () => {
    saveArmed = !saveArmed;
    btnSave.classList.toggle('is-recording', saveArmed);
    onStatus(saveArmed ? 'Clique em A, B, C ou D para salvar a cena atual' : 'Salvamento cancelado');
  });
  sceneWrap.appendChild(btnSave);

  const refreshSceneButtons = () => {
    sceneBtns.forEach((b, idx) => {
      b.classList.toggle('is-filled', sceneBank.has(idx));
      b.classList.toggle('is-active', sceneBank.activeSlot === idx && sceneBank.has(idx));
    });
  };

  labels.forEach((lbl, idx) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'studio-scene-btn';
    b.textContent = lbl;
    b.title = `Cena ${lbl} (Shift+Clique para salvar)`;
    b.addEventListener('click', (ev) => {
      if (saveArmed || ev.shiftKey || !sceneBank.has(idx)) {
        sceneBank.save(idx, captureSnapshot());
        saveArmed = false;
        btnSave.classList.remove('is-recording');
        refreshSceneButtons();
        onStatus(`Cena ${lbl} salva`);
      } else {
        const snap = sceneBank.load(idx);
        if (snap) {
          applySnapshot(snap);
          refreshSceneButtons();
          onStatus(`Cena ${lbl} carregada`);
        }
      }
    });
    sceneBtns.push(b);
    sceneWrap.appendChild(b);
  });

  const morphLabel = document.createElement('label');
  morphLabel.className = 'studio-morph-wrap';
  const morphSpan = document.createElement('span');
  morphSpan.textContent = 'Morph A↔B';
  const morphRng = document.createElement('input');
  morphRng.type = 'range';
  morphRng.id = 'rng-scene-morph';
  morphRng.min = '0';
  morphRng.max = '1';
  morphRng.step = '0.01';
  morphRng.value = '0';
  morphRng.addEventListener('input', () => {
    const t = Number(morphRng.value);
    const snap = sceneBank.morph(0, 1, t);
    if (snap) applySnapshot(snap);
    else onStatus('Salve as Cenas A e B para usar Morph A↔B');
  });
  morphLabel.append(morphSpan, morphRng);
  sceneWrap.appendChild(morphLabel);
  bar.appendChild(sceneWrap);

  const btnMidi = document.createElement('button');
  btnMidi.type = 'button';
  btnMidi.id = 'btn-midi-learn';
  btnMidi.className = 'studio-pill-btn';
  btnMidi.textContent = '🎛 MIDI Learn';
  btnMidi.addEventListener('click', async () => {
    const active = await midiLearn.toggleLearnMode();
    btnMidi.classList.toggle('is-active', active);
  });
  bar.appendChild(btnMidi);

  refreshSceneButtons();

  const shell = document.querySelector('.app-shell');
  const header = document.querySelector('.atelier-topbar');
  if (shell && header) header.insertAdjacentElement('afterend', bar);
  else document.body.prepend(bar);

  return { bar, sceneBank, midiLearn };
}
