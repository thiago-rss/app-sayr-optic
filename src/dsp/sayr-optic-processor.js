const NUM_PARTIALS = 128;

class SayrOpticProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.phases = new Float64Array(NUM_PARTIALS);
    this.curFreq = new Float32Array(NUM_PARTIALS).fill(220);
    this.tgtFreq = new Float32Array(NUM_PARTIALS).fill(220);
    this.curAmp = new Float32Array(NUM_PARTIALS);
    this.tgtAmp = new Float32Array(NUM_PARTIALS);
    this.pan = new Float32Array(NUM_PARTIALS);
    this.vibrato = new Float32Array(NUM_PARTIALS);
    this.timbre = new Uint8Array(NUM_PARTIALS);
    this.noiseState = new Float32Array(NUM_PARTIALS);
    this.lifePhase = new Float32Array(NUM_PARTIALS);
    for (let p = 0; p < NUM_PARTIALS; p++) {
      this.lifePhase[p] = (p * 1.61803398875) % 6.28318530718;
    }
    this.layerGains = new Float32Array([1.0, 1.0, 1.0]);
    this.smoothing = 0.25;
    this.inkLife = 0.25;
    this.vibPhase = 0;
    this.port.onmessage = (ev) => this.handleMessage(ev.data);
  }

  handleMessage(msg) {
    if (!msg) return;
    if (msg.type === 'ping') {
      this.port.postMessage({ type: 'pong', sampleRate, numPartials: NUM_PARTIALS });
      return;
    }
    if (msg.type === 'setSmoothing' && Number.isFinite(msg.value)) {
      this.smoothing = Math.max(0, Math.min(0.92, msg.value));
      return;
    }
    if (msg.type === 'setInkLife' && Number.isFinite(msg.value)) {
      this.inkLife = Math.max(0, Math.min(1, msg.value));
      return;
    }
    if (msg.type === 'setLayerGains' && msg.gains) {
      if (Number.isFinite(msg.gains.sine)) this.layerGains[0] = Math.max(0, Math.min(1.5, msg.gains.sine));
      if (Number.isFinite(msg.gains.odd)) this.layerGains[1] = Math.max(0, Math.min(1.5, msg.gains.odd));
      if (Number.isFinite(msg.gains.noise)) this.layerGains[2] = Math.max(0, Math.min(1.5, msg.gains.noise));
      return;
    }
    if (msg.type === 'setPartials' && Array.isArray(msg.partials)) {
      const list = msg.partials;
      for (let p = 0; p < NUM_PARTIALS; p++) {
        if (p < list.length) {
          const item = list[p];
          this.tgtFreq[p] = Math.max(55, Math.min(7040, item.freq || 220));
          this.tgtAmp[p] = Math.max(0, Math.min(0.45, item.amp || 0));
          this.pan[p] = Number.isFinite(item.pan) ? Math.max(-1, Math.min(1, item.pan)) : NaN;
          this.vibrato[p] = Number.isFinite(item.vibrato) ? Math.max(0, Math.min(1, item.vibrato)) : 0;
          this.timbre[p] = item.timbre === 'odd' ? 1 : item.timbre === 'noise' ? 2 : 0;
        } else {
          this.tgtAmp[p] = 0;
        }
      }
    } else if (msg.type === 'silence') {
      this.tgtAmp.fill(0);
    }
  }

  process(_inputs, outputs) {
    const output = outputs[0];
    if (!output || output.length === 0) return true;
    const outL = output[0];
    const outR = output[1] || outL;
    const n = outL.length;
    const invN = 1 / n;
    const twoPiOverSr = (2 * Math.PI) / sampleRate;
    const blockSec = n / sampleRate;
    this.vibPhase = (this.vibPhase + 5.6 * twoPiOverSr * n) % 6.28318530718;
    const vibLfo = Math.sin(this.vibPhase);
    const life = this.inkLife;

    outL.fill(0);
    if (outR !== outL) outR.fill(0);

    for (let p = 0; p < NUM_PARTIALS; p++) {
      const mode = this.timbre[p];
      const layerGain = this.layerGains[mode] ?? 1;
      const a0 = this.curAmp[p];

      let lifeAmpMod = 1;
      let lifeFreqMod = 1;
      if (life > 0.005) {
        const rate = 0.32 + (p % 11) * 0.13;
        const lp = (this.lifePhase[p] + rate * 6.28318530718 * blockSec) % 6.28318530718;
        this.lifePhase[p] = lp;
        lifeFreqMod = 1 + Math.sin(lp) * life * 0.015;
        lifeAmpMod = 1 + Math.cos(lp * 0.73) * life * 0.24;
      }

      const rawTarget = this.tgtAmp[p] * layerGain * lifeAmpMod;
      const a1 = a0 + (rawTarget - a0) * (1 - this.smoothing * 0.92);
      if (a0 < 1e-5 && a1 < 1e-5) {
        this.curAmp[p] = 0;
        this.curFreq[p] = this.tgtFreq[p];
        continue;
      }

      const dA = (a1 - a0) * invN;
      const vibMod = 1 + this.vibrato[p] * 0.035 * vibLfo;
      const targetF = this.tgtFreq[p] * vibMod * lifeFreqMod;
      const dF = (targetF - this.curFreq[p]) * invN;
      let phase = this.phases[p];
      let amp = a0;
      let freq = this.curFreq[p];
      let ns = this.noiseState[p];

      const autoPan = Math.max(-0.7, Math.min(0.7, (Math.log2(Math.max(55, freq) / 55) / 7) * 1.4 - 0.7));
      const panVal = Number.isFinite(this.pan[p]) ? this.pan[p] : autoPan;
      const gL = 0.5 - panVal * 0.42;
      const gR = 0.5 + panVal * 0.42;

      for (let i = 0; i < n; i++) {
        amp += dA;
        freq += dF;
        phase += freq * twoPiOverSr;
        if (phase > 6.28318530718) phase -= 6.28318530718;

        let s = Math.sin(phase);
        if (mode === 1) s = 0.72 * s + 0.20 * Math.sin(phase * 3) + 0.08 * Math.sin(phase * 5);
        else if (mode === 2) {
          ns = ns * 0.92 + (Math.random() * 2 - 1) * 0.08;
          s = Math.sin(phase + ns * 2.2) * (0.65 + Math.abs(ns) * 1.4);
        }

        const val = s * amp;
        outL[i] += val * gL;
        if (outR !== outL) outR[i] += val * gR;
      }

      this.phases[p] = phase;
      this.curAmp[p] = a1;
      this.curFreq[p] = targetF;
      this.noiseState[p] = ns;
    }

    for (let i = 0; i < n; i++) {
      outL[i] = Math.tanh(outL[i] * 0.9);
      if (outR !== outL) outR[i] = Math.tanh(outR[i] * 0.9);
    }

    return true;
  }
}

registerProcessor('sayr-optic-processor', SayrOpticProcessor);
