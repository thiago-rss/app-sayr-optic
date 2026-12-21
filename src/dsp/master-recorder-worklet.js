/**
 * master-recorder-worklet.js — Captura stereo Float32 em tempo real sem bloquear a UI.
 */
class MasterRecorderWorklet extends AudioWorkletProcessor {
  constructor() {
    super();
    this.recording = false;
    this.leftChunks = [];
    this.rightChunks = [];
    this.totalFrames = 0;
    this.maxFrames = sampleRate * 180;
    this.port.onmessage = (ev) => {
      const msg = ev.data || {};
      if (msg.type === 'start') {
        this.leftChunks = [];
        this.rightChunks = [];
        this.totalFrames = 0;
        this.recording = true;
      } else if (msg.type === 'stop') {
        this.finish();
      }
    };
  }

  finish() {
    if (!this.recording && this.totalFrames === 0) return;
    this.recording = false;
    const left = new Float32Array(this.totalFrames);
    const right = new Float32Array(this.totalFrames);
    let offset = 0;
    for (let i = 0; i < this.leftChunks.length; i++) {
      left.set(this.leftChunks[i], offset);
      right.set(this.rightChunks[i], offset);
      offset += this.leftChunks[i].length;
    }
    this.leftChunks = [];
    this.rightChunks = [];
    this.totalFrames = 0;
    this.port.postMessage({ type: 'recorded', left, right, sampleRate }, [left.buffer, right.buffer]);
  }

  process(inputs) {
    if (!this.recording) return true;
    const inp = inputs[0];
    if (!inp || !inp[0]) return true;
    const chL = inp[0];
    const chR = inp[1] || inp[0];
    this.leftChunks.push(new Float32Array(chL));
    this.rightChunks.push(new Float32Array(chR));
    this.totalFrames += chL.length;
    if (this.totalFrames >= this.maxFrames) this.finish();
    return true;
  }
}

registerProcessor('master-recorder-worklet', MasterRecorderWorklet);
