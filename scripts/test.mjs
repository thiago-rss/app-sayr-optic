import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateScoreAtTime,
  exportScoreToSvg,
  renderOpticScoreOffline
} from '../src/dsp/optic-score-model.js';
import { encodeWavArrayBufferFromChannels } from '../src/core/wav-encoder.js';

test('optic-score-model: avalia parciais, renderiza WAV sem NaN e gera SVG válido', () => {
  const strokes = [
    { tool: 'line', timbre: 'sine', points: [{ x: 0.1, y: 0.5 }, { x: 0.9, y: 0.3 }] },
    { tool: 'dot', timbre: 'odd', points: [{ x: 0.5, y: 0.4 }] }
  ];

  const partials = evaluateScoreAtTime(strokes, 0.5, 64);
  assert.ok(partials.length >= 2);

  const { left, right, sampleRate } = renderOpticScoreOffline(strokes, 0.5, 48000);
  let peak = 0;
  for (let i = 0; i < left.length; i++) {
    assert.ok(Number.isFinite(left[i]) && Number.isFinite(right[i]));
    peak = Math.max(peak, Math.abs(left[i]));
  }
  assert.ok(peak > 0.01);

  const ab = encodeWavArrayBufferFromChannels([left, right], sampleRate, { bitDepth: 24 });
  assert.equal(ab.byteLength, 44 + left.length * 2 * 3);

  const svg = exportScoreToSvg(strokes, 10);
  assert.ok(svg.startsWith('<?xml') && svg.includes('<svg') && svg.includes('</svg>'));
  assert.ok(svg.includes('<path') && svg.includes('<circle'));
});
