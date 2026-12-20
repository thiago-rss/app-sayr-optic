/**
 * optic-canvas.js (v1.5.1) — Estética Ateliê Sayr Studio · Espectro Mineral & Profundidade Luminosa
 * - Distribuição cromática rica em 8 pigmentos joia/minerais alinhados ao Sayr Tape, Kinetix e Body
 *   (ouro brunido, ciano Bósforo, ametista, esmeralda verdigris, cobre âmbar, lápis-lazúli, carmim, celadon)
 * - Gradientes reais ao longo de cada traço + halo luminoso + filamento especular interno (zero visual chapado)
 * - Sobretons harmônicos em cor complementar + partículas luminosas multicoloridas e anéis acústicos
 * - Mantém 100% da edição de nós, Bézier, snap, desfazer/refazer e exportação PNG/SVG/WAV
 */

import { freqToYNorm, yNormToFreq, snapYToGuide } from '../dsp/optic-score-model.js';

function readAtelierPalette() {
  const cs = getComputedStyle(document.documentElement);
  const g = (v, fb) => (cs.getPropertyValue(v) || '').trim() || fb;
  const light = document.documentElement.getAttribute('data-mode') === 'light' ||
    document.documentElement.getAttribute('data-color-scheme') === 'light';

  const accent = g('--accent', light ? '#9a6515' : '#dfb86c');
  const accent2 = g('--accent-2', light ? '#6e468a' : '#c8a3de');

  // Curated 8-color Sayr Studio jewel & mineral spectrum (aligned with Tape & Kinetix)
  const spectrumDark = [
    accent,     // 0: Burnished Gold / Brass
    '#4cc9f0',  // 1: Bosphorus Cyan
    accent2,    // 2: Royal Amethyst
    '#34d399',  // 3: Emerald Verdigris
    '#e89154',  // 4: Copper Amber
    '#60a5fa',  // 5: Lapis Azure
    '#e87292',  // 6: Carmine Rose
    '#a3cf62'   // 7: Celadon Leaf
  ];

  const spectrumLight = [
    '#9a6515',  // 0: Deep Burnished Brass
    '#14779c',  // 1: Deep Bosphorus Teal
    '#734499',  // 2: Royal Plum
    '#187a5b',  // 3: Deep Verdigris
    '#b85a1c',  // 4: Burnt Ochre / Copper
    '#255eb0',  // 5: Deep Lapis
    '#ad3458',  // 6: Carmine Lacquer
    '#527a1e'   // 7: Olive Celadon
  ];

  return {
    brass: accent,
    compare: accent2,
    ink: g('--text', light ? '#261d14' : '#f2eadf'),
    muted: g('--text-muted', light ? '#6d5c49' : '#bfb3a3'),
    gridMajor: light ? 'rgba(66, 48, 24, 0.16)' : 'rgba(223, 184, 108, 0.16)',
    gridMinor: light ? 'rgba(66, 48, 24, 0.055)' : 'rgba(242, 234, 223, 0.045)',
    purfling: light ? 'rgba(154, 101, 21, 0.34)' : 'rgba(223, 184, 108, 0.34)',
    spectrum: light ? spectrumLight : spectrumDark,
    light
  };
}

function colorWithAlpha(col, alpha) {
  if (!col) return `rgba(223, 184, 108, ${alpha})`;
  if (col.startsWith('#')) {
    const clean = col.slice(1);
    const hex = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
    const n = parseInt(hex, 16);
    if (!Number.isNaN(n)) {
      return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
    }
  }
  return col;
}

/**
 * Picks a rich primary + complementary secondary jewel pair for each stroke,
 * distributing colors across the full Sayr 8-tone spectrum by stroke index, timbre, and pitch register.
 */
