/**
 * optic-canvas.js (v1.5.0) — Estética Editorial "Ateliê Acústico" (Oud Visualizer Craft)
 * - Paleta curada de luthieria & manuscrito iluminado: latão brunido, pátina verdigris,
 *   lápis-lazúli do Bósforo, laca carmim, ametista fosca e marfim quente (zero arco-íris pueril)
 * - Traços em caligrafia sumi-ê / folha de ouro com sobretons harmônicos em fio de cobre gravado
 * - Partículas refinadas em poeira dourada, fagulhas de latão e anéis acústicos concêntricos
 * - Agulha de leitura de astrolábio com retículo de diamante e graduação 24-TET/harmônica
 */

import { freqToYNorm, yNormToFreq, snapYToGuide } from '../dsp/optic-score-model.js';

function readAtelierPalette() {
  const cs = getComputedStyle(document.documentElement);
  const g = (v, fb) => (cs.getPropertyValue(v) || '').trim() || fb;
  const light = document.documentElement.getAttribute('data-mode') === 'light' ||
    document.documentElement.getAttribute('data-color-scheme') === 'light';

  // Curated Oud Visualizer / Sayr Instrumentarium mineral & luthier pigments
  const darkSwatches = {
    sine:  ['#dfb86c', '#c99a49', '#e8cfa0', '#d49b54'], // Burnished Brass & Gold Leaf
    odd:   ['#7bb8de', '#5ea394', '#8ea8c3', '#6da89a'], // Bosphorus Slate & Verdigris Patina
    noise: ['#c8a3de', '#b86b62', '#a876d4', '#c98a76']  // Muted Amethyst & Carmine Lacquer
  };
  const lightSwatches = {
    sine:  ['#9a6515', '#7c4f12', '#b07a24', '#8c5a18'],
    odd:   ['#235b7c', '#256b5e', '#36557a', '#2e7064'],
    noise: ['#6e468a', '#8f3a34', '#7b4c7d', '#9c4c3e']
  };

  return {
    brass: g('--accent', light ? '#9a6515' : '#dfb86c'),
    compare: g('--accent-2', light ? '#235b7c' : '#7bb8de'),
    ink: g('--text', light ? '#261d14' : '#f2eadf'),
    muted: g('--text-muted', light ? '#6d5c49' : '#bfb3a3'),
    gridMajor: light ? 'rgba(66, 48, 24, 0.16)' : 'rgba(223, 184, 108, 0.16)',
    gridMinor: light ? 'rgba(66, 48, 24, 0.055)' : 'rgba(242, 234, 223, 0.045)',
    purfling: light ? 'rgba(154, 101, 21, 0.34)' : 'rgba(223, 184, 108, 0.32)',
    spotlight: light ? 'rgba(181, 128, 45, 0.09)' : 'rgba(212, 166, 84, 0.085)',
    vignette: light ? 'rgba(112, 76, 36, 0.08)' : 'rgba(0, 0, 0, 0.32)',
    swatches: light ? lightSwatches : darkSwatches,
    light
  };
}

