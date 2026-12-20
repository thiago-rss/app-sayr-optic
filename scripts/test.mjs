import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_PARTIALS,
  evaluateScoreAtTime,
  exportScoreToSvg,
  parseScoreFromSvg,
  renderOpticScoreOffline,
  snapYToGuide,
  yNormToFreq
} from '../src/dsp/optic-score-model.js';
import { OPTIC_DEMO_PRESETS } from '../src/dsp/optic-demo-presets.js';
import { encodeWavArrayBufferFromChannels } from '../src/core/wav-encoder.js';

test('optic-score-model: 128 parciais, amp por traço, snap, demos, round-trip SVG e WAV 24-bit', () => {
  assert.equal(MAX_PARTIALS, 128);
  assert.ok(Object.keys(OPTIC_DEMO_PRESETS).length >= 3);

  const snappedHarm = yNormToFreq(snapYToGuide(0.51, 'harmonics'));
  assert.ok(Math.abs(snappedHarm / 110 - Math.round(snappedHarm / 110)) < 1e-3);
  const snappedMicro = yNormToFreq(snapYToGuide(0.43, 'microtonal'));
  const qSteps = Math.log2(snappedMicro / 55) * 24;
  assert.ok(Math.abs(qSteps - Math.round(qSteps)) < 1e-3);

  const strokes = [
    { tool: 'line', timbre: 'sine', amp: 1.25, points: [{ x: 0.1, y: 0.5 }, { x: 0.9, y: 0.3 }] },
    { tool: 'dot', timbre: 'odd', amp: 0.7, points: [{ x: 0.5, y: 0.4 }] },
    { tool: 'spray', timbre: 'noise', amp: 1.0, points: [{ x: 0.5, y: 0.6 }, { x: 0.505, y: 0.62 }] }
  ];

  const partialsAll = evaluateScoreAtTime(strokes, 0.5, MAX_PARTIALS, { sine: 1, odd: 1, noise: 1 });
  assert.ok(partialsAll.length >= 3);
  assert.ok(partialsAll[0].amp > 0.16); // amp 1.25 * 0.14

  const partialsMutedNoise = evaluateScoreAtTime(strokes, 0.5, MAX_PARTIALS, { sine: 1, odd: 1, noise: 0 });
  assert.ok(partialsMutedNoise.every((p) => p.timbre !== 'noise'));

  const svg = exportScoreToSvg(strokes, 14);
  assert.ok(svg.startsWith('<?xml') && svg.includes('<svg') && svg.includes('</svg>'));
  const parsed = parseScoreFromSvg(svg);
  assert.equal(parsed.durationSec, 14);
  assert.equal(parsed.strokes.length, 3);
  assert.equal(parsed.strokes[0].amp, 1.25);

  const demo = OPTIC_DEMO_PRESETS['spectral-cloud'];
  const { left, right, sampleRate } = renderOpticScoreOffline(demo.strokes, 0.4, 48000, demo.layerGains);
  let peak = 0;
  for (let i = 0; i < left.length; i++) {
    assert.ok(Number.isFinite(left[i]) && Number.isFinite(right[i]));
    peak = Math.max(peak, Math.abs(left[i]));
  }
  assert.ok(peak > 0.01);

  const ab = encodeWavArrayBufferFromChannels([left, right], sampleRate, { bitDepth: 24 });
  assert.equal(ab.byteLength, 44 + left.length * 2 * 3);
});
