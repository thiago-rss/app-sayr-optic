/**
 * optic-demo-presets.js — Partituras gráficas de demonstração para conferência auditiva imediata.
 */

export const OPTIC_DEMO_PRESETS = {
  'harmonic-gliss': {
    id: 'harmonic-gliss',
    label: 'Demo: Glissando Harmônico (Âmbar + Ciano)',
    guide: 'harmonics',
    playMode: 'loop',
    durationSec: 10,
    speed: 1.0,
    layerGains: { sine: 1.0, odd: 0.85, noise: 0.7 },
    strokes: [
      {
        tool: 'line',
        timbre: 'sine',
        amp: 1.1,
        points: [
          { x: 0.05, y: 0.72 },
          { x: 0.32, y: 0.57 },
          { x: 0.64, y: 0.57 },
          { x: 0.95, y: 0.43 }
        ]
      },
      {
        tool: 'line',
        timbre: 'odd',
        amp: 0.85,
        points: [
          { x: 0.12, y: 0.43 },
          { x: 0.48, y: 0.32 },
          { x: 0.88, y: 0.39 }
        ]
      },
      {
        tool: 'line',
        timbre: 'sine',
        amp: 0.9,
        points: [
          { x: 0.05, y: 0.85 },
          { x: 0.95, y: 0.85 }
        ]
      }
    ]
  },
  'spectral-cloud': {
    id: 'spectral-cloud',
    label: 'Demo: Nuvem Espectral (3 Camadas)',
    guide: 'free',
    playMode: 'pingpong',
    durationSec: 12,
    speed: 1.0,
    layerGains: { sine: 0.95, odd: 0.85, noise: 1.0 },
    strokes: [
      {
        tool: 'spray',
        timbre: 'noise',
        amp: 1.0,
        points: Array.from({ length: 42 }, (_, i) => ({
          x: 0.08 + (i / 41) * 0.84,
          y: 0.28 + Math.sin(i * 0.7) * 0.12 + ((i % 5) - 2) * 0.02
        }))
      },
      { tool: 'dot', timbre: 'odd', amp: 1.2, points: [{ x: 0.18, y: 0.55 }] },
      { tool: 'dot', timbre: 'odd', amp: 1.2, points: [{ x: 0.38, y: 0.46 }] },
      { tool: 'dot', timbre: 'odd', amp: 1.2, points: [{ x: 0.58, y: 0.52 }] },
      { tool: 'dot', timbre: 'odd', amp: 1.2, points: [{ x: 0.78, y: 0.38 }] },
      {
        tool: 'line',
        timbre: 'sine',
        amp: 0.85,
        points: [
          { x: 0.06, y: 0.78 },
          { x: 0.50, y: 0.72 },
          { x: 0.94, y: 0.78 }
        ]
      }
    ]
  },
  'microtonal-weave': {
    id: 'microtonal-weave',
    label: 'Demo: Trama Microtonal 24-TET (Ping-Pong)',
    guide: 'microtonal',
    playMode: 'pingpong',
    durationSec: 8,
    speed: 1.15,
    layerGains: { sine: 1.0, odd: 0.9, noise: 0.65 },
    strokes: [
      {
        tool: 'line',
        timbre: 'sine',
        amp: 1.0,
        points: [
          { x: 0.08, y: 0.64 },
          { x: 0.25, y: 0.64 },
          { x: 0.26, y: 0.58 },
          { x: 0.50, y: 0.58 },
          { x: 0.51, y: 0.53 },
          { x: 0.75, y: 0.53 },
          { x: 0.76, y: 0.48 },
          { x: 0.92, y: 0.48 }
        ]
      },
      {
        tool: 'line',
        timbre: 'odd',
        amp: 0.8,
        points: [
          { x: 0.15, y: 0.44 },
          { x: 0.45, y: 0.44 },
          { x: 0.46, y: 0.38 },
          { x: 0.85, y: 0.38 }
        ]
      }
    ]
  }
};
