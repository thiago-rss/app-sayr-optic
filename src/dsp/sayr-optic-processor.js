const NUM_PARTIALS = 64;

class SayrOpticProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.phases = new Float64Array(NUM_PARTIALS);
    this.curFreq = new Float32Array(NUM_PARTIALS).fill(220);
    this.tgtFreq = new Float32Array(NUM_PARTIALS).fill(220);
    this.curAmp = new Float32Array(NUM_PARTIALS);
    this.tgtAmp = new Float32Array(NUM_PARTIALS);
    this.timbre = new Uint8Array(NUM_PARTIALS);
    this.noiseState = new Float32Array(NUM_PARTIALS);
    this.port.onmessage = (ev) => this.handleMessage(ev.data);
  }

  handleMessage(msg) {
    if (!msg) return;
    if (msg.type === 'ping') { this.port.postMessage({ type: 'pong', sampleRate }); return; }
    if (msg.type === 'setPartials' && Array.isArray(msg.partials)) {
      const list = msg.partials;
      for (let p = 0; p < NUM_PARTIALS; p++) {
        if (p < list.length) {
          const item = list[p];
          this.tgtFreq[p] = Math.max(55, Math.min(7040, item.freq || 220));
          this.tgtAmp[p] = Math.max(0, Math.min(0.45, item.amp || 0));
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

    outL.fill(0);
    if (outR !== outL) outR.fill(0);

    for (let p = 0; p < NUM_PARTIALS; p++) {
      const a0 = this.curAmp[p];
      const a1 = this.tgtAmp[p];
      if (a0 < 1e-5 && a1 < 1e-5) {
        this.curAmp[p] = 0;
        this.curFreq[p] = this.tgtFreq[p];
        continue;
      }

      const dA = (a1 - a0) * invN;
      const dF = (this.tgtFreq[p] - this.curFreq[p]) * invN;
      const mode = this.timbre[p];
      let phase = this.phases[p];
      let amp = a0;
      let freq = this.curFreq[p];
      let ns = this.noiseState[p];

      const pan = Math.max(-0.7, Math.min(0.7, (Math.log2(freq / 55) / 7) * 1.4 - 0.7));
      const gL = 0.5 - pan * 0.35;
      const gR = 0.5 + pan * 0.35;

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
      this.curFreq[p] = this.tgtFreq[p];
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