function strokeColorPair(pal, stroke, idx) {
  const spec = pal.spectrum;
  const timbreOffset = stroke.timbre === 'odd' ? 1 : stroke.timbre === 'noise' ? 2 : 0;
  const midPt = stroke.points?.[Math.floor((stroke.points.length || 1) * 0.5)];
  const pitchOffset = midPt ? Math.floor((1 - midPt.y) * 3) : 0;
  const iA = (idx * 3 + timbreOffset * 2 + pitchOffset) % spec.length;
  const iB = (iA + 2 + (idx % 2)) % spec.length;
  const iC = (iA + 5) % spec.length;
  return { primary: spec[iA], secondary: spec[iB], accent: spec[iC] };
}

function distToSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const c1 = vx * wx + vy * wy;
  if (c1 <= 0) return Math.hypot(px - ax, py - ay);
  const c2 = vx * vx + vy * vy;
  if (c2 <= c1) return Math.hypot(px - bx, py - by);
  const t = c1 / c2;
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

export class OpticCanvasView {
  constructor(canvas, getState, callbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.getState = getState;
    this.callbacks = callbacks;
    this.drawingStroke = null;
    this.harmonicCompanions = null;
    this.bezierStart = null;
    this.erasedDuringDrag = false;
    this.dragMode = null;
    this.dragNodeIdx = -1;
    this.dragLastPt = null;
    this.dragMutated = false;
    this.particles = [];
    this.lastDrawMs = performance.now();
    this.bindPointer();
  }

