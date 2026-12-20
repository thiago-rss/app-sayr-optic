import { TIMBRE_PALETTE, freqToYNorm, yNormToFreq, snapYToGuide } from '../dsp/optic-score-model.js';

function readPalette() {
  const cs = getComputedStyle(document.documentElement);
  const g = (v, fb) => (cs.getPropertyValue(v) || '').trim() || fb;
  const light = document.documentElement.getAttribute('data-mode') === 'light' ||
    document.documentElement.getAttribute('data-color-scheme') === 'light';
  return {
    gold: g('--accent', '#dfb86c'),
    compare: g('--accent-2', '#7bb8de'),
    ink: g('--text', '#f2eadf'),
    muted: g('--text-muted', '#bfb3a3'),
    gridMajor: light ? 'rgba(28, 23, 18, 0.14)' : 'rgba(242, 234, 223, 0.12)',
    gridMinor: light ? 'rgba(28, 23, 18, 0.05)' : 'rgba(242, 234, 223, 0.04)',
    light
  };
}

/**
 * Generates an evolving prismatic HSL palette per stroke so artwork exhibits
 * rich chromatic multiplicity instead of flat monochrome light bars.
 */
function prismaticColor(timbre, idx, frac, t, light, alpha = 1) {
  const baseHue = timbre === 'odd' ? 195 : timbre === 'noise' ? 285 : 34;
  const spread = timbre === 'noise' ? 140 : 95;
  const drift = Math.sin(t * 0.45 + idx * 1.7 + frac * 4.2) * 38;
  const hue = (baseHue + idx * 47 + frac * spread + drift + t * 14) % 360;
  const sat = light ? 76 : 88;
  const lum = light ? 44 : 64;
  return `hsla(${(hue + 360) % 360}, ${sat}%, ${lum}%, ${alpha})`;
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

  spawnParticle(x, y, hue, intensity, shape = 'petal') {
    if (this.particles.length > 220) return;
    const ang = Math.random() * Math.PI * 2;
    const spd = 12 + Math.random() * 42 * intensity;
    this.particles.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 12,
      swirl: (Math.random() - 0.5) * 4.2,
      life: 1.0,
      decay: 0.55 + Math.random() * 0.85,
      r: 1.6 + Math.random() * 3.4 * intensity,
      hue: (hue + (Math.random() - 0.5) * 75 + 360) % 360,
      rot: Math.random() * Math.PI * 2,
      shape
    });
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

    const pal = readPalette();
    const st = this.getState();

    // 1. Soft atmospheric gallery wash
    const bgWash = ctx.createRadialGradient(w * 0.5, h * 0.5, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    bgWash.addColorStop(0, pal.light ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.025)');
    bgWash.addColorStop(1, 'transparent');
    ctx.fillStyle = bgWash;
    ctx.fillRect(0, 0, w, h);

    // 2. Whisper-thin architectural pitch guides
    ctx.lineWidth = 0.8;
    if (st.guide === 'harmonics') {
      for (let k = 1; k <= 16; k++) {
        const y = freqToYNorm(110 * k) * h;
        ctx.strokeStyle = k === 1 || k === 2 || k === 4 ? pal.gridMajor : pal.gridMinor;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }
    } else if (st.guide === 'microtonal') {
      for (let q = 0; q <= 28; q++) {
        const y = freqToYNorm(55 * Math.pow(2, q / 4)) * h;
        ctx.strokeStyle = q % 4 === 0 ? pal.gridMajor : pal.gridMinor;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }
    } else {
      for (let oct = 0; oct <= 7; oct++) {
        const y = (oct / 7) * h;
        ctx.strokeStyle = pal.gridMinor;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }
    }

    const playX = st.playhead * w;

    // 3. Stylized, Multicolored, Unpredictably Morphing Living Strokes (Zero "light-bar" look)
    st.strokes.forEach((stroke, idx) => {
      const layerGain = st.layerGains?.[stroke.timbre] ?? 1;
      const amp = stroke.amp ?? 1.0;
      const vib = stroke.vibrato ?? 0;
      const isSelected = idx === st.selectedIndex;
      const baseAlpha = Math.max(0.18, Math.min(1, layerGain));
      const baseHue = stroke.timbre === 'odd' ? 195 : stroke.timbre === 'noise' ? 285 : 34;

      if (stroke.tool === 'dot' || stroke.tool === 'spray') {
        const baseR = stroke.tool === 'dot' ? 5.6 * amp : 2.6;
        for (let pi = 0; pi < stroke.points.length; pi++) {
          const pt = stroke.points[pi];
          const px = pt.x * w + Math.cos(t * 1.6 + pi * 2.1 + idx) * 2.2;
          const py = pt.y * h + Math.sin(t * 2.1 + pi * 1.5 + idx) * 2.8;
          const nearPlay = Math.max(0, 1 - Math.abs(pt.x - st.playhead) / 0.055);
          const col = prismaticColor(stroke.timbre, idx + pi, pi / Math.max(1, stroke.points.length), t, pal.light, baseAlpha);
          const r = baseR * (0.85 + 0.35 * Math.sin(t * 2.8 + pi * 1.9) + nearPlay * 0.7);

          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(t * 0.8 + pi);
          // Organic petal/star ink blot
          ctx.fillStyle = col;
          ctx.beginPath();
          for (let k = 0; k <= 10; k++) {
            const a = (k / 10) * Math.PI * 2;
            const rr = k % 2 === 0 ? r * 1.45 : r * 0.65;
            if (k === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
            else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
          }
          ctx.closePath();
          ctx.fill();
          ctx.restore();

          if (nearPlay > 0.65 && Math.random() < (st.playing ? 0.38 : 0.04)) {
            this.spawnParticle(px, py, baseHue + pi * 23 + t * 20, amp, pi % 2 === 0 ? 'petal' : 'spark');
          }
        }
      } else if (stroke.points.length >= 2) {
        // Compute organically morphing points with unpredictable harmonic drift (underlying points untouched)
        const livePts = stroke.points.map((pt, i) => {
          const frac = i / Math.max(1, stroke.points.length - 1);
          const taper = Math.sin(frac * Math.PI);
          const nearPlay = Math.max(0, 1 - Math.abs(pt.x - st.playhead) / 0.07);
          // Multi-frequency unpredictable wave synthesis
          const chaos =
            Math.sin(t * 1.7 + frac * 6.3 + idx * 2.3) * 0.55 +
            Math.sin(t * 3.1 - frac * 11.7 + idx * 0.9) * 0.30 +
            Math.cos(t * 0.85 + frac * 3.4 - idx * 3.1) * 0.45;
          const morphAmp = (3.4 + vib * 9.5 + (st.playing ? nearPlay * 8.5 : 0)) * (0.28 + 0.72 * taper);
          const sx = pt.x * w + Math.cos(t * 2.2 + frac * 9 + idx) * morphAmp * 0.35;
          const sy = pt.y * h + chaos * morphAmp;

          // Emit rich multicolored particles along active curves & playhead intersections
          const emitProb = st.playing && nearPlay > 0.65 ? 0.34 : (Math.abs(chaos) > 0.92 ? 0.035 : 0);
          if (emitProb > 0 && Math.random() < emitProb) {
            this.spawnParticle(sx, sy, baseHue + idx * 47 + frac * 120 + t * 18, amp, i % 3 === 0 ? 'ring' : i % 2 === 0 ? 'petal' : 'spark');
          }
          return { x: sx, y: sy, frac, taper, nearPlay, chaos };
        });

        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Pass 1: Variable-width calligraphic multicolored ink ribbon (segment-by-segment chromatic flow)
        for (let i = 0; i < livePts.length - 1; i++) {
          const p0 = livePts[i];
          const p1 = livePts[i + 1];
          const midFrac = (p0.frac + p1.frac) * 0.5;
          const widthWave = 0.55 + 0.85 * Math.abs(Math.sin(midFrac * 8 + t * 1.6 + idx)) * p0.taper;
          const brushW = Math.max(1.4, (2.4 + widthWave * 4.2) * amp * (1 + p0.nearPlay * 0.6));

          // Soft watercolor bleed
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.strokeStyle = prismaticColor(stroke.timbre, idx, midFrac, t, pal.light, baseAlpha * (isSelected ? 0.36 : 0.22));
          ctx.lineWidth = brushW * 2.6;
          ctx.stroke();

          // Vivid calligraphic core stroke
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.strokeStyle = prismaticColor(stroke.timbre, idx, midFrac, t, pal.light, baseAlpha * 0.94);
          ctx.lineWidth = brushW;
          ctx.stroke();
        }

        // Pass 2: Intertwined secondary organic braid filament (counter-phased chromatic ribbon)
        ctx.beginPath();
        for (let i = 0; i < livePts.length; i++) {
          const p = livePts[i];
          const braidOffset = Math.sin(p.frac * 14 - t * 2.8 + idx * 1.7) * (5 + amp * 6.5) * p.taper;
          const bx = p.x + Math.cos(t * 1.9 + p.frac * 8) * 2.5 * p.taper;
          const by = p.y + braidOffset;
          if (i === 0) ctx.moveTo(bx, by);
          else ctx.lineTo(bx, by);
        }
        ctx.strokeStyle = prismaticColor(stroke.timbre, idx + 3, 0.65, t + 1.4, pal.light, baseAlpha * 0.58);
        ctx.lineWidth = Math.max(1.0, 1.7 * amp);
        ctx.stroke();

        // Pass 3: Unpredictable blooming botanical/geometric curls sprouting along peaks
        const curlStep = Math.max(2, Math.floor(livePts.length / 7));
        for (let i = curlStep; i < livePts.length - 1; i += curlStep) {
          const p = livePts[i];
          const bloom = Math.max(0, Math.sin(t * 1.35 + i * 2.7 + idx * 3.1));
          if (bloom < 0.25) continue;
          const reach = (8 + bloom * 18 * amp) * (1 + p.nearPlay * 0.8);
          const dir = (i + idx) % 2 === 0 ? -1 : 1;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.quadraticCurveTo(
            p.x + Math.cos(t + i) * reach * 0.6,
            p.y + dir * reach * 0.7,
            p.x + Math.sin(t * 1.4 + i) * reach,
            p.y + dir * reach
          );
          ctx.strokeStyle = prismaticColor(stroke.timbre, idx + i, p.frac, t + 2.1, pal.light, baseAlpha * bloom * 0.52);
          ctx.lineWidth = 1.1;
          ctx.stroke();
        }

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
          ctx.fillStyle = prismaticColor(stroke.timbre, idx, hIdx / Math.max(1, stroke.points.length), t, pal.light, 0.26);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(hx, hy, 4.3, 0, Math.PI * 2);
          ctx.fillStyle = pal.gold;
          ctx.fill();
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = pal.ink;
          ctx.stroke();
        }
        ctx.restore();
      }
    });

    // 4. Multicolored Swirling Particle Field (Petals, Rings & Sparks)
    ctx.save();
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      const ang = Math.atan2(p.vy, p.vx) + p.swirl * dt;
      const spd = Math.hypot(p.vx, p.vy) * 0.988;
      p.vx = Math.cos(ang) * spd;
      p.vy = Math.sin(ang) * spd - 6 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.swirl * dt;
      p.life -= p.decay * dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      const sat = pal.light ? 78 : 92;
      const lum = pal.light ? 45 : 68;
      const col = `hsla(${p.hue}, ${sat}%, ${lum}%, ${Math.max(0, p.life * 0.88)})`;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      if (p.shape === 'ring') {
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(0, 0, p.r * (1.8 - p.life * 0.8), 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.shape === 'petal') {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.r * 1.45 * p.life, p.r * 0.55 * p.life, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(0, 0, p.r * p.life, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();

    // 5. Soft Prismatic Playhead Veil (non-bar ethereal ribbon)
    ctx.save();
    const veil = ctx.createLinearGradient(playX - 36, 0, playX + 12, 0);
    veil.addColorStop(0, 'transparent');
    veil.addColorStop(0.76, prismaticColor('sine', 0, 0.5, t, pal.light, 0.16));
    veil.addColorStop(1, 'transparent');
    ctx.fillStyle = veil;
    ctx.fillRect(playX - 36, 0, 48, h);

    // Delicate shimmering dotted playhead thread
    ctx.strokeStyle = prismaticColor('odd', 2, 0.5, t * 1.6, pal.light, 0.72);
    ctx.lineWidth = 1.15;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.moveTo(playX, 0);
    ctx.lineTo(playX, h);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Minimalist gallery typography markers
    ctx.fillStyle = pal.muted;
    ctx.font = '10px system-ui, -apple-system, sans-serif';
    ctx.fillText('7040 Hz', 10, 16);
    ctx.fillText('55 Hz', 10, h - 10);
    ctx.fillText(`${(st.playhead * st.durationSec).toFixed(1)}s / ${st.durationSec}s`, w - 84, h - 10);
  }
}
