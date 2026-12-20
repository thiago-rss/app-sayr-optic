export const MIN_FREQ = 55;
export const MAX_FREQ = 7040;
export const MAX_PARTIALS = 128;

export const TIMBRE_PALETTE = {
  sine: { label: 'Senoide Pura', color: '#e5a93c' },
  odd: { label: 'Harmônicos Ímpares', color: '#5bc0be' },
  noise: { label: 'Banda Estreita', color: '#d972ff' }
};

const COLOR_TO_TIMBRE = {
  '#e5a93c': 'sine',
  '#5bc0be': 'odd',
  '#d972ff': 'noise'
};

export function yNormToFreq(yNorm) {
  return MIN_FREQ * Math.pow(2, (1 - Math.max(0, Math.min(1, yNorm))) * 7);
}

export function freqToYNorm(freq) {
  return 1 - Math.log2(Math.max(MIN_FREQ, Math.min(MAX_FREQ, freq)) / MIN_FREQ) / 7;
}

export function snapYToGuide(yNorm, guide = 'free') {
  const clamped = Math.max(0, Math.min(1, yNorm));
  if (guide === 'harmonics') {
    const f = yNormToFreq(clamped);
    let bestF = 110;
    let bestDist = Infinity;
    for (let k = 1; k <= 64; k++) {
      const hf = 110 * k;
      if (hf > MAX_FREQ) break;
      const dist = Math.abs(Math.log2(f / hf));
      if (dist < bestDist) {
        bestDist = dist;
        bestF = hf;
      }
    }
    if (Math.abs(Math.log2(f / 55)) < bestDist) bestF = 55;
    return freqToYNorm(bestF);
  }
  if (guide === 'microtonal') {
    const f = yNormToFreq(clamped);
    const qStep = Math.round(Math.log2(f / MIN_FREQ) * 24);
    const snappedF = Math.max(MIN_FREQ, Math.min(MAX_FREQ, MIN_FREQ * Math.pow(2, qStep / 24)));
    return freqToYNorm(snappedF);
  }
  return clamped;
}

