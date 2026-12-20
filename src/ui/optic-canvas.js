import { TIMBRE_PALETTE, freqToYNorm, snapYToGuide } from '../dsp/optic-score-model.js';

export class OpticCanvasView {
  constructor(canvas, getState, callbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.getState = getState;
    this.callbacks = callbacks;
    this.drawingStroke = null;
    this.bezierStart = null;
    this.erasedDuringDrag = false;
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

  bindPointer() {
    this.canvas.addEventListener('pointerdown', (ev) => {
      this.canvas.setPointerCapture(ev.pointerId);
      const st = this.getState();

      if (st.playMode === 'scrub') {
        this.callbacks.onScrub?.(this.toNorm(ev, false).x);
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
        st.strokes.push({ tool: 'dot', timbre: st.timbre, amp, points: [pt] });
        this.callbacks.onMutated?.();
        return;
      }
      if (st.tool === 'bezier') {
        this.bezierStart = pt;
        this.drawingStroke = { tool: 'bezier', timbre: st.timbre, amp, points: [pt, pt] };
        st.strokes.push(this.drawingStroke);
        return;
      }

      this.drawingStroke = { tool: st.tool, timbre: st.timbre, amp, points: [pt] };
      st.strokes.push(this.drawingStroke);
    });

    this.canvas.addEventListener('pointermove', (ev) => {
      const st = this.getState();

      if (st.playMode === 'scrub' && ev.buttons > 0) {
        this.callbacks.onScrub?.(this.toNorm(ev, false).x);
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
      }
    });

    const end = () => {
      if (this.drawingStroke || this.erasedDuringDrag) {
        this.callbacks.onMutated?.();
      }
      this.drawingStroke = null;
      this.bezierStart = null;
      this.erasedDuringDrag = false;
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

    const st = this.getState();

    ctx.lineWidth = 1;
    if (st.guide === 'harmonics') {
      for (let k = 1; k <= 16; k++) {
        const y = freqToYNorm(110 * k) * h;
        ctx.strokeStyle = k === 1 || k === 2 || k === 4 ? 'rgba(229,169,60,0.22)' : 'rgba(255,255,255,0.08)';
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }
    } else if (st.guide === 'microtonal') {
      for (let q = 0; q <= 28; q++) {
        const y = freqToYNorm(55 * Math.pow(2, q / 4)) * h;
        ctx.strokeStyle = q % 4 === 0 ? 'rgba(91,192,190,0.2)' : 'rgba(255,255,255,0.05)';
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }
    } else {
      for (let oct = 0; oct <= 7; oct++) {
        const y = (oct / 7) * h;
        ctx.strokeStyle = 'rgba(255,255,255,0.06)';
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }
    }

    for (const stroke of st.strokes) {
      const color = TIMBRE_PALETTE[stroke.timbre]?.color || '#e5a93c';
      const layerGain = st.layerGains?.[stroke.timbre] ?? 1;
      const amp = stroke.amp ?? 1.0;
      ctx.globalAlpha = Math.max(0.18, Math.min(1, layerGain));
      if (stroke.tool === 'dot' || stroke.tool === 'spray') {
        const r = stroke.tool === 'dot' ? 4.5 * amp : 2;
        ctx.fillStyle = color;
        for (const pt of stroke.points) {
          ctx.beginPath(); ctx.arc(pt.x * w, pt.y * h, r, 0, Math.PI * 2); ctx.fill();
        }
      } else if (stroke.points.length >= 2) {
        ctx.beginPath();
        stroke.points.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x * w, pt.y * h);
          else ctx.lineTo(pt.x * w, pt.y * h);
        });
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1.4, 2.8 * amp);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    const playX = st.playhead * w;
    ctx.strokeStyle = 'rgba(238,241,247,0.85)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(playX, 0); ctx.lineTo(playX, h); ctx.stroke();

    ctx.fillStyle = 'rgba(154,163,178,0.65)';
    ctx.font = '10px system-ui, -apple-system, sans-serif';
    ctx.fillText('7040 Hz', 8, 14);
    ctx.fillText('55 Hz', 8, h - 8);
    ctx.fillText(`${(st.playhead * st.durationSec).toFixed(1)}s / ${st.durationSec}s`, w - 82, h - 8);
  }
}
