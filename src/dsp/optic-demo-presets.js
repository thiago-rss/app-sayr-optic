/**
 * optic-demo-presets.js — 12 partituras gráficas curadas para o Sayr Optic v2.0.
 */

export const OPTIC_DEMO_PRESETS = {
  'harmonic-gliss': {
    id: 'harmonic-gliss',
    label: 'Glissando Harmônico (Âmbar + Ciano)',
    guide: 'harmonics',
    playMode: 'loop',
    durationSec: 10,
    speed: 1.0,
    inkLife: 0.25,
    layerGains: { sine: 1.0, odd: 0.85, noise: 0.7 },
    strokes: [
      {
        tool: 'line', timbre: 'sine', amp: 1.1, pan: -0.25, vibrato: 0.1,
        points: [{ x: 0.05, y: 0.72 }, { x: 0.32, y: 0.57 }, { x: 0.64, y: 0.57 }, { x: 0.95, y: 0.43 }]
      },
      {
        tool: 'line', timbre: 'odd', amp: 0.85, pan: 0.3, vibrato: 0.15,
        points: [{ x: 0.12, y: 0.43 }, { x: 0.48, y: 0.32 }, { x: 0.88, y: 0.39 }]
      },
      {
        tool: 'line', timbre: 'sine', amp: 0.9, pan: 0, vibrato: 0.05,
        points: [{ x: 0.05, y: 0.85 }, { x: 0.95, y: 0.85 }]
      }
    ]
  },
  'spectral-cloud': {
    id: 'spectral-cloud',
    label: 'Nuvem Espectral (3 Camadas)',
    guide: 'free',
    playMode: 'pingpong',
    durationSec: 12,
    speed: 1.0,
    inkLife: 0.45,
    layerGains: { sine: 0.95, odd: 0.85, noise: 1.0 },
    strokes: [
      {
        tool: 'spray', timbre: 'noise', amp: 1.0, pan: 0, vibrato: 0.2,
        points: Array.from({ length: 42 }, (_, i) => ({
          x: 0.08 + (i / 41) * 0.84,
          y: 0.28 + Math.sin(i * 0.7) * 0.12 + ((i % 5) - 2) * 0.02
        }))
      },
      { tool: 'dot', timbre: 'odd', amp: 1.2, pan: -0.5, vibrato: 0.1, points: [{ x: 0.18, y: 0.55 }] },
      { tool: 'dot', timbre: 'odd', amp: 1.2, pan: -0.15, vibrato: 0.1, points: [{ x: 0.38, y: 0.46 }] },
      { tool: 'dot', timbre: 'odd', amp: 1.2, pan: 0.2, vibrato: 0.1, points: [{ x: 0.58, y: 0.52 }] },
      { tool: 'dot', timbre: 'odd', amp: 1.2, pan: 0.55, vibrato: 0.1, points: [{ x: 0.78, y: 0.38 }] },
      {
        tool: 'line', timbre: 'sine', amp: 0.85, pan: 0, vibrato: 0.08,
        points: [{ x: 0.06, y: 0.78 }, { x: 0.50, y: 0.72 }, { x: 0.94, y: 0.78 }]
      }
    ]
  },
  'microtonal-weave': {
    id: 'microtonal-weave',
    label: 'Trama Microtonal 24-TET (Ping-Pong)',
    guide: 'microtonal',
    playMode: 'pingpong',
    durationSec: 8,
    speed: 1.15,
    inkLife: 0.3,
    layerGains: { sine: 1.0, odd: 0.9, noise: 0.65 },
    strokes: [
      {
        tool: 'line', timbre: 'sine', amp: 1.0, pan: -0.35, vibrato: 0.12,
        points: [
          { x: 0.08, y: 0.64 }, { x: 0.25, y: 0.64 }, { x: 0.26, y: 0.58 }, { x: 0.50, y: 0.58 },
          { x: 0.51, y: 0.53 }, { x: 0.75, y: 0.53 }, { x: 0.76, y: 0.48 }, { x: 0.92, y: 0.48 }
        ]
      },
      {
        tool: 'line', timbre: 'odd', amp: 0.8, pan: 0.35, vibrato: 0.18,
        points: [{ x: 0.15, y: 0.44 }, { x: 0.45, y: 0.44 }, { x: 0.46, y: 0.38 }, { x: 0.85, y: 0.38 }]
      }
    ]
  },
  'hijaz-prism': {
    id: 'hijaz-prism',
    label: 'Prisma Hijaz 24-TET',
    guide: 'microtonal',
    playMode: 'loop',
    durationSec: 11,
    speed: 0.95,
    inkLife: 0.35,
    layerGains: { sine: 1.1, odd: 0.95, noise: 0.5 },
    strokes: [
      {
        tool: 'line', timbre: 'sine', amp: 1.05, pan: 0, vibrato: 0.14,
        points: [{ x: 0.04, y: 0.76 }, { x: 0.96, y: 0.76 }]
      },
      {
        tool: 'line', timbre: 'odd', amp: 0.95, pan: -0.4, vibrato: 0.22,
        points: [
          { x: 0.08, y: 0.62 }, { x: 0.24, y: 0.60 }, { x: 0.40, y: 0.54 },
          { x: 0.58, y: 0.52 }, { x: 0.74, y: 0.46 }, { x: 0.92, y: 0.54 }
        ]
      },
      {
        tool: 'line', timbre: 'sine', amp: 0.75, pan: 0.45, vibrato: 0.18,
        points: [{ x: 0.18, y: 0.42 }, { x: 0.50, y: 0.36 }, { x: 0.86, y: 0.40 }]
      }
    ]
  },
  'cathedral-organ': {
    id: 'cathedral-organ',
    label: 'Órgão de Catedral Harmônico',
    guide: 'harmonics',
    playMode: 'loop',
    durationSec: 16,
    speed: 0.7,
    inkLife: 0.2,
    layerGains: { sine: 1.15, odd: 1.0, noise: 0.4 },
    strokes: [1, 2, 3, 4, 5, 6].map((r, i) => {
      const y = Math.max(0.08, Math.min(0.92, 1 - Math.log2((110 * r) / 55) / 7));
      return {
        tool: 'line',
        timbre: i % 2 === 0 ? 'sine' : 'odd',
        amp: Number((1.1 / (1 + i * 0.2)).toFixed(2)),
        pan: (i / 5) * 1.1 - 0.55,
        vibrato: 0.06,
        points: [{ x: 0.05 + i * 0.03, y }, { x: 0.5, y: y - 0.008 }, { x: 0.95 - i * 0.02, y }]
      };
    })
  },
  'aurora-ribbons': {
    id: 'aurora-ribbons',
    label: 'Fitas de Aurora (Vida Orgânica)',
    guide: 'free',
    playMode: 'pingpong',
    durationSec: 14,
    speed: 0.85,
    inkLife: 0.75,
    layerGains: { sine: 1.0, odd: 0.9, noise: 0.85 },
    strokes: [
      {
        tool: 'line', timbre: 'sine', amp: 0.95, pan: -0.5, vibrato: 0.25,
        points: Array.from({ length: 12 }, (_, i) => ({ x: 0.06 + (i / 11) * 0.88, y: 0.62 + Math.sin(i * 0.65) * 0.14 }))
      },
      {
        tool: 'line', timbre: 'odd', amp: 0.85, pan: 0.5, vibrato: 0.3,
        points: Array.from({ length: 12 }, (_, i) => ({ x: 0.06 + (i / 11) * 0.88, y: 0.42 + Math.cos(i * 0.55) * 0.12 }))
      },
      {
        tool: 'line', timbre: 'noise', amp: 0.7, pan: 0, vibrato: 0.15,
        points: Array.from({ length: 10 }, (_, i) => ({ x: 0.1 + (i / 9) * 0.8, y: 0.26 + Math.sin(i * 0.8) * 0.07 }))
      }
    ]
  },
  'kaleido-canon': {
    id: 'kaleido-canon',
    label: 'Cânone Caleidoscópico',
    guide: 'harmonics',
    playMode: 'loop',
    durationSec: 9,
    speed: 1.1,
    inkLife: 0.35,
    layerGains: { sine: 1.0, odd: 1.0, noise: 0.6 },
    strokes: [
      {
        tool: 'line', timbre: 'sine', amp: 1.0, pan: -0.6, vibrato: 0.12,
        points: [{ x: 0.06, y: 0.68 }, { x: 0.3, y: 0.52 }, { x: 0.55, y: 0.60 }, { x: 0.8, y: 0.44 }]
      },
      {
        tool: 'line', timbre: 'odd', amp: 0.85, pan: 0.6, vibrato: 0.16,
        points: [{ x: 0.20, y: 0.58 }, { x: 0.44, y: 0.42 }, { x: 0.69, y: 0.50 }, { x: 0.94, y: 0.34 }]
      },
      {
        tool: 'line', timbre: 'sine', amp: 0.75, pan: 0, vibrato: 0.08,
        points: [{ x: 0.06, y: 0.82 }, { x: 0.50, y: 0.76 }, { x: 0.94, y: 0.82 }]
      }
    ]
  },
  'obsidian-choir': {
    id: 'obsidian-choir',
    label: 'Coro de Obsidiana (Banda + Senoide)',
    guide: 'free',
    playMode: 'loop',
    durationSec: 18,
    speed: 0.65,
    inkLife: 0.55,
    layerGains: { sine: 0.95, odd: 0.65, noise: 1.2 },
    strokes: [
      { tool: 'line', timbre: 'sine', amp: 1.1, pan: 0, vibrato: 0.1, points: [{ x: 0.04, y: 0.84 }, { x: 0.96, y: 0.84 }] },
      { tool: 'line', timbre: 'noise', amp: 0.95, pan: -0.45, vibrato: 0.22, points: [{ x: 0.06, y: 0.56 }, { x: 0.5, y: 0.52 }, { x: 0.94, y: 0.58 }] },
      { tool: 'line', timbre: 'noise', amp: 0.9, pan: 0.45, vibrato: 0.22, points: [{ x: 0.08, y: 0.40 }, { x: 0.52, y: 0.36 }, { x: 0.92, y: 0.42 }] },
      { tool: 'line', timbre: 'odd', amp: 0.65, pan: 0, vibrato: 0.3, points: [{ x: 0.15, y: 0.28 }, { x: 0.5, y: 0.24 }, { x: 0.85, y: 0.28 }] }
    ]
  },
  'swarm-glimmer': {
    id: 'swarm-glimmer',
    label: 'Enxame Cintilante (Pontos & Spray)',
    guide: 'microtonal',
    playMode: 'loop',
    durationSec: 7,
    speed: 1.25,
    inkLife: 0.65,
    layerGains: { sine: 0.9, odd: 1.1, noise: 0.95 },
    strokes: [
      {
        tool: 'spray', timbre: 'odd', amp: 1.05, pan: -0.3, vibrato: 0.25,
        points: Array.from({ length: 36 }, (_, i) => ({
          x: 0.06 + (i / 35) * 0.88,
          y: 0.24 + ((i * 7) % 13) * 0.032
        }))
      },
      {
        tool: 'spray', timbre: 'noise', amp: 0.85, pan: 0.35, vibrato: 0.15,
        points: Array.from({ length: 28 }, (_, i) => ({
          x: 0.1 + (i / 27) * 0.8,
          y: 0.48 + Math.cos(i * 1.1) * 0.14
        }))
      }
    ]
  },
  'bayati-veil': {
    id: 'bayati-veil',
    label: 'Véu Bayati Microtonal',
    guide: 'microtonal',
    playMode: 'pingpong',
    durationSec: 13,
    speed: 0.9,
    inkLife: 0.4,
    layerGains: { sine: 1.1, odd: 0.85, noise: 0.7 },
    strokes: [
      {
        tool: 'line', timbre: 'sine', amp: 1.05, pan: -0.2, vibrato: 0.16,
        points: [
          { x: 0.06, y: 0.68 }, { x: 0.25, y: 0.64 }, { x: 0.42, y: 0.59 },
          { x: 0.62, y: 0.55 }, { x: 0.78, y: 0.64 }, { x: 0.94, y: 0.68 }
        ]
      },
      {
        tool: 'line', timbre: 'odd', amp: 0.8, pan: 0.4, vibrato: 0.2,
        points: [{ x: 0.12, y: 0.48 }, { x: 0.48, y: 0.44 }, { x: 0.88, y: 0.48 }]
      },
      {
        tool: 'line', timbre: 'sine', amp: 0.9, pan: 0, vibrato: 0.05,
        points: [{ x: 0.04, y: 0.82 }, { x: 0.96, y: 0.82 }]
      }
    ]
  },
  'pulsar-lattice': {
    id: 'pulsar-lattice',
    label: 'Rede de Pulsares (Ping-Pong)',
    guide: 'harmonics',
    playMode: 'pingpong',
    durationSec: 6,
    speed: 1.4,
    inkLife: 0.5,
    layerGains: { sine: 1.0, odd: 1.15, noise: 0.8 },
    strokes: Array.from({ length: 8 }, (_, i) => ({
      tool: 'dot',
      timbre: i % 3 === 0 ? 'sine' : i % 3 === 1 ? 'odd' : 'noise',
      amp: 1.15,
      pan: (i % 2 === 0 ? -0.55 : 0.55),
      vibrato: 0.18,
      points: [{ x: 0.1 + i * 0.11, y: 0.72 - (i % 4) * 0.14 }]
    }))
  },
  'solstice-swell': {
    id: 'solstice-swell',
    label: 'Maré do Solstício (Glissando Longo)',
    guide: 'free',
    playMode: 'pingpong',
    durationSec: 22,
    speed: 0.6,
    inkLife: 0.6,
    layerGains: { sine: 1.1, odd: 0.95, noise: 0.9 },
    strokes: [
      {
        tool: 'line', timbre: 'sine', amp: 1.1, pan: -0.4, vibrato: 0.12,
        points: [{ x: 0.04, y: 0.86 }, { x: 0.5, y: 0.56 }, { x: 0.96, y: 0.34 }]
      },
      {
        tool: 'line', timbre: 'odd', amp: 0.9, pan: 0.4, vibrato: 0.18,
        points: [{ x: 0.04, y: 0.36 }, { x: 0.5, y: 0.52 }, { x: 0.96, y: 0.78 }]
      },
      {
        tool: 'line', timbre: 'noise', amp: 0.75, pan: 0, vibrato: 0.25,
        points: [{ x: 0.12, y: 0.24 }, { x: 0.5, y: 0.18 }, { x: 0.88, y: 0.24 }]
      }
    ]
  }
};