function hexToRgba(hex, alpha) {
  const clean = hex.replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function atelierStrokeHex(pal, timbre, idx) {
  const bank = pal.swatches[timbre] || pal.swatches.sine;
  return bank[idx % bank.length];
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
    if (this.particles.length > 160) return;
    const ang = Math.random() * Math.PI * 2;
    const spd = kind === 'ripple' ? 0 : (8 + Math.random() * 24 * intensity);
    this.particles.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - (kind === 'ripple' ? 0 : 7),
      life: 1.0,
      decay: kind === 'ripple' ? 0.85 : (0.48 + Math.random() * 0.55),
      r: kind === 'ripple' ? (4 + intensity * 4) : (1.0 + Math.random() * 1.9 * intensity),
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

    // 1. Oud Visualizer "Ateliê Acústico" Spotlight & Quiet Vignette
    const spot = ctx.createRadialGradient(w * 0.5, h * 0.48, 24, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    spot.addColorStop(0, pal.spotlight);
    spot.addColorStop(0.62, 'transparent');
    spot.addColorStop(1, pal.vignette);
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, w, h);

    // Subtle brass purfling inlay rules along top & bottom edges
    ctx.save();
    const purf = ctx.createLinearGradient(w * 0.08, 0, w * 0.92, 0);
    purf.addColorStop(0, 'transparent');
    purf.addColorStop(0.5, pal.purfling);
    purf.addColorStop(1, 'transparent');
    ctx.fillStyle = purf;
    ctx.fillRect(w * 0.08, 1, w * 0.84, 1);
    ctx.fillRect(w * 0.08, h - 2, w * 0.84, 1);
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
    // Delicate vertical astrolabe time graduations
    for (let m = 1; m < 8; m++) {
      const x = (m / 8) * w;
      ctx.strokeStyle = pal.gridMinor;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    ctx.restore();

    const playX = st.playhead * w;

    // 3. Calligraphic Gold-Leaf & Mineral Ink Strokes (Refined Editorial Craft)
    st.strokes.forEach((stroke, idx) => {
      const layerGain = st.layerGains?.[stroke.timbre] ?? 1;
      const amp = stroke.amp ?? 1.0;
      const vib = stroke.vibrato ?? 0;
      const isSelected = idx === st.selectedIndex;
      const baseAlpha = Math.max(0.2, Math.min(1, layerGain));
      const primaryHex = atelierStrokeHex(pal, stroke.timbre, idx);
      const secondaryHex = atelierStrokeHex(pal, stroke.timbre, idx + 1);

      if (stroke.tool === 'dot' || stroke.tool === 'spray') {
        const baseR = stroke.tool === 'dot' ? 4.4 * amp : 2.1;
        for (let pi = 0; pi < stroke.points.length; pi++) {
          const pt = stroke.points[pi];
          const px = pt.x * w;
          const py = pt.y * h + Math.sin(t * 1.6 + pi * 1.7 + idx) * 1.2;
          const nearPlay = Math.max(0, 1 - Math.abs(pt.x - st.playhead) / 0.045);
          const r = baseR * (1 + nearPlay * 0.55);

          ctx.save();
          // Outer engraved halo ring
          ctx.beginPath();
          ctx.arc(px, py, r * 1.75, 0, Math.PI * 2);
          ctx.strokeStyle = hexToRgba(primaryHex, baseAlpha * (0.28 + nearPlay * 0.42));
          ctx.lineWidth = 0.85;
          ctx.stroke();

          // Faceted jewel center
          ctx.fillStyle = hexToRgba(primaryHex, baseAlpha * 0.92);
          this.drawDiamond(ctx, px, py, r * 1.1);
          ctx.fillStyle = hexToRgba(pal.ink, baseAlpha * 0.72);
          ctx.beginPath();
          ctx.arc(px, py, r * 0.28, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          if (nearPlay > 0.7 && Math.random() < (st.playing ? 0.24 : 0.02)) {
            this.spawnGildedMote(px, py, primaryHex, amp, pi % 3 === 0 ? 'ripple' : 'mote');
          }
        }
      } else if (stroke.points.length >= 2) {
        // Subtle, poised harmonic breathing (refined & musical, never chaotic)
        const livePts = stroke.points.map((pt, i) => {
          const frac = i / Math.max(1, stroke.points.length - 1);
          const taper = Math.sin(frac * Math.PI);
          const nearPlay = Math.max(0, 1 - Math.abs(pt.x - st.playhead) / 0.06);
          const wave =
            Math.sin(t * 1.35 + frac * 5.2 + idx * 1.9) * 0.65 +
            Math.cos(t * 2.4 - frac * 9.1 + idx * 0.7) * 0.35;
          const driftAmp = (1.6 + vib * 6.5 + (st.playing ? nearPlay * 5.2 : 0)) * (0.2 + 0.8 * taper);
          const sx = pt.x * w;
          const sy = pt.y * h + wave * driftAmp;

          if (st.playing && nearPlay > 0.72 && Math.random() < 0.22) {
            this.spawnGildedMote(sx, sy, i % 2 === 0 ? primaryHex : secondaryHex, amp, i % 5 === 0 ? 'ripple' : 'mote');
          }
          return { x: sx, y: sy, frac, taper, nearPlay };
        });

        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Pass 1: Soft atmospheric chiaroscuro wash under the calligraphic stroke
        ctx.beginPath();
        livePts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.strokeStyle = hexToRgba(primaryHex, baseAlpha * (isSelected ? 0.24 : 0.13));
        ctx.lineWidth = Math.max(6, 11 * amp);
        ctx.stroke();

        // Pass 2: Sumi-e / dip-pen variable-width mineral ink ribbon
        for (let i = 0; i < livePts.length - 1; i++) {
          const p0 = livePts[i];
          const p1 = livePts[i + 1];
          const pressure = 0.32 + 0.68 * Math.pow(p0.taper, 0.75);
          const lw = Math.max(1.15, (1.4 + pressure * 3.1) * amp * (1 + p0.nearPlay * 0.45));
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.strokeStyle = hexToRgba(primaryHex, baseAlpha * (0.86 + p0.nearPlay * 0.14));
          ctx.lineWidth = lw;
          ctx.stroke();
        }

        // Pass 3: Fine copperplate overtone ghost filament (luthier harmonic engraving)
        ctx.beginPath();
        for (let i = 0; i < livePts.length; i++) {
          const p = livePts[i];
          const harmonicShift = Math.sin(p.frac * 10 - t * 1.8 + idx * 1.4) * (3.2 + amp * 3.8) * p.taper;
          const gy = p.y - 4.5 * p.taper + harmonicShift;
          if (i === 0) ctx.moveTo(p.x, gy);
          else ctx.lineTo(p.x, gy);
        }
        ctx.strokeStyle = hexToRgba(secondaryHex, baseAlpha * 0.44);
        ctx.lineWidth = 0.85;
        ctx.stroke();

        // Pass 4: Specular ivory hairline core when illuminated by playhead or selected
        if (isSelected || livePts.some((p) => p.nearPlay > 0.35)) {
          ctx.beginPath();
          livePts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
          ctx.strokeStyle = hexToRgba(pal.ink, isSelected ? 0.55 : 0.32);
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }

        // Delicate terminal brass finials at stroke endpoints
        const first = livePts[0];
        const last = livePts[livePts.length - 1];
        ctx.fillStyle = hexToRgba(primaryHex, baseAlpha * 0.88);
        this.drawDiamond(ctx, first.x, first.y, 2.8);
        this.drawDiamond(ctx, last.x, last.y, 2.8);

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
          ctx.arc(hx, hy, 7.2, 0, Math.PI * 2);
          ctx.fillStyle = hexToRgba(primaryHex, 0.22);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(hx, hy, 4.0, 0, Math.PI * 2);
          ctx.fillStyle = pal.brass;
          ctx.fill();
          ctx.lineWidth = 1.4;
          ctx.strokeStyle = pal.ink;
          ctx.stroke();
        }
        ctx.restore();
      }
    });

    // 4. Refined Gilded Dust Motes & Acoustic Ripples
    ctx.save();
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.97;
      p.vy *= 0.97;
      p.life -= p.decay * dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      if (p.kind === 'ripple') {
        ctx.strokeStyle = hexToRgba(p.hex, p.life * 0.45);
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * (2.6 - p.life * 1.6), 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = hexToRgba(p.hex, p.life * 0.78);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * p.life, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // 5. Astrolabe Brass Playhead Needle & Soft Warm Veil
    ctx.save();
    const veil = ctx.createLinearGradient(playX - 42, 0, playX + 8, 0);
    veil.addColorStop(0, 'transparent');
    veil.addColorStop(0.84, hexToRgba(pal.brass, pal.light ? 0.14 : 0.16));
    veil.addColorStop(1, 'transparent');
    ctx.fillStyle = veil;
    ctx.fillRect(playX - 42, 0, 50, h);

    ctx.strokeStyle = hexToRgba(pal.brass, 0.85);
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(playX, 10);
    ctx.lineTo(playX, h - 10);
    ctx.stroke();

    ctx.fillStyle = pal.brass;
    this.drawDiamond(ctx, playX, 8, 4.2);
    this.drawDiamond(ctx, playX, h - 8, 4.2);
    ctx.restore();

    // 6. Editorial Oud-Visualizer Telemetry Labels (Tabular Monospace)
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
