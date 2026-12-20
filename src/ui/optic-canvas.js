import { TIMBRE_PALETTE, freqToYNorm, yNormToFreq, snapYToGuide } from '../dsp/optic-score-model.js';

function readPalette() {
  const cs = getComputedStyle(document.documentElement);
  const g = (v, fb) => (cs.getPropertyValue(v) || '').trim() || fb;
  const light = document.documentElement.getAttribute('data-mode') === 'light' ||
    document.documentElement.getAttribute('data-color-scheme') === 'light';
  return {
    gold: g('--accent', '#dfb86c'),
    compare: g('--accent-2', '#7bb8de'),
    micro: light ? '#7c3aed' : '#e08ef5',
    ink: g('--text', '#f2eadf'),
    muted: g('--text-muted', '#bfb3a3'),
    gridMajor: light ? 'rgba(28, 23, 18, 0.16)' : 'rgba(242, 234, 223, 0.14)',
    gridMinor: light ? 'rgba(28, 23, 18, 0.06)' : 'rgba(242, 234, 223, 0.05)',
    playhead: light ? 'rgba(28, 23, 18, 0.85)' : 'rgba(255, 250, 240, 0.92)',
    light
  };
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
    this.embers = [];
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

  spawnEmber(x, y, color, intensity) {
    if (this.embers.length > 96) return;
    this.embers.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 18,
      vy: -12 - Math.random() * 28,
      life: 1.0,
      decay: 1.4 + Math.random() * 1.1,
      r: 1.2 + Math.random() * 2.2 * intensity,
      color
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
    const paletteMap = { sine: pal.gold, odd: pal.compare, noise: pal.micro };

    // 1. Minimalist gallery light-table atmospheric wash
    const bgWash = ctx.createRadialGradient(w * 0.5, h * 0.5, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    bgWash.addColorStop(0, pal.light ? 'rgba(255,255,255,0.42)' : 'rgba(255,255,255,0.03)');
    bgWash.addColorStop(1, 'transparent');
    ctx.fillStyle = bgWash;
    ctx.fillRect(0, 0, w, h);

    // 2. Whisper-thin architectural pitch guides
    ctx.lineWidth = 0.85;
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

    // 3. Living painterly strokes (organic breathing + watercolor bloom + incandescent filament)
    st.strokes.forEach((stroke, idx) => {
      const color = paletteMap[stroke.timbre] || TIMBRE_PALETTE[stroke.timbre]?.color || pal.gold;
      const layerGain = st.layerGains?.[stroke.timbre] ?? 1;
      const amp = stroke.amp ?? 1.0;
      const vib = stroke.vibrato ?? 0;
      const isSelected = idx === st.selectedIndex;
      const baseAlpha = Math.max(0.18, Math.min(1, layerGain));

      if (stroke.tool === 'dot' || stroke.tool === 'spray') {
        const baseR = stroke.tool === 'dot' ? 5.2 * amp : 2.3;
        for (let pi = 0; pi < stroke.points.length; pi++) {
          const pt = stroke.points[pi];
          const px = pt.x * w;
          const py = pt.y * h + Math.sin(t * 2.2 + pi * 1.3 + idx) * (stroke.tool === 'spray' ? 2.4 : 1.4);
          const nearPlay = Math.max(0, 1 - Math.abs(pt.x - st.playhead) / 0.045);
          const pulse = 1 + 0.18 * Math.sin(t * 3.1 + pi + idx) + nearPlay * (st.playing ? 0.65 : 0.2);
          const r = baseR * pulse;

          ctx.save();
          // Outer halo bloom
          const grad = ctx.createRadialGradient(px, py, 0, px, py, r * 3.2);
          grad.addColorStop(0, color);
          grad.addColorStop(0.45, `${color}55`);
          grad.addColorStop(1, 'transparent');
          ctx.globalAlpha = baseAlpha * (0.55 + nearPlay * 0.45);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(px, py, r * 3.2, 0, Math.PI * 2);
          ctx.fill();

          // Luminous star core
          ctx.globalAlpha = baseAlpha;
          ctx.fillStyle = pal.ink;
          ctx.beginPath();
          ctx.arc(px, py, Math.max(1.1, r * 0.48), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          if (st.playing && nearPlay > 0.72 && Math.random() < 0.25) {
            this.spawnEmber(px, py, color, amp);
          }
        }
      } else if (stroke.points.length >= 2) {
        // Build living animated screen points without mutating underlying stroke data
        const livePts = stroke.points.map((pt, i) => {
          const frac = i / Math.max(1, stroke.points.length - 1);
          const taper = Math.sin(frac * Math.PI); // 0 at ends, 1 in middle
          const nearPlay = Math.max(0, 1 - Math.abs(pt.x - st.playhead) / 0.06);
          const timbreFreq = stroke.timbre === 'odd' ? 4.6 : stroke.timbre === 'noise' ? 7.2 : 2.3;
          const breathAmp = (1.6 + vib * 6.5 + (st.playing ? nearPlay * 4.5 : 0)) * (0.35 + 0.65 * taper);
          const dy = Math.sin(t * timbreFreq + frac * 7.5 + idx * 1.9) * breathAmp;
          const dx = stroke.timbre === 'noise' ? Math.cos(t * 5.3 + i * 2.1) * 1.4 * taper : 0;
          const sx = pt.x * w + dx;
          const sy = pt.y * h + dy;
          if (st.playing && nearPlay > 0.85 && Math.random() < 0.12) {
            this.spawnEmber(sx, sy, color, amp);
          }
          return { x: sx, y: sy, nearPlay };
        });

        const traceSmooth = () => {
          ctx.beginPath();
          ctx.moveTo(livePts[0].x, livePts[0].y);
          for (let i = 1; i < livePts.length - 1; i++) {
            const xc = (livePts[i].x + livePts[i + 1].x) * 0.5;
            const yc = (livePts[i].y + livePts[i + 1].y) * 0.5;
            ctx.quadraticCurveTo(livePts[i].x, livePts[i].y, xc, yc);
          }
          const last = livePts[livePts.length - 1];
          ctx.lineTo(last.x, last.y);
        };

        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Pass 1: Atmospheric painterly watercolor halo
        traceSmooth();
        ctx.strokeStyle = color;
        ctx.globalAlpha = baseAlpha * (isSelected ? 0.34 : 0.20);
        ctx.lineWidth = Math.max(10, 13 * amp);
        ctx.shadowColor = color;
        ctx.shadowBlur = isSelected ? 20 : 12;
        ctx.stroke();

        // Pass 2: Chromatic calligraphic ribbon
        traceSmooth();
        ctx.shadowBlur = 6;
        ctx.strokeStyle = color;
        ctx.globalAlpha = baseAlpha * 0.92;
        ctx.lineWidth = Math.max(2.2, 3.6 * amp);
        ctx.stroke();

        // Pass 3: Incandescent inner light filament
        traceSmooth();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = pal.ink;
        ctx.globalAlpha = baseAlpha * (isSelected ? 0.85 : 0.55);
        ctx.lineWidth = Math.max(0.9, 1.25 * amp);
        ctx.stroke();

        // Subtle secondary ghost harmonic echo for living depth
        ctx.beginPath();
        for (let i = 0; i < livePts.length; i++) {
          const frac = i / Math.max(1, livePts.length - 1);
          const offY = Math.cos(t * 1.9 + frac * 6 + idx) * (3.2 + amp * 2.5);
          if (i === 0) ctx.moveTo(livePts[i].x, livePts[i].y + offY);
          else ctx.lineTo(livePts[i].x, livePts[i].y + offY);
        }
        ctx.strokeStyle = color;
        ctx.globalAlpha = baseAlpha * 0.22;
        ctx.lineWidth = 1.0;
        ctx.stroke();
        ctx.restore();
      }

      // Precision node handles in Edit mode (anchored to exact editable coordinates)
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
          ctx.fillStyle = `${color}33`;
          ctx.fill();
          ctx.beginPath();
          ctx.arc(hx, hy, 4.4, 0, Math.PI * 2);
          ctx.fillStyle = pal.gold;
          ctx.fill();
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = pal.ink;
          ctx.stroke();
        }
        ctx.restore();
      }
    });

    // 4. Floating harmonic embers
    ctx.save();
    for (let i = this.embers.length - 1; i >= 0; i--) {
      const e = this.embers[i];
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.life -= e.decay * dt;
      if (e.life <= 0) {
        this.embers.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = Math.max(0, e.life * 0.85);
      ctx.fillStyle = e.color;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r * e.life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 5. Luminous gallery light-beam playhead
    ctx.save();
    const beam = ctx.createLinearGradient(playX - 24, 0, playX + 8, 0);
    beam.addColorStop(0, 'transparent');
    beam.addColorStop(0.75, `${pal.gold}28`);
    beam.addColorStop(1, 'transparent');
    ctx.fillStyle = beam;
    ctx.fillRect(playX - 24, 0, 32, h);

    ctx.strokeStyle = pal.playhead;
    ctx.lineWidth = 1.4;
    ctx.shadowColor = pal.gold;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(playX, 0);
    ctx.lineTo(playX, h);
    ctx.stroke();
    ctx.restore();

    // Minimalist gallery typography markers
    ctx.fillStyle = pal.muted;
    ctx.font = '10px system-ui, -apple-system, sans-serif';
    ctx.fillText('7040 Hz', 10, 16);
    ctx.fillText('55 Hz', 10, h - 10);
    ctx.fillText(`${(st.playhead * st.durationSec).toFixed(1)}s / ${st.durationSec}s`, w - 84, h - 10);
  }
}
