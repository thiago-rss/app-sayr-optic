export const MIN_FREQ = 55;
export const MAX_FREQ = 7040;

export const TIMBRE_PALETTE = {
  sine: { label: 'Senoide Pura', color: '#e5a93c' },
  odd: { label: 'Harmônicos Ímpares', color: '#5bc0be' },
  noise: { label: 'Banda Estreita', color: '#d972ff' }
};

export function yNormToFreq(yNorm) {
  return MIN_FREQ * Math.pow(2, (1 - Math.max(0, Math.min(1, yNorm))) * 7);
}

export function freqToYNorm(freq) {
  return 1 - Math.log2(Math.max(MIN_FREQ, Math.min(MAX_FREQ, freq)) / MIN_FREQ) / 7;
}

export function evaluateScoreAtTime(strokes, tNorm, maxPartials = 64) {
  const partials = [];
  const hitWindow = 0.014;

  for (const stroke of strokes) {
    if (!stroke.points || stroke.points.length === 0) continue;

    if (stroke.tool === 'dot') {
      const pt = stroke.points[0];
      const dt = Math.abs(tNorm - pt.x);
      if (dt <= 0.02) {
        partials.push({ freq: yNormToFreq(pt.y), amp: 0.24 * (1 - dt / 0.02), timbre: stroke.timbre });
      }
      continue;
    }

    if (stroke.tool === 'spray') {
      for (const pt of stroke.points) {
        const dt = Math.abs(tNorm - pt.x);
        if (dt <= hitWindow) {
          partials.push({ freq: yNormToFreq(pt.y), amp: 0.075 * (1 - dt / hitWindow), timbre: stroke.timbre });
          if (partials.length >= maxPartials) return partials;
        }
      }
      continue;
    }

    const pts = stroke.points;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const minX = Math.min(a.x, b.x);
      const maxX = Math.max(a.x, b.x);
      if (tNorm >= minX && tNorm <= maxX) {
        const span = maxX - minX;
        const u = span > 1e-6 ? (tNorm - a.x) / (b.x - a.x) : 0.5;
        const y = a.y + (b.y - a.y) * Math.max(0, Math.min(1, u));
        partials.push({ freq: yNormToFreq(y), amp: 0.14, timbre: stroke.timbre });
        break;
      }
    }
    if (partials.length >= maxPartials) break;
  }

  return partials.slice(0, maxPartials);
}

export function renderOpticScoreOffline(strokes, durationSec = 10, sampleRate = 48000) {
  const numFrames = Math.max(128, Math.floor(durationSec * sampleRate));
  const outL = new Float32Array(numFrames);
  const outR = new Float32Array(numFrames);

  const NUM_PARTIALS = 64;
  const phases = new Float64Array(NUM_PARTIALS);
  const curFreq = new Float32Array(NUM_PARTIALS).fill(220);
  const curAmp = new Float32Array(NUM_PARTIALS);
  const twoPiOverSr = (2 * Math.PI) / sampleRate;
  const blockSize = 128;

  for (let start = 0; start < numFrames; start += blockSize) {
    const n = Math.min(blockSize, numFrames - start);
    const partials = evaluateScoreAtTime(strokes, start / numFrames, NUM_PARTIALS);

    for (let p = 0; p < NUM_PARTIALS; p++) {
      const item = partials[p];
      const a0 = curAmp[p];
      const a1 = item ? item.amp : 0;
      const f0 = curFreq[p];
      const f1 = item ? item.freq : f0;
      const mode = item?.timbre === 'odd' ? 1 : item?.timbre === 'noise' ? 2 : 0;

      if (a0 < 1e-5 && a1 < 1e-5) { curAmp[p] = 0; curFreq[p] = f1; continue; }

      const dA = (a1 - a0) / n;
      const dF = (f1 - f0) / n;
      let amp = a0, freq = f0, phase = phases[p];

      const pan = Math.max(-0.7, Math.min(0.7, (Math.log2(Math.max(55, freq) / 55) / 7) * 1.4 - 0.7));
      const gL = 0.5 - pan * 0.35;
      const gR = 0.5 + pan * 0.35;

      for (let i = 0; i < n; i++) {
        amp += dA;
        freq += dF;
        phase += freq * twoPiOverSr;
        if (phase > 6.28318530718) phase -= 6.28318530718;

        let s = Math.sin(phase);
        if (mode === 1) s = 0.72 * s + 0.20 * Math.sin(phase * 3) + 0.08 * Math.sin(phase * 5);
        else if (mode === 2) s = Math.sin(phase + Math.sin(phase * 0.37) * 0.8) * 0.85;
        const v = s * amp;
        outL[start + i] += v * gL;
        outR[start + i] += v * gR;
      }

      phases[p] = phase;
      curAmp[p] = a1;
      curFreq[p] = f1;
    }
  }

  for (let i = 0; i < numFrames; i++) {
    outL[i] = Math.tanh(outL[i] * 0.9);
    outR[i] = Math.tanh(outR[i] * 0.9);
  }
  return { left: outL, right: outR, sampleRate };
}

export function exportScoreToSvg(strokes, durationSec = 10, width = 1200, height = 600) {
  const lines = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`,
    `  <metadata>`,
    `    <sayr-optic durationSec="${durationSec}" minFreqHz="${MIN_FREQ}" maxFreqHz="${MAX_FREQ}" strokes="${strokes.length}" />`,
    `  </metadata>`,
    `  <rect width="100%" height="100%" fill="#0b0d12" />`
  ];

  for (const stroke of strokes) {
    const color = TIMBRE_PALETTE[stroke.timbre]?.color || '#e5a93c';
    if (stroke.tool === 'dot' || stroke.tool === 'spray') {
      const rad = stroke.tool === 'dot' ? 6 : 2.5;
      for (const pt of stroke.points) {
        lines.push(`  <circle cx="${(pt.x * width).toFixed(2)}" cy="${(pt.y * height).toFixed(2)}" r="${rad}" fill="${color}" fill-opacity="0.88" />`);
      }
    } else if (stroke.points.length >= 2) {
      const d = stroke.points
        .map((pt, idx) => `${idx === 0 ? 'M' : 'L'}${(pt.x * width).toFixed(2)} ${(pt.y * height).toFixed(2)}`)
        .join(' ');
      lines.push(`  <path d="${d}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />`);
    }
  }

  lines.push('</svg>');
  return lines.join('\n');
}