  toNorm(ev, applySnap = false) {
    const rect = this.canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (ev.clientX - rect.left) / Math.max(1, rect.width)));
    let y = Math.max(0, Math.min(1, (ev.clientY - rect.top) / Math.max(1, rect.height)));
    if (applySnap) {
      const st = this.getState();
      if (st.snapToGuide && st.guide !== 'free') {
        y = snapYToGuide(y, st.guide);
      }
    }
    return { x, y };
  }

  computeStrokeAmp(ev, st) {
    const base = st.brushAmp ?? 1.0;
    if (typeof ev.pressure === 'number' && ev.pressure > 0 && ev.pressure !== 0.5) {
      return Math.max(0.3, Math.min(1.5, base * (0.6 + ev.pressure * 0.9)));
    }
    return base;
  }

  getEditableHandles(stroke) {
    if (!stroke || !stroke.points || stroke.points.length === 0) return [];
    const n = stroke.points.length;
    if (n <= 10) return stroke.points.map((_, idx) => idx);
    const step = Math.max(1, Math.floor((n - 1) / 8));
    const indices = [];
    for (let i = 0; i < n; i += step) indices.push(i);
    if (indices[indices.length - 1] !== n - 1) indices.push(n - 1);
    return indices;
  }

  hitTestStroke(st, pt) {
    let bestIdx = -1;
    let bestDist = 0.04;
    st.strokes.forEach((s, idx) => {
      if (!s.points || s.points.length === 0) return;
      if (s.points.length === 1 || s.tool === 'dot' || s.tool === 'spray') {
        for (const p of s.points) {
          const d = Math.hypot(p.x - pt.x, p.y - pt.y);
          if (d < bestDist) { bestDist = d; bestIdx = idx; }
        }
      } else {
        for (let i = 0; i < s.points.length - 1; i++) {
          const d = distToSegment(pt.x, pt.y, s.points[i].x, s.points[i].y, s.points[i + 1].x, s.points[i + 1].y);
          if (d < bestDist) { bestDist = d; bestIdx = idx; }
        }
      }
    });
    return bestIdx;
  }

  bindPointer() {
    this.canvas.addEventListener('pointerdown', (ev) => {
      this.canvas.setPointerCapture(ev.pointerId);
      const st = this.getState();

      if (st.playMode === 'scrub') {
        this.callbacks.onScrub?.(this.toNorm(ev, false).x);
        return;
      }

      if (st.tool === 'edit') {
        const pt = this.toNorm(ev, false);
        const sel = st.selectedIndex;
        if (sel >= 0 && sel < st.strokes.length) {
          const s = st.strokes[sel];
          const handles = this.getEditableHandles(s);
          for (const hIdx of handles) {
            const p = s.points[hIdx];
            if (Math.hypot(p.x - pt.x, p.y - pt.y) < 0.036) {
              this.dragMode = 'node';
              this.dragNodeIdx = hIdx;
              this.dragLastPt = pt;
              this.dragMutated = false;
              this.callbacks.onEditAudition?.(yNormToFreq(p.y), s);
              return;
            }
          }
        }
        const hitIdx = this.hitTestStroke(st, pt);
        st.selectedIndex = hitIdx;
        this.callbacks.onSelectChange?.(hitIdx);
        if (hitIdx >= 0) {
          this.dragMode = 'move';
          this.dragLastPt = pt;
          this.dragMutated = false;
          const s = st.strokes[hitIdx];
          const mid = s.points[Math.floor(s.points.length * 0.5)];
          if (mid) this.callbacks.onEditAudition?.(yNormToFreq(mid.y), s);
        } else {
          this.dragMode = null;
        }
        return;
      }

      if (st.tool === 'erase') {
        const pt = this.toNorm(ev, false);
        this.erasedDuringDrag = false;
        this.eraseNear(pt, true);
        return;
      }

      const pt = this.toNorm(ev, true);
      const amp = this.computeStrokeAmp(ev, st);
      this.callbacks.onBeforeMutate?.();

      if (st.tool === 'dot') {
        st.strokes.push({ tool: 'dot', timbre: st.timbre, amp, pan: 0, vibrato: 0, points: [pt] });
        st.selectedIndex = st.strokes.length - 1;
        this.callbacks.onSelectChange?.(st.selectedIndex);
        this.callbacks.onMutated?.();
        return;
      }
      if (st.tool === 'bezier') {
        this.bezierStart = pt;
        this.drawingStroke = { tool: 'bezier', timbre: st.timbre, amp, pan: 0, vibrato: 0, points: [pt, pt] };
        st.strokes.push(this.drawingStroke);
        st.selectedIndex = st.strokes.length - 1;
        return;
      }
      if (st.tool === 'harmonic') {
        const baseF = yNormToFreq(pt.y);
        const h2 = { x: pt.x, y: freqToYNorm(Math.min(7040, baseF * 2)) };
        const h3 = { x: pt.x, y: freqToYNorm(Math.min(7040, baseF * 3)) };
        this.drawingStroke = { tool: 'line', timbre: st.timbre, amp, pan: 0, vibrato: 0, points: [pt] };
        this.harmonicCompanions = [
          { tool: 'line', timbre: 'odd', amp: amp * 0.62, pan: -0.35, vibrato: 0, points: [h2] },
          { tool: 'line', timbre: 'sine', amp: amp * 0.42, pan: 0.35, vibrato: 0, points: [h3] }
        ];
        st.strokes.push(this.drawingStroke, ...this.harmonicCompanions);
        st.selectedIndex = st.strokes.length - 3;
        return;
      }

      this.harmonicCompanions = null;
      this.drawingStroke = { tool: st.tool, timbre: st.timbre, amp, pan: 0, vibrato: 0, points: [pt] };
      st.strokes.push(this.drawingStroke);
      st.selectedIndex = st.strokes.length - 1;
    });

    this.canvas.addEventListener('pointermove', (ev) => {
      const st = this.getState();

      if (st.playMode === 'scrub' && ev.buttons > 0) {
        this.callbacks.onScrub?.(this.toNorm(ev, false).x);
        return;
      }
      if (st.tool === 'edit' && this.dragMode && ev.buttons > 0) {
        const s = st.strokes[st.selectedIndex];
        if (!s) return;
        const pt = this.toNorm(ev, this.dragMode === 'node');
        if (!this.dragMutated) {
          this.callbacks.onBeforeMutate?.();
          this.dragMutated = true;
        }
        if (this.dragMode === 'node' && this.dragNodeIdx >= 0) {
          const old = s.points[this.dragNodeIdx];
          const dx = pt.x - old.x;
          const dy = pt.y - old.y;
          const radius = Math.max(1, Math.floor(s.points.length * 0.14));
          for (let i = Math.max(0, this.dragNodeIdx - radius); i <= Math.min(s.points.length - 1, this.dragNodeIdx + radius); i++) {
            const dist = Math.abs(i - this.dragNodeIdx);
            const w = Math.cos((dist / (radius + 1)) * Math.PI * 0.5);
            s.points[i].x = Math.max(0, Math.min(1, s.points[i].x + dx * w));
            s.points[i].y = Math.max(0.01, Math.min(0.99, s.points[i].y + dy * w));
          }
          this.callbacks.onEditAudition?.(yNormToFreq(s.points[this.dragNodeIdx].y), s);
        } else if (this.dragMode === 'move' && this.dragLastPt) {
          const dx = pt.x - this.dragLastPt.x;
          const dy = pt.y - this.dragLastPt.y;
          for (const p of s.points) {
            p.x = Math.max(0, Math.min(1, p.x + dx));
            p.y = Math.max(0.01, Math.min(0.99, p.y + dy));
          }
          this.dragLastPt = pt;
          const mid = s.points[Math.floor(s.points.length * 0.5)];
          if (mid) this.callbacks.onEditAudition?.(yNormToFreq(mid.y), s);
        }
        return;
      }
      if (st.tool === 'erase' && ev.buttons > 0) {
        this.eraseNear(this.toNorm(ev, false), !this.erasedDuringDrag);
        return;
      }
      if (!this.drawingStroke) return;

      const pt = this.toNorm(ev, this.drawingStroke.tool !== 'spray');

      if (this.drawingStroke.tool === 'bezier' && this.bezierStart) {
        const p0 = this.bezierStart;
        const p2 = pt;
        const ctrl = { x: (p0.x + p2.x) * 0.5, y: Math.max(0, Math.min(1, Math.min(p0.y, p2.y) - 0.12)) };
        const sampled = [];
        for (let i = 0; i <= 18; i++) {
          const u = i / 18;
          const inv = 1 - u;
          sampled.push({
            x: inv * inv * p0.x + 2 * inv * u * ctrl.x + u * u * p2.x,
            y: inv * inv * p0.y + 2 * inv * u * ctrl.y + u * u * p2.y
          });
        }
        this.drawingStroke.points = sampled;
      } else if (this.drawingStroke.tool === 'spray') {
        for (let k = 0; k < 3; k++) {
          this.drawingStroke.points.push({
            x: Math.max(0, Math.min(1, pt.x + (Math.random() - 0.5) * 0.02)),
            y: Math.max(0, Math.min(1, pt.y + (Math.random() - 0.5) * 0.05))
          });
        }
      } else {
        this.drawingStroke.points.push(pt);
        if (this.harmonicCompanions) {
          const baseF = yNormToFreq(pt.y);
          this.harmonicCompanions[0].points.push({ x: pt.x, y: freqToYNorm(Math.min(7040, baseF * 2)) });
          this.harmonicCompanions[1].points.push({ x: pt.x, y: freqToYNorm(Math.min(7040, baseF * 3)) });
        }
      }
    });

    const end = () => {
      if (this.drawingStroke || this.erasedDuringDrag || this.dragMutated) {
        this.callbacks.onMutated?.();
        const st = this.getState();
        this.callbacks.onSelectChange?.(st.selectedIndex);
      }
      this.drawingStroke = null;
      this.harmonicCompanions = null;
      this.bezierStart = null;
      this.erasedDuringDrag = false;
      this.dragMode = null;
      this.dragNodeIdx = -1;
      this.dragLastPt = null;
      this.dragMutated = false;
      this.callbacks.onEditAuditionEnd?.();
    };
    this.canvas.addEventListener('pointerup', end);
    this.canvas.addEventListener('pointercancel', end);
  }

  eraseNear(pt, pushHistory) {
    const st = this.getState();
    const beforeLen = st.strokes.length;
    const filtered = st.strokes.filter((s) => !s.points.some((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < 0.035));
    if (filtered.length !== beforeLen) {
      if (pushHistory) this.callbacks.onBeforeMutate?.();
      st.strokes = filtered;
      if (st.selectedIndex >= st.strokes.length) {
        st.selectedIndex = -1;
        this.callbacks.onSelectChange?.(-1);
      }
      this.erasedDuringDrag = true;
    }
  }

  spawnGildedMote(x, y, hex, intensity, kind = 'mote') {
    if (this.particles.length > 190) return;
    const ang = Math.random() * Math.PI * 2;
    const spd = kind === 'ripple' ? 0 : (10 + Math.random() * 28 * intensity);
    this.particles.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - (kind === 'ripple' ? 0 : 8),
      life: 1.0,
      decay: kind === 'ripple' ? 0.8 : (0.45 + Math.random() * 0.55),
      r: kind === 'ripple' ? (4.5 + intensity * 4.5) : (1.2 + Math.random() * 2.2 * intensity),
      hex,
      kind
    });
  }

  drawDiamond(ctx, x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r * 0.72, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r * 0.72, y);
    ctx.closePath();
    ctx.fill();
  }

  draw() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.clientWidth || 360;
    const h = this.canvas.clientHeight || 260;
    if (this.canvas.width !== Math.floor(w * dpr) || this.canvas.height !== Math.floor(h * dpr)) {
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
    }

    const nowMs = performance.now();
    const dt = Math.min(0.05, (nowMs - this.lastDrawMs) * 0.001);
    this.lastDrawMs = nowMs;
    const t = nowMs * 0.001;

    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const pal = readAtelierPalette();
    const st = this.getState();

    // 1. Multi-Tonal Sayr Studio Atmospheric Nebula Backdrop (rich depth like Tape & Kinetix)
    const nebA = ctx.createRadialGradient(w * 0.28, h * 0.36, 16, w * 0.28, h * 0.36, Math.max(w, h) * 0.62);
    nebA.addColorStop(0, colorWithAlpha(pal.spectrum[0], pal.light ? 0.11 : 0.12));
    nebA.addColorStop(0.55, colorWithAlpha(pal.spectrum[2], pal.light ? 0.05 : 0.06));
    nebA.addColorStop(1, 'transparent');
    ctx.fillStyle = nebA;
    ctx.fillRect(0, 0, w, h);

    const nebB = ctx.createRadialGradient(w * 0.74, h * 0.62, 16, w * 0.74, h * 0.62, Math.max(w, h) * 0.58);
    nebB.addColorStop(0, colorWithAlpha(pal.spectrum[1], pal.light ? 0.08 : 0.10));
    nebB.addColorStop(0.55, colorWithAlpha(pal.spectrum[3], pal.light ? 0.04 : 0.05));
    nebB.addColorStop(1, 'transparent');
    ctx.fillStyle = nebB;
    ctx.fillRect(0, 0, w, h);

    // Subtle brass-to-amethyst purfling inlay rules along top & bottom edges
    ctx.save();
    const purf = ctx.createLinearGradient(w * 0.06, 0, w * 0.94, 0);
    purf.addColorStop(0, 'transparent');
    purf.addColorStop(0.3, colorWithAlpha(pal.spectrum[0], 0.42));
    purf.addColorStop(0.5, colorWithAlpha(pal.spectrum[2], 0.36));
    purf.addColorStop(0.7, colorWithAlpha(pal.spectrum[1], 0.38));
    purf.addColorStop(1, 'transparent');
    ctx.fillStyle = purf;
    ctx.fillRect(w * 0.06, 1, w * 0.88, 1.2);
    ctx.fillRect(w * 0.06, h - 2, w * 0.88, 1.2);
    ctx.restore();

    // 2. Copperplate Engraving Pitch & Harmonic Grid
    ctx.save();
    ctx.lineWidth = 0.75;
    if (st.guide === 'harmonics') {
      for (let k = 1; k <= 16; k++) {
        const y = freqToYNorm(110 * k) * h;
        const major = k === 1 || k === 2 || k === 4 || k === 8;
        ctx.strokeStyle = major ? pal.gridMajor : pal.gridMinor;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }
    } else if (st.guide === 'microtonal') {
      for (let q = 0; q <= 28; q++) {
        const y = freqToYNorm(55 * Math.pow(2, q / 4)) * h;
        ctx.strokeStyle = q % 4 === 0 ? pal.gridMajor : pal.gridMinor;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }
    } else {
      for (const hz of [110, 220, 440, 880, 1760, 3520]) {
        const y = freqToYNorm(hz) * h;
        ctx.strokeStyle = hz === 440 || hz === 220 ? pal.gridMajor : pal.gridMinor;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }
    }
    for (let m = 1; m < 8; m++) {
      const x = (m / 8) * w;
      ctx.strokeStyle = pal.gridMinor;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    ctx.restore();

    const playX = st.playhead * w;

    // 3. Dimensional Multi-Color Mineral & Luminous Ink Strokes
    st.strokes.forEach((stroke, idx) => {
      const layerGain = st.layerGains?.[stroke.timbre] ?? 1;
      const amp = stroke.amp ?? 1.0;
      const vib = stroke.vibrato ?? 0;
      const isSelected = idx === st.selectedIndex;
      const baseAlpha = Math.max(0.22, Math.min(1, layerGain));
      const { primary, secondary, accent } = strokeColorPair(pal, stroke, idx);

      if (stroke.tool === 'dot' || stroke.tool === 'spray') {
        const baseR = stroke.tool === 'dot' ? 4.8 * amp : 2.3;
        for (let pi = 0; pi < stroke.points.length; pi++) {
          const pt = stroke.points[pi];
          const px = pt.x * w;
          const py = pt.y * h + Math.sin(t * 1.6 + pi * 1.7 + idx) * 1.4;
          const nearPlay = Math.max(0, 1 - Math.abs(pt.x - st.playhead) / 0.05);
          const r = baseR * (1 + nearPlay * 0.6);
          const dotCol = pal.spectrum[(idx * 3 + pi) % pal.spectrum.length];

          ctx.save();
          // Luminous jewel aura
          const aura = ctx.createRadialGradient(px, py, 0.5, px, py, r * 2.8);
          aura.addColorStop(0, colorWithAlpha(dotCol, baseAlpha * 0.52));
          aura.addColorStop(1, 'transparent');
          ctx.fillStyle = aura;
          ctx.beginPath();
          ctx.arc(px, py, r * 2.8, 0, Math.PI * 2);
          ctx.fill();

          // Engraved outer halo ring
          ctx.beginPath();
          ctx.arc(px, py, r * 1.65, 0, Math.PI * 2);
          ctx.strokeStyle = colorWithAlpha(dotCol, baseAlpha * (0.34 + nearPlay * 0.45));
          ctx.lineWidth = 0.9;
          ctx.stroke();

          // Faceted jewel center
          ctx.fillStyle = colorWithAlpha(dotCol, baseAlpha * 0.95);
          this.drawDiamond(ctx, px, py, r * 1.15);
          ctx.fillStyle = colorWithAlpha(pal.ink, baseAlpha * 0.8);
          ctx.beginPath();
          ctx.arc(px, py, r * 0.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          if (nearPlay > 0.68 && Math.random() < (st.playing ? 0.28 : 0.025)) {
            this.spawnGildedMote(px, py, dotCol, amp, pi % 3 === 0 ? 'ripple' : 'mote');
          }
        }
      } else if (stroke.points.length >= 2) {
        const livePts = stroke.points.map((pt, i) => {
          const frac = i / Math.max(1, stroke.points.length - 1);
          const taper = Math.sin(frac * Math.PI);
          const nearPlay = Math.max(0, 1 - Math.abs(pt.x - st.playhead) / 0.065);
          const wave =
            Math.sin(t * 1.45 + frac * 5.2 + idx * 1.9) * 0.62 +
            Math.cos(t * 2.5 - frac * 9.1 + idx * 0.7) * 0.38;
          const driftAmp = (1.9 + vib * 7.2 + (st.playing ? nearPlay * 5.8 : 0)) * (0.2 + 0.8 * taper);
          const sx = pt.x * w;
          const sy = pt.y * h + wave * driftAmp;

          if (st.playing && nearPlay > 0.7 && Math.random() < 0.26) {
            const pCol = i % 3 === 0 ? accent : i % 2 === 0 ? primary : secondary;
            this.spawnGildedMote(sx, sy, pCol, amp, i % 4 === 0 ? 'ripple' : 'mote');
          }
          return { x: sx, y: sy, frac, taper, nearPlay };
        });

        const first = livePts[0];
        const last = livePts[livePts.length - 1];
        const grad = ctx.createLinearGradient(first.x, first.y, last.x, last.y);
        grad.addColorStop(0, colorWithAlpha(primary, baseAlpha * 0.94));
        grad.addColorStop(0.52, colorWithAlpha(secondary, baseAlpha * 0.96));
        grad.addColorStop(1, colorWithAlpha(accent, baseAlpha * 0.92));

        const glowGrad = ctx.createLinearGradient(first.x, first.y, last.x, last.y);
        glowGrad.addColorStop(0, colorWithAlpha(primary, baseAlpha * (isSelected ? 0.34 : 0.20)));
        glowGrad.addColorStop(0.52, colorWithAlpha(secondary, baseAlpha * (isSelected ? 0.34 : 0.20)));
        glowGrad.addColorStop(1, colorWithAlpha(accent, baseAlpha * (isSelected ? 0.30 : 0.16)));

        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Pass 1: Luminous multidimensional chromatic bloom
        ctx.beginPath();
        livePts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.strokeStyle = glowGrad;
        ctx.lineWidth = Math.max(7.5, 13 * amp);
        ctx.shadowColor = primary;
        ctx.shadowBlur = pal.light ? 4 : 14;
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Pass 2: Variable-width calligraphic gradient ink ribbon
        for (let i = 0; i < livePts.length - 1; i++) {
          const p0 = livePts[i];
          const p1 = livePts[i + 1];
          const pressure = 0.34 + 0.66 * Math.pow(p0.taper, 0.72);
          const lw = Math.max(1.3, (1.6 + pressure * 3.4) * amp * (1 + p0.nearPlay * 0.5));
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.strokeStyle = grad;
          ctx.lineWidth = lw;
          ctx.stroke();
        }

        // Pass 3: Complementary jewel overtone filament weaving along the stroke
        ctx.beginPath();
        for (let i = 0; i < livePts.length; i++) {
          const p = livePts[i];
          const harmonicShift = Math.sin(p.frac * 10 - t * 1.9 + idx * 1.4) * (3.8 + amp * 4.2) * p.taper;
          const gy = p.y - 4.8 * p.taper + harmonicShift;
          if (i === 0) ctx.moveTo(p.x, gy);
          else ctx.lineTo(p.x, gy);
        }
        ctx.strokeStyle = colorWithAlpha(secondary, baseAlpha * 0.56);
        ctx.lineWidth = 1.05;
        ctx.stroke();

        // Pass 4: Incandescent specular hairline core (gives metallic/jewel depth)
        ctx.beginPath();
        livePts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.strokeStyle = colorWithAlpha(pal.ink, isSelected ? 0.68 : 0.32);
        ctx.lineWidth = isSelected ? 1.15 : 0.75;
        ctx.stroke();

        // Faceted jewel finials at stroke endpoints
        ctx.fillStyle = colorWithAlpha(primary, baseAlpha * 0.95);
        this.drawDiamond(ctx, first.x, first.y, 3.2);
        ctx.fillStyle = colorWithAlpha(accent, baseAlpha * 0.95);
        this.drawDiamond(ctx, last.x, last.y, 3.2);

        ctx.restore();
      }

      // Precision Edit-Mode Handles (anchored to exact editable coordinates)
      if (isSelected && st.tool === 'edit') {
        ctx.save();
        ctx.globalAlpha = 1;
        const handles = this.getEditableHandles(stroke);
        for (const hIdx of handles) {
          const p = stroke.points[hIdx];
          const hx = p.x * w;
          const hy = p.y * h;
          ctx.beginPath();
          ctx.arc(hx, hy, 7.5, 0, Math.PI * 2);
          ctx.fillStyle = colorWithAlpha(primary, 0.28);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(hx, hy, 4.2, 0, Math.PI * 2);
          ctx.fillStyle = primary;
          ctx.fill();
          ctx.lineWidth = 1.4;
          ctx.strokeStyle = pal.ink;
          ctx.stroke();
        }
        ctx.restore();
      }
    });

    // 4. Luminous Multi-Colored Dust Motes & Acoustic Ripples
    ctx.save();
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.972;
      p.vy *= 0.972;
      p.life -= p.decay * dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      if (p.kind === 'ripple') {
        ctx.strokeStyle = colorWithAlpha(p.hex, p.life * 0.55);
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * (2.6 - p.life * 1.6), 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = colorWithAlpha(p.hex, p.life * 0.88);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * p.life, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // 5. Dual-Tone Astrolabe Playhead Needle & Soft Spectral Veil
    ctx.save();
    const veil = ctx.createLinearGradient(playX - 46, 0, playX + 10, 0);
    veil.addColorStop(0, 'transparent');
    veil.addColorStop(0.55, colorWithAlpha(pal.spectrum[2], pal.light ? 0.08 : 0.10));
    veil.addColorStop(0.86, colorWithAlpha(pal.spectrum[0], pal.light ? 0.16 : 0.20));
    veil.addColorStop(1, 'transparent');
    ctx.fillStyle = veil;
    ctx.fillRect(playX - 46, 0, 56, h);

    const needleGrad = ctx.createLinearGradient(playX, 0, playX, h);
    needleGrad.addColorStop(0, pal.spectrum[0]);
    needleGrad.addColorStop(0.5, pal.spectrum[1]);
    needleGrad.addColorStop(1, pal.spectrum[2]);
    ctx.strokeStyle = needleGrad;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(playX, 10);
    ctx.lineTo(playX, h - 10);
    ctx.stroke();

    ctx.fillStyle = pal.spectrum[0];
    this.drawDiamond(ctx, playX, 8, 4.4);
    ctx.fillStyle = pal.spectrum[2];
    this.drawDiamond(ctx, playX, h - 8, 4.4);
    ctx.restore();

    // 6. Editorial Telemetry Labels (Tabular Monospace)
    ctx.save();
    ctx.fillStyle = pal.muted;
    ctx.font = '500 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('7040 Hz', 10, 16);
    ctx.fillText('440 Hz', 10, freqToYNorm(440) * h - 4);
    ctx.fillText('55 Hz', 10, h - 10);
    ctx.textAlign = 'right';
    ctx.fillText(`${(st.playhead * st.durationSec).toFixed(1)}s / ${st.durationSec}s`, w - 10, h - 10);
    ctx.restore();
  }
}
