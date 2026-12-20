import { TIMBRE_PALETTE, freqToYNorm, yNormToFreq, snapYToGuide } from '../dsp/optic-score-model.js';

function readPalette() {
  const cs = getComputedStyle(document.documentElement);
  const g = (v, fb) => (cs.getPropertyValue(v) || '').trim() || fb;
  const light = document.documentElement.getAttribute('data-color-scheme') === 'light';
  return {
    gold: g('--accent-gold', '#dfb86c'),
    compare: g('--accent-compare', '#7bb8de'),
    micro: g('--accent-micro', '#c8a3de'),
    ink: g('--text-primary', '#f2eadf'),
    muted: g('--text-muted', '#bfb3a3'),
    gridMajor: light ? 'rgba(133, 82, 16, 0.28)' : 'rgba(223, 184, 108, 0.24)',
    gridMinor: light ? 'rgba(28, 23, 18, 0.09)' : 'rgba(242, 234, 223, 0.07)',
    playhead: light ? 'rgba(28, 23, 18, 0.85)' : 'rgba(242, 234, 223, 0.88)'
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

  draw() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.clientWidth || 360;
    const h = this.canvas.clientHeight || 260;
    if (this.canvas.width !== Math.floor(w * dpr) || this.canvas.height !== Math.floor(h * dpr)) {
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
    }

    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const pal = readPalette();
    const st = this.getState();
    const paletteMap = { sine: pal.gold, odd: pal.compare, noise: pal.micro };

    ctx.lineWidth = 1;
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

    st.strokes.forEach((stroke, idx) => {
      const color = paletteMap[stroke.timbre] || TIMBRE_PALETTE[stroke.timbre]?.color || pal.gold;
      const layerGain = st.layerGains?.[stroke.timbre] ?? 1;
      const amp = stroke.amp ?? 1.0;
      const isSelected = idx === st.selectedIndex;
      ctx.globalAlpha = Math.max(0.18, Math.min(1, layerGain));

      if (stroke.tool === 'dot' || stroke.tool === 'spray') {
        const r = stroke.tool === 'dot' ? 4.8 * amp : 2.2;
        ctx.fillStyle = color;
        for (const pt of stroke.points) {
          ctx.beginPath(); ctx.arc(pt.x * w, pt.y * h, r, 0, Math.PI * 2); ctx.fill();
        }
      } else if (stroke.points.length >= 2) {
        if (isSelected) {
          ctx.save();
          ctx.beginPath();
          stroke.points.forEach((pt, i) => {
            if (i === 0) ctx.moveTo(pt.x * w, pt.y * h);
            else ctx.lineTo(pt.x * w, pt.y * h);
          });
          ctx.strokeStyle = pal.ink;
          ctx.globalAlpha = 0.28;
          ctx.lineWidth = Math.max(6, 7 * amp);
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.stroke();
          ctx.restore();
        }

        ctx.beginPath();
        stroke.points.forEach((pt, i) => {
          if (i === 0) ctx.moveTo(pt.x * w, pt.y * h);
          else ctx.lineTo(pt.x * w, pt.y * h);
        });
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1.5, 3.0 * amp);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
      }

      if (isSelected && st.tool === 'edit') {
        ctx.save();
        ctx.globalAlpha = 1;
        const handles = this.getEditableHandles(stroke);
        for (const hIdx of handles) {
          const p = stroke.points[hIdx];
          ctx.beginPath();
          ctx.arc(p.x * w, p.y * h, 5.5, 0, Math.PI * 2);
          ctx.fillStyle = pal.gold;
          ctx.fill();
          ctx.lineWidth = 1.6;
          ctx.strokeStyle = pal.ink;
          ctx.stroke();
        }
        ctx.restore();
      }
    });
    ctx.globalAlpha = 1;

    const playX = st.playhead * w;
    ctx.strokeStyle = pal.playhead;
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(playX, 0); ctx.lineTo(playX, h); ctx.stroke();

    ctx.fillStyle = pal.muted;
    ctx.font = '10px system-ui, -apple-system, sans-serif';
    ctx.fillText('7040 Hz', 8, 14);
    ctx.fillText('55 Hz', 8, h - 8);
    ctx.fillText(`${(st.playhead * st.durationSec).toFixed(1)}s / ${st.durationSec}s`, w - 82, h - 8);
  }
}
