/* Finger Dance — textures procédurales des dalles en verre dépoli.
 * Tout est pré-calculé une fois par taille d'écran :
 *  - base[i]    : verre fumé éteint (grain dépoli, vignetage, biseau, reflets,
 *                 éraflures, traces de doigts) — unique par dalle
 *  - lit[color] : lumière diffusée à travers le verre (point chaud central,
 *                 vignetage fort dans les coins, bords qui "captent" la lumière)
 *  - scratch[i] : éraflures seules, qui s'illuminent quand la dalle s'allume
 *  - etch[i]    : motif sablé (flèches) qui diffuse plus la lumière
 *  - glow[color]: halo qui déborde sur le cadre métallique
 *  - gloss      : reflet spéculaire posé par-dessus
 */
(function () {
  const FD = window.FD;
  const { clamp, smoothstep, gauss, mulberry32 } = FD;

  function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h || w;
    return c;
  }

  function sdRoundRect(px, py, hw, hh, r) {
    const qx = Math.abs(px) - hw + r;
    const qy = Math.abs(py) - hh + r;
    const ox = Math.max(qx, 0), oy = Math.max(qy, 0);
    return Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r;
  }

  function valueNoise(W, H, cell, rng) {
    const gw = Math.ceil(W / cell) + 2, gh = Math.ceil(H / cell) + 2;
    const g = new Float32Array(gw * gh);
    for (let i = 0; i < g.length; i++) g[i] = rng();
    const out = new Float32Array(W * H);
    for (let y = 0; y < H; y++) {
      const fy = y / cell, iy = Math.floor(fy);
      let ty = fy - iy; ty = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < W; x++) {
        const fx = x / cell, ix = Math.floor(fx);
        let tx = fx - ix; tx = tx * tx * (3 - 2 * tx);
        const a = g[iy * gw + ix], b = g[iy * gw + ix + 1];
        const c = g[(iy + 1) * gw + ix], d = g[(iy + 1) * gw + ix + 1];
        out[y * W + x] = (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty;
      }
    }
    return out;
  }

  /* Géométrie commune à toutes les dalles (distance au bord, normale du biseau...) */
  function tileGeometry(S, dpr) {
    const N = S * S, h = S / 2, R = S * 0.07;
    const SD = new Float32Array(N), D = new Float32Array(N), LAM = new Float32Array(N);
    const NX = new Float32Array(N), NY = new Float32Array(N);
    const bevel = S * 0.05;
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const i = y * S + x;
        const px = x + 0.5 - h, py = y + 0.5 - h;
        const sd = sdRoundRect(px, py, h - 0.5, h - 0.5, R);
        SD[i] = sd;
        const nx = px / h, ny = py / h;
        NX[i] = nx; NY[i] = ny;
        const sq = Math.pow(nx * nx * nx * nx + ny * ny * ny * ny, 0.25);
        D[i] = 0.5 * Math.hypot(nx, ny) + 0.5 * sq;
        if (-sd < bevel * 1.5) {
          const gx = sdRoundRect(px + 0.5, py, h - 0.5, h - 0.5, R) - sdRoundRect(px - 0.5, py, h - 0.5, h - 0.5, R);
          const gy = sdRoundRect(px, py + 0.5, h - 0.5, h - 0.5, R) - sdRoundRect(px, py - 0.5, h - 0.5, h - 0.5, R);
          const l = Math.hypot(gx, gy) || 1;
          LAM[i] = ((gx / l) * -0.7071 + (gy / l) * -0.7071); // face à la lumière (haut-gauche) > 0
        }
      }
    }
    return { S, N, R, SD, D, LAM, NX, NY, bevel, seam: 1.1 * dpr };
  }

  function mottle(S, rng) {
    const a = valueNoise(S, S, Math.max(2, S / 5), rng);
    const b = valueNoise(S, S, Math.max(2, S / 14), rng);
    const c = valueNoise(S, S, Math.max(1.5, S / 45), rng);
    const out = new Float32Array(S * S);
    for (let i = 0; i < out.length; i++) out[i] = 0.55 * a[i] + 0.3 * b[i] + 0.15 * c[i];
    return out;
  }

  function buildBase(G, rng, scratchCv, dpr) {
    const { S, SD, D, LAM, NX, NY, bevel, seam } = G;
    const cv = canvas(S);
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(S, S);
    const px = img.data;
    const m = mottle(S, rng);
    const tint = 0.9 + rng() * 0.2; // chaque dalle a une teinte légèrement différente
    for (let i = 0; i < G.N; i++) {
      const sd = SD[i];
      if (sd > 0.7) continue;
      const aa = clamp(0.7 - sd, 0, 1);
      const e = -sd;
      const mm = m[i];
      const d = D[i];
      let L = (1 - 0.55 * smoothstep(0.35, 1.25, d)) * (0.8 + 0.4 * mm) + (rng() - 0.5) * 0.13;
      let r = 19 * L + 6 * mm, g = 23 * L + 7 * mm, b = (33 * L + 10 * mm) * tint;
      // reflet de la salle : bande diagonale floue
      const diag = NX[i] + NY[i];
      const band = Math.exp(-Math.pow((diag + 0.95) / 0.38, 2)) * 16 + Math.exp(-Math.pow((diag + 0.3) / 0.1, 2)) * 5;
      r += band; g += band; b += band * 1.12;
      // biseau du verre
      if (e < bevel) {
        const t = e / bevel;
        const prof = (1 - t) * (1 - t);
        const k = LAM[i] * 70 * prof;
        r += k; g += k; b += k * 1.05;
        if (e < seam) { r *= 0.45; g *= 0.45; b *= 0.45; }
      }
      // paillettes du dépoli
      if (rng() < 0.0008) { r += 50; g += 50; b += 55; }
      const o = i * 4;
      px[o] = clamp(r, 0, 255);
      px[o + 1] = clamp(g, 0, 255);
      px[o + 2] = clamp(b, 0, 255);
      px[o + 3] = 255 * aa;
    }
    ctx.putImageData(img, 0, 0);

    ctx.save();
    FD.roundRectPath(ctx, 1, 1, S - 2, S - 2, G.R);
    ctx.clip();
    // usure : zones voilées au centre (là où l'on "danse")
    for (let k = 0; k < 6; k++) {
      const cx = S * (0.5 + gauss(rng) * 0.17), cy = S * (0.5 + gauss(rng) * 0.17);
      const rad = S * (0.1 + rng() * 0.22);
      const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      gr.addColorStop(0, 'rgba(200,215,235,0.045)');
      gr.addColorStop(1, 'rgba(200,215,235,0)');
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, S, S);
    }
    // traces de doigts (spirales d'empreintes, très discrètes)
    const prints = 1 + Math.floor(rng() * 3);
    for (let p = 0; p < prints; p++) {
      const cx = S * (0.25 + rng() * 0.5), cy = S * (0.25 + rng() * 0.5);
      const rx = S * (0.07 + rng() * 0.04), ry = rx * (1.25 + rng() * 0.25);
      const rot = rng() * Math.PI;
      ctx.lineWidth = 0.55 * dpr;
      for (let k = 1; k <= 13; k++) {
        ctx.strokeStyle = `rgba(210,225,245,${0.028 + rng() * 0.03})`;
        ctx.setLineDash([rng() * 6 * dpr + 2, rng() * 3 * dpr + 1]);
        ctx.beginPath();
        ctx.ellipse(cx, cy, (rx * k) / 13, (ry * k) / 13, rot, rng() * 6, rng() * 6 + 5.5);
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);
    ctx.restore();
    // éraflures, vues en reflet
    ctx.globalAlpha = 0.24;
    ctx.drawImage(scratchCv, 0, 0);
    ctx.globalAlpha = 1;
    return cv;
  }

  function buildScratches(G, rng, dpr) {
    const S = G.S;
    const cv = canvas(S);
    const ctx = cv.getContext('2d');
    ctx.save();
    FD.roundRectPath(ctx, S * 0.02, S * 0.02, S * 0.96, S * 0.96, G.R);
    ctx.clip();
    ctx.lineCap = 'round';
    const wear = rng() * Math.PI; // direction d'usure dominante
    const n = 30 + Math.floor(rng() * 35);
    for (let k = 0; k < n; k++) {
      const x0 = S * clamp(0.5 + gauss(rng) * 0.24, 0.03, 0.97);
      const y0 = S * clamp(0.5 + gauss(rng) * 0.24, 0.03, 0.97);
      const len = S * (0.02 + Math.pow(rng(), 2.6) * 0.5);
      const ang = rng() < 0.65 ? wear + gauss(rng) * 0.45 : rng() * Math.PI * 2;
      const bend = gauss(rng) * len * 0.12;
      const parallel = rng() < 0.22 ? 3 + Math.floor(rng() * 5) : 1;
      for (let p = 0; p < parallel; p++) {
        const off = (p - parallel / 2) * (1.6 + rng() * 1.4) * dpr;
        const ox = -Math.sin(ang) * off, oy = Math.cos(ang) * off;
        const l = len * (parallel > 1 ? 0.35 + rng() * 0.5 : 1);
        const ax = x0 + ox, ay = y0 + oy;
        const bx = ax + Math.cos(ang) * l, by = ay + Math.sin(ang) * l;
        const mx = (ax + bx) / 2 - Math.sin(ang) * bend, my = (ay + by) / 2 + Math.cos(ang) * bend;
        ctx.strokeStyle = `rgba(235,242,255,${0.05 + Math.pow(rng(), 3) * 0.5})`;
        ctx.lineWidth = (0.3 + rng() * (parallel > 1 ? 0.4 : 0.8)) * dpr;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo(mx, my, bx, by);
        ctx.stroke();
      }
    }
    // longues rayures fines traversantes
    const long = 1 + Math.floor(rng() * 3);
    for (let k = 0; k < long; k++) {
      const a = rng() * Math.PI;
      const cx = S * (0.3 + rng() * 0.4), cy = S * (0.3 + rng() * 0.4);
      const l = S * (0.5 + rng() * 0.5);
      ctx.strokeStyle = `rgba(235,242,255,${0.12 + rng() * 0.2})`;
      ctx.lineWidth = 0.4 * dpr;
      ctx.beginPath();
      ctx.moveTo(cx - Math.cos(a) * l / 2, cy - Math.sin(a) * l / 2);
      ctx.quadraticCurveTo(cx + gauss(rng) * S * 0.05, cy + gauss(rng) * S * 0.05, cx + Math.cos(a) * l / 2, cy + Math.sin(a) * l / 2);
      ctx.stroke();
    }
    // éclats & piqûres
    const pits = 20 + Math.floor(rng() * 30);
    for (let k = 0; k < pits; k++) {
      ctx.fillStyle = `rgba(240,245,255,${0.1 + rng() * 0.35})`;
      const r = (0.4 + rng() * 1.1) * dpr;
      ctx.beginPath();
      ctx.arc(S * rng(), S * rng(), r, 0, Math.PI * 2);
      ctx.fill();
    }
    // éclats sur les arêtes
    for (let k = 0; k < 3; k++) {
      const side = Math.floor(rng() * 4), t = S * (0.15 + rng() * 0.7);
      const x = side === 0 ? t : side === 1 ? S * 0.025 : side === 2 ? t : S * 0.975;
      const y = side === 0 ? S * 0.025 : side === 1 ? t : side === 2 ? S * 0.975 : t;
      ctx.fillStyle = `rgba(240,245,255,${0.15 + rng() * 0.2})`;
      ctx.beginPath();
      ctx.ellipse(x, y, (1.5 + rng() * 3) * dpr, (0.8 + rng() * 1.5) * dpr, rng() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return cv;
  }

  function buildLit(G, color, rng) {
    const { S, SD, D, bevel, seam } = G;
    const cv = canvas(S);
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(S, S);
    const px = img.data;
    const m = mottle(S, rng);
    const c0 = color[0] / 255, c1 = color[1] / 255, c2 = color[2] / 255;
    for (let i = 0; i < G.N; i++) {
      const sd = SD[i];
      if (sd > 0.7) continue;
      const aa = clamp(0.7 - sd, 0, 1);
      const e = -sd;
      const d = D[i];
      // diffusion d'une source ponctuelle sous le verre -> vignetage naturel
      let I = 1 / (1 + Math.pow(d / 0.5, 2.6));
      I *= 0.78 + 0.44 * m[i];
      I += (rng() - 0.5) * 0.08;
      // réflexion interne : les tranches du verre s'illuminent
      const rimW = bevel * 1.4;
      if (e < rimW) {
        const t = e / rimW;
        I += 0.32 * (1 - t) * (1 - t) * (0.7 + 0.3 * m[i]);
      }
      if (e < seam) I *= 0.35;
      const hot = Math.max(0, I - 0.55) * 1.3; // cœur surexposé qui blanchit
      const o = i * 4;
      px[o] = 255 * clamp(c0 * I * 1.25 + hot, 0, 1);
      px[o + 1] = 255 * clamp(c1 * I * 1.25 + hot, 0, 1);
      px[o + 2] = 255 * clamp(c2 * I * 1.25 + hot, 0, 1);
      px[o + 3] = 255 * aa;
    }
    ctx.putImageData(img, 0, 0);
    return cv;
  }

  function buildGlow(S, color) {
    const W = S * 2;
    const cv = canvas(W);
    const ctx = cv.getContext('2d');
    const g = ctx.createRadialGradient(W / 2, W / 2, S * 0.2, W / 2, W / 2, W / 2);
    g.addColorStop(0, FD.rgba(color, 0.5));
    g.addColorStop(0.3, FD.rgba(color, 0.22));
    g.addColorStop(0.6, FD.rgba(color, 0.06));
    g.addColorStop(1, FD.rgba(color, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, W);
    return cv;
  }

  function buildEtch(G, ang, rng) {
    const S = G.S;
    const cv = canvas(S);
    const ctx = cv.getContext('2d');
    ctx.translate(S / 2, S / 2);
    const k = S * 0.34;
    ctx.lineJoin = 'round';
    if (ang == null) {
      // dalle centrale : anneau + point
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.beginPath();
      ctx.arc(0, 0, k * 0.78, 0, Math.PI * 2);
      ctx.arc(0, 0, k * 0.52, 0, Math.PI * 2, true);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, k * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = S * 0.012;
      ctx.beginPath();
      ctx.arc(0, 0, k * 0.78, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, k * 0.52, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.rotate((ang * Math.PI) / 180);
      const sc = ang % 90 ? 0.82 : 1; // flèches diagonales un peu plus petites
      ctx.scale(sc, sc);
      const P = [[0, -0.95], [0.8, -0.12], [0.3, -0.12], [0.3, 0.88], [-0.3, 0.88], [-0.3, -0.12], [-0.8, -0.12]];
      ctx.beginPath();
      P.forEach(([x, y], i) => (i ? ctx.lineTo(x * k, y * k) : ctx.moveTo(x * k, y * k)));
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = (S * 0.014) / sc;
      ctx.stroke();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // grain de sablage
    const img = ctx.getImageData(0, 0, S, S);
    const px = img.data;
    for (let i = 3; i < px.length; i += 4) {
      if (px[i]) px[i] = px[i] * (0.55 + rng() * 0.45);
    }
    ctx.putImageData(img, 0, 0);
    return cv;
  }

  function buildGloss(G) {
    const S = G.S;
    const cv = canvas(S);
    const ctx = cv.getContext('2d');
    FD.roundRectPath(ctx, 0, 0, S, S, G.R);
    ctx.clip();
    const g = ctx.createLinearGradient(0, 0, S, S);
    g.addColorStop(0, 'rgba(255,255,255,0.10)');
    g.addColorStop(0.22, 'rgba(255,255,255,0.035)');
    g.addColorStop(0.27, 'rgba(255,255,255,0.0)');
    g.addColorStop(0.62, 'rgba(255,255,255,0.0)');
    g.addColorStop(0.66, 'rgba(255,255,255,0.025)');
    g.addColorStop(0.72, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    // liseré lumineux du haut
    const t = ctx.createLinearGradient(0, 0, 0, S * 0.08);
    t.addColorStop(0, 'rgba(255,255,255,0.12)');
    t.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = t;
    ctx.fillRect(0, 0, S, S * 0.08);
    return cv;
  }

  FD.buildTileTextures = function (sizePx, dpr, seed, syms) {
    const S = Math.max(24, Math.round(sizePx));
    const rng = mulberry32(seed || 1234);
    const G = tileGeometry(S, dpr);
    const T = { S, R: G.R, base: [], scratch: [], etch: [], lit: {}, glow: {} };
    for (let i = 0; i < syms.length; i++) {
      const sc = buildScratches(G, rng, dpr);
      T.scratch.push(sc);
      T.base.push(buildBase(G, rng, sc, dpr));
      T.etch.push(buildEtch(G, syms[i], rng));
    }
    for (const k of Object.keys(FD.COLORS)) {
      T.lit[k] = buildLit(G, FD.COLORS[k], rng);
      T.glow[k] = buildGlow(S, FD.COLORS[k]);
    }
    T.gloss = buildGloss(G);
    return T;
  };

  /* Plateau métallique (cadre brossé, vis, puits des dalles) + dalles éteintes */
  FD.buildFloor = function (geom, dpr, T, seed) {
    const rng = mulberry32((seed || 99) ^ 0x5bd1e995);
    const SW = Math.round(geom.GW * dpr), SH = Math.round(geom.GH * dpr);
    const cv = canvas(SW, SH);
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(SW, SH);
    const px = img.data;
    const rowN = new Float32Array(SH);
    let acc = 0;
    for (let y = 0; y < SH; y++) {
      acc = acc * 0.6 + gauss(rng) * 0.4;
      rowN[y] = acc;
    }
    const big = valueNoise(SW, SH, Math.max(4, Math.max(SW, SH) / 6), rng);
    for (let y = 0; y < SH; y++) {
      for (let x = 0; x < SW; x++) {
        const i = y * SW + x;
        const nx = x / SW - 0.5, ny = y / SH - 0.5;
        let v = 52 + rowN[y] * 7 + (rng() - 0.5) * 9 + (big[i] - 0.5) * 14;
        v += (-nx - ny) * 26; // éclairage venant du haut-gauche
        v *= 1 - 0.35 * Math.pow(Math.max(Math.abs(nx), Math.abs(ny)) * 2, 6);
        const o = i * 4;
        px[o] = v * 0.86;
        px[o + 1] = v * 0.9;
        px[o + 2] = v;
        px[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    ctx.scale(dpr, dpr);
    const GW = geom.GW, GH = geom.GH, b = geom.border;
    // arêtes biseautées du plateau
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath(); ctx.moveTo(1, GH - 1); ctx.lineTo(1, 1); ctx.lineTo(GW - 1, 1); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.beginPath(); ctx.moveTo(GW - 1, 1); ctx.lineTo(GW - 1, GH - 1); ctx.lineTo(1, GH - 1); ctx.stroke();
    // rainure intérieure
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 1.5;
    FD.roundRectPath(ctx, b * 0.45, b * 0.45, GW - b * 0.9, GH - b * 0.9, b * 0.3);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    FD.roundRectPath(ctx, b * 0.45 + 1.5, b * 0.45 + 1.5, GW - b * 0.9, GH - b * 0.9, b * 0.3);
    ctx.stroke();

    // puits sombres des dalles
    for (const r of geom.rects) {
      const x = r.x - geom.x, y = r.y - geom.y, s = r.w, p = geom.gap * 0.32;
      ctx.fillStyle = '#050608';
      FD.roundRectPath(ctx, x - p, y - p, s + 2 * p, s + 2 * p, s * 0.09);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.10)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x - p, y + s + p); ctx.lineTo(x + s + p, y + s + p); ctx.lineTo(x + s + p, y - p);
      ctx.stroke();
    }
    // vis aux intersections
    const screw = (cx, cy, r) => {
      const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
      g.addColorStop(0, '#c9ced8');
      g.addColorStop(0.6, '#6a707c');
      g.addColorStop(1, '#22252b');
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.beginPath(); ctx.arc(cx + r * 0.15, cy + r * 0.2, r * 1.05, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(20,22,26,0.9)';
      ctx.lineWidth = r * 0.28;
      const a = rng() * Math.PI;
      for (const da of [0, Math.PI / 2]) {
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a + da) * r * 0.62, cy + Math.sin(a + da) * r * 0.62);
        ctx.lineTo(cx - Math.cos(a + da) * r * 0.62, cy - Math.sin(a + da) * r * 0.62);
        ctx.stroke();
      }
    };
    const cell = geom.ts + geom.gap;
    const sr = Math.max(2.5, geom.gap * 0.32);
    for (let i = 1; i < geom.cols; i++) for (let j = 1; j < geom.rows; j++) {
      screw(b + i * cell - geom.gap / 2, b + j * cell - geom.gap / 2, sr);
    }
    const br = Math.max(2.5, b * 0.22);
    [[b * 0.5, b * 0.5], [GW - b * 0.5, b * 0.5], [b * 0.5, GH - b * 0.5], [GW - b * 0.5, GH - b * 0.5]].forEach(([x, y]) => screw(x, y, br));
    // plaque gravée
    ctx.font = `bold ${Math.max(7, b * 0.32)}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    const label = `FINGER DANCE · ${geom.rects.length}-PANEL STAGE`;
    ctx.fillText(label, GW / 2, GH - b * 0.5 + 1);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillText(label, GW / 2, GH - b * 0.5);

    // dalles éteintes + gravure visible au repos
    geom.rects.forEach((r, i) => {
      const x = r.x - geom.x, y = r.y - geom.y;
      ctx.drawImage(T.base[i], x, y, r.w, r.w);
      ctx.globalAlpha = 0.09;
      ctx.drawImage(T.etch[i], x, y, r.w, r.w);
      ctx.globalAlpha = 1;
    });
    return cv;
  };
})();