export function evaluateScoreAtTime(strokes, tNorm, maxPartials = MAX_PARTIALS, layerGains = null) {
  const partials = [];
  const hitWindow = 0.014;

  const gainFor = (timbre) => {
    if (!layerGains) return 1;
    const g = layerGains[timbre];
    return Number.isFinite(g) ? Math.max(0, Math.min(1.5, g)) : 1;
  };

  for (const stroke of strokes) {
    if (!stroke.points || stroke.points.length === 0) continue;
    const lg = gainFor(stroke.timbre);
    if (lg <= 1e-4) continue;
    const strokeAmp = Number.isFinite(stroke.amp) ? Math.max(0.2, Math.min(1.5, stroke.amp)) : 1.0;

    if (stroke.tool === 'dot') {
      const pt = stroke.points[0];
      const dt = Math.abs(tNorm - pt.x);
      if (dt <= 0.02) {
        partials.push({
          freq: yNormToFreq(pt.y),
          amp: 0.24 * (1 - dt / 0.02) * lg * strokeAmp,
          timbre: stroke.timbre,
          pan: stroke.pan,
          vibrato: stroke.vibrato ?? 0
        });
      }
      continue;
    }

    if (stroke.tool === 'spray') {
      for (const pt of stroke.points) {
        const dt = Math.abs(tNorm - pt.x);
        if (dt <= hitWindow) {
          partials.push({
            freq: yNormToFreq(pt.y),
            amp: 0.075 * (1 - dt / hitWindow) * lg * strokeAmp,
            timbre: stroke.timbre,
            pan: stroke.pan,
            vibrato: stroke.vibrato ?? 0
          });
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
        partials.push({
          freq: yNormToFreq(y),
          amp: 0.14 * lg * strokeAmp,
          timbre: stroke.timbre,
          pan: stroke.pan,
          vibrato: stroke.vibrato ?? 0
        });
        break;
      }
    }
    if (partials.length >= maxPartials) break;
  }

  return partials.slice(0, maxPartials);
}

export function renderOpticScoreOffline(strokes, durationSec = 10, sampleRate = 48000, layerGains = null) {
  const numFrames = Math.max(128, Math.floor(durationSec * sampleRate));
  const outL = new Float32Array(numFrames);
  const outR = new Float32Array(numFrames);

  const phases = new Float64Array(MAX_PARTIALS);
  const curFreq = new Float32Array(MAX_PARTIALS).fill(220);
  const curAmp = new Float32Array(MAX_PARTIALS);
  const twoPiOverSr = (2 * Math.PI) / sampleRate;
  const blockSize = 128;

  for (let start = 0; start < numFrames; start += blockSize) {
    const n = Math.min(blockSize, numFrames - start);
    const partials = evaluateScoreAtTime(strokes, start / numFrames, MAX_PARTIALS, layerGains);

    for (let p = 0; p < MAX_PARTIALS; p++) {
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
    const amp = Number.isFinite(stroke.amp) ? Math.max(0.2, Math.min(1.5, stroke.amp)) : 1.0;
    if (stroke.tool === 'dot' || stroke.tool === 'spray') {
      const rad = stroke.tool === 'dot' ? (6 * amp).toFixed(2) : '2.5';
      for (const pt of stroke.points) {
        lines.push(`  <circle cx="${(pt.x * width).toFixed(2)}" cy="${(pt.y * height).toFixed(2)}" r="${rad}" fill="${color}" fill-opacity="0.88" data-amp="${amp.toFixed(2)}" />`);
      }
    } else if (stroke.points.length >= 2) {
      const d = stroke.points
        .map((pt, idx) => `${idx === 0 ? 'M' : 'L'}${(pt.x * width).toFixed(2)} ${(pt.y * height).toFixed(2)}`)
        .join(' ');
      lines.push(`  <path d="${d}" fill="none" stroke="${color}" stroke-width="${(3 * amp).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" data-amp="${amp.toFixed(2)}" />`);
    }
  }

  lines.push('</svg>');
  return lines.join('\n');
}

export function parseScoreFromSvg(svgText) {
  if (typeof svgText !== 'string' || !svgText.includes('<svg')) {
    throw new Error('Arquivo SVG inválido.');
  }

  let width = 1200;
  let height = 600;
  const vbMatch = svgText.match(/viewBox\s*=\s*"([^"]+)"/i);
  if (vbMatch) {
    const parts = vbMatch[1].trim().split(/[\s,]+/).map(Number);
    if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
      width = parts[2];
      height = parts[3];
    }
  }

  let durationSec = 10;
  const metaMatch = svgText.match(/<sayr-optic[^>]*durationSec\s*=\s*"([^"]+)"/i);
  if (metaMatch && Number.isFinite(Number(metaMatch[1]))) {
    durationSec = Math.max(4, Math.min(30, Number(metaMatch[1])));
  }

  const strokes = [];
  const sprayByTimbre = { sine: [], odd: [], noise: [] };

  const pathRegex = /<path\b([^>]*)\/>/gi;
  let m;
  while ((m = pathRegex.exec(svgText)) !== null) {
    const attrs = m[1];
    const dMatch = attrs.match(/\bd\s*=\s*"([^"]+)"/i);
    if (!dMatch) continue;
    const strokeMatch = attrs.match(/\bstroke\s*=\s*"([^"]+)"/i);
    const ampMatch = attrs.match(/\bdata-amp\s*=\s*"([^"]+)"/i);
    const timbre = COLOR_TO_TIMBRE[(strokeMatch?.[1] || '').toLowerCase()] || 'sine';
    const amp = Number.isFinite(Number(ampMatch?.[1])) ? Number(ampMatch[1]) : 1.0;

    const points = [];
    const coordRegex = /[ML]\s*(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)/gi;
    let cm;
    while ((cm = coordRegex.exec(dMatch[1])) !== null) {
      points.push({
        x: Math.max(0, Math.min(1, Number(cm[1]) / width)),
        y: Math.max(0, Math.min(1, Number(cm[2]) / height))
      });
    }
    if (points.length >= 2) {
      strokes.push({ tool: 'line', timbre, amp, points });
    }
  }

  const circleRegex = /<circle\b([^>]*)\/>/gi;
  while ((m = circleRegex.exec(svgText)) !== null) {
    const attrs = m[1];
    const cx = Number(attrs.match(/\bcx\s*=\s*"([^"]+)"/i)?.[1]);
    const cy = Number(attrs.match(/\bcy\s*=\s*"([^"]+)"/i)?.[1]);
    const r = Number(attrs.match(/\br\s*=\s*"([^"]+)"/i)?.[1] ?? 6);
    const ampMatch = attrs.match(/\bdata-amp\s*=\s*"([^"]+)"/i);
    const amp = Number.isFinite(Number(ampMatch?.[1])) ? Number(ampMatch[1]) : 1.0;
    if (!Number.isFinite(cx) || !Number.isFinite(cy)) continue;
    const fillMatch = attrs.match(/\bfill\s*=\s*"([^"]+)"/i);
    const timbre = COLOR_TO_TIMBRE[(fillMatch?.[1] || '').toLowerCase()] || 'sine';
    const pt = {
      x: Math.max(0, Math.min(1, cx / width)),
      y: Math.max(0, Math.min(1, cy / height))
    };
    if (r >= 3.5) {
      strokes.push({ tool: 'dot', timbre, amp, points: [pt] });
    } else {
      sprayByTimbre[timbre].push(pt);
    }
  }

  for (const [timbre, pts] of Object.entries(sprayByTimbre)) {
    if (pts.length > 0) strokes.push({ tool: 'spray', timbre, amp: 1.0, points: pts });
  }

  return { durationSec, strokes };
}
