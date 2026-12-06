/* Finger Dance — rendu Canvas de la piste lumineuse */
(function () {
  const FD = window.FD;
  const { clamp } = FD;

  function perimeterPath(ctx, x, y, w, h, frac) {
    // part du milieu haut, sens horaire
    const segs = [
      [x + w / 2, y, x + w, y],
      [x + w, y, x + w, y + h],
      [x + w, y + h, x, y + h],
      [x, y + h, x, y],
      [x, y, x + w / 2, y],
    ];
    let left = (2 * w + 2 * h) * clamp(frac, 0, 1);
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y);
    for (const [ax, ay, bx, by] of segs) {
      const l = Math.hypot(bx - ax, by - ay);
      if (left >= l) { ctx.lineTo(bx, by); left -= l; }
      else { const t = left / l; ctx.lineTo(ax + (bx - ax) * t, ay + (by - ay) * t); break; }
    }
  }

  class Renderer {
    constructor(cv) {
      this.cv = cv;
      this.ctx = cv.getContext('2d');
      this.flashes = [];
      this.rings = [];
      this.parts = [];
      this.seed = 20251205;
      this.lay = FD.LAYOUTS['3x3'];
      this.cache = new Map();
      this.resize();
    }

    now() { return performance.now() / 1000; }

    setLayout(lay) {
      if (lay === this.lay) return;
      this.lay = lay;
      this.rebuild();
    }

    resize() {
      const dpr = (this.dpr = Math.min(2, window.devicePixelRatio || 1));
      const W = (this.W = window.innerWidth);
      const H = (this.H = window.innerHeight);
      this.cv.width = Math.round(W * dpr);
      this.cv.height = Math.round(H * dpr);
      this.cv.style.width = W + 'px';
      this.cv.style.height = H + 'px';
      this.cache.clear();
      this.rebuild();
    }

    rebuild() {
      const dpr = this.dpr, W = this.W, H = this.H;
      this.layout();
      const g = this.geom;
      const key = this.lay.id + ':' + Math.round(g.ts * dpr);
      let c = this.cache.get(key);
      if (!c) {
        const t0 = performance.now();
        const T = FD.buildTileTextures(g.ts * dpr, dpr, this.seed, this.lay.sym);
        c = { T, floor: FD.buildFloor(g, dpr, T, this.seed) };
        this.cache.set(key, c);
        this.texMs = performance.now() - t0;
      }
      this.T = c.T;
      this.floor = c.floor;
      const ctx = this.ctx;
      const bg = ctx.createRadialGradient(g.cx, g.cy, g.GW * 0.2, g.cx, g.cy, Math.max(W, H) * 0.9);
      bg.addColorStop(0, '#1c1233');
      bg.addColorStop(0.5, '#0d0a1a');
      bg.addColorStop(1, '#040308');
      this.bg = bg;
      if (this.onLayout) this.onLayout(g);
    }

    layout() {
      const W = this.W, H = this.H, lay = this.lay;
      const { cols, rows } = lay;
      const land = W > H * 1.15;
      // proportions du plateau relatives à la taille d'une dalle
      const BR = 0.2, GP = 0.116;
      const kw = cols + 2 * BR + (cols - 1) * GP;
      const kh = rows + 2 * BR + (rows - 1) * GP;
      const top = land ? 20 : Math.max(150, H * 0.3); // au-dessus : HUD + scène pixel
      const bottom = land ? 12 : 18;
      const availW = land ? Math.min(W * 0.55, 760) : Math.min(W * 0.96, 760);
      const availH = H - top - bottom;
      const ts = Math.floor(Math.min(availW / kw, availH / kh, 160));
      const border = ts * BR, gap = ts * GP;
      const GW = Math.round(ts * kw), GH = Math.round(ts * kh);
      const x = Math.round(land ? W - GW - Math.max(16, (W * 0.45 - GW) * 0.5 + 16) : (W - GW) / 2);
      const y = Math.round(land ? (H - GH) / 2 : H - bottom - GH);
      const rects = [];
      for (let i = 0; i < cols * rows; i++) {
        const c = i % cols, r = Math.floor(i / cols);
        rects.push({ x: x + border + c * (ts + gap), y: y + border + r * (ts + gap), w: ts });
      }
      this.geom = { x, y, GW, GH, G: Math.max(GW, GH), cols, rows, n: rects.length, border, gap, ts, rects, cx: x + GW / 2, cy: y + GH / 2, land };
      const st = document.documentElement.style;
      st.setProperty('--gx', x + 'px');
      st.setProperty('--gy', y + 'px');
      st.setProperty('--gw', GW + 'px');
      st.setProperty('--gh', GH + 'px');
      document.body.classList.toggle('land', land);
    }

    /* ---------- effets ---------- */
    flash(tile, ck, a, tau) {
      this.flashes.push({ tile, ck, a, tau: tau || 0.25, t0: this.now() });
    }

    burst(tile, ck, power) {
      const r = this.geom.rects[tile];
      const t = this.now();
      this.rings.push({ tile, ck, t0: t, dur: 0.38 });
      const n = Math.round(6 + power * 14);
      const cx = r.x + r.w / 2, cy = r.y + r.w / 2;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = r.w * (0.6 + Math.random() * 1.6) * (0.5 + power * 0.5);
        this.parts.push({
          x: cx + Math.cos(a) * r.w * 0.35, y: cy + Math.sin(a) * r.w * 0.35,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - r.w * 0.6,
          t0: t, life: 0.35 + Math.random() * 0.35, ck: Math.random() < 0.3 ? 'W' : ck,
          s: Math.max(2, r.w * (0.025 + Math.random() * 0.03)),
        });
      }
    }

    /* ---------- dessin ---------- */
    draw(st) {
      const ctx = this.ctx, g = this.geom, T = this.T, dpr = this.dpr;
      const now = this.now();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.fillStyle = this.bg;
      ctx.fillRect(0, 0, this.W, this.H);

      // projecteurs de la salle
      ctx.globalCompositeOperation = 'lighter';
      const pulse = st.pulse || 0;
      for (const side of [-1, 1]) {
        const ck = side < 0 ? 'L' : 'R';
        const sx = side < 0 ? this.W * 0.08 : this.W * 0.92;
        const grd = ctx.createLinearGradient(sx, -20, g.cx, g.cy + g.G * 0.4);
        grd.addColorStop(0, FD.rgba(FD.COLORS[ck], 0.1 + pulse * 0.1));
        grd.addColorStop(1, FD.rgba(FD.COLORS[ck], 0));
        ctx.fillStyle = grd;
        ctx.beginPath();
        ctx.moveTo(sx - 20, -20);
        ctx.lineTo(sx + 20, -20);
        ctx.lineTo(g.cx + side * g.G * 0.05, g.cy + g.G * 0.55);
        ctx.lineTo(g.cx - side * g.G * 0.65, g.cy + g.G * 0.4);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';

      // ombre portée du plateau
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      FD.roundRectPath(ctx, g.x + 6, g.y + 10, g.GW, g.GH, g.border * 0.6);
      ctx.fill();
      ctx.drawImage(this.floor, g.x, g.y, g.GW, g.GH);

      const active = st.active;
      // dalles inactives (comme les coins d'un tapis d'arcade) : assombries
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      for (let i = 0; i < g.n; i++) {
        if (active && !active[i]) {
          const r = g.rects[i];
          FD.roundRectPath(ctx, r.x, r.y, r.w, r.w, r.w * 0.07);
          ctx.fill();
        }
      }

      // collecte des lumières (état du jeu + flashs)
      const L = st.lights;
      this.flashes = this.flashes.filter((f) => {
        const k = Math.exp(-(now - f.t0) / f.tau) * f.a;
        if (k < 0.01) return false;
        L[f.tile].push([f.ck, k]);
        return true;
      });

      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < g.n; i++) {
        const li = L[i];
        if (!li.length) continue;
        const r = g.rects[i];
        let tot = 0;
        for (const [ck, a0] of li) {
          const a = Math.min(1, a0);
          if (a < 0.005) continue;
          tot += a;
          ctx.globalAlpha = a;
          ctx.drawImage(T.lit[ck], r.x, r.y, r.w, r.w);
          ctx.globalAlpha = a * 0.55;
          ctx.drawImage(T.glow[ck], r.x - r.w * 0.5, r.y - r.w * 0.5, r.w * 2, r.w * 2);
        }
        tot = Math.min(1, tot);
        if (tot > 0.01) {
          ctx.globalAlpha = tot * 0.75;
          ctx.drawImage(T.scratch[i], r.x, r.y, r.w, r.w);
          if (!active || active[i]) {
            ctx.globalAlpha = tot * 0.32;
            ctx.drawImage(T.etch[i], r.x, r.y, r.w, r.w);
          }
        }
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      // reflet spéculaire du verre par-dessus la lumière
      for (let i = 0; i < g.n; i++) {
        const r = g.rects[i];
        ctx.drawImage(T.gloss, r.x, r.y, r.w, r.w);
      }

      ctx.globalCompositeOperation = 'lighter';
      // cadres d'approche
      if (st.approaches) {
        for (const ap of st.approaches) {
          const r = g.rects[ap.tile];
          const c = FD.COLORS[ap.foot];
          const p = clamp(ap.p, 0, 1);
          const sc = 1 + (1 - p) * 0.62;
          const w = r.w * sc;
          const x = r.x + (r.w - w) / 2, y = r.y + (r.w - w) / 2;
          const al = clamp(p * 2.4, 0, 1);
          ctx.lineJoin = 'round';
          ctx.strokeStyle = FD.rgba(c, al * 0.3);
          ctx.lineWidth = r.w * 0.075;
          FD.roundRectPath(ctx, x, y, w, w, r.w * 0.09 * sc);
          ctx.stroke();
          ctx.strokeStyle = FD.rgba([(c[0] + 255) / 2, (c[1] + 255) / 2, (c[2] + 255) / 2], al);
          ctx.lineWidth = Math.max(2, r.w * 0.024);
          ctx.stroke();
          if (ap.hold) {
            const w2 = w - r.w * 0.16;
            FD.roundRectPath(ctx, x + (w - w2) / 2, y + (w - w2) / 2, w2, w2, r.w * 0.07 * sc);
            ctx.stroke();
          }
          if (ap.jump && p > 0.2) {
            ctx.fillStyle = FD.rgba(c, al * 0.9);
            const s = r.w * 0.06;
            for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
              ctx.fillRect(x + dx * (w - s) , y + dy * (w - s), s, s);
            }
          }
        }
      }
      // appuis maintenus : jauge qui se vide le long du bord
      if (st.holds) {
        for (const h of st.holds) {
          const r = g.rects[h.tile];
          const c = FD.COLORS[h.foot];
          const inset = r.w * 0.06;
          ctx.strokeStyle = FD.rgba(c, h.ok ? 1 : 0.35);
          ctx.lineWidth = Math.max(3, r.w * 0.05);
          ctx.lineCap = 'square';
          perimeterPath(ctx, r.x + inset, r.y + inset, r.w - 2 * inset, r.w - 2 * inset, 1 - h.frac);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(255,255,255,0.9)';
          ctx.lineWidth = Math.max(1, r.w * 0.012);
          ctx.stroke();
        }
      }
      // anneaux d'impact
      this.rings = this.rings.filter((rg) => {
        const k = (now - rg.t0) / rg.dur;
        if (k >= 1) return false;
        const r = g.rects[rg.tile];
        const sc = 1 + k * 0.45;
        const w = r.w * sc;
        ctx.strokeStyle = FD.rgba(FD.COLORS[rg.ck], (1 - k) * 0.9);
        ctx.lineWidth = r.w * 0.05 * (1 - k) + 1;
        FD.roundRectPath(ctx, r.x + (r.w - w) / 2, r.y + (r.w - w) / 2, w, w, r.w * 0.1);
        ctx.stroke();
        return true;
      });
      // particules carrées façon 8 bits
      this.parts = this.parts.filter((p) => {
        const k = (now - p.t0) / p.life;
        if (k >= 1) return false;
        const t = now - p.t0;
        const x = p.x + p.vx * t, y = p.y + p.vy * t + 0.5 * g.ts * 4 * t * t;
        ctx.fillStyle = FD.rgba(FD.COLORS[p.ck], 1 - k);
        const s = p.s * (1 - k * 0.5);
        ctx.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), s, s);
        return true;
      });
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }
  }
  FD.Renderer = Renderer;
})();
