/* Finger Dance — utilitaires partagés */
(function () {
  const FD = (window.FD = window.FD || {});

  FD.mulberry32 = function (a) {
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  FD.hashStr = function (s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  };

  FD.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  FD.lerp = (a, b, t) => a + (b - a) * t;
  FD.smoothstep = (a, b, x) => {
    const t = FD.clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  FD.gauss = (rng) => {
    let u = 0;
    while (u === 0) u = rng();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
  };

  // Palette de lumière des dalles
  FD.COLORS = {
    L: [40, 200, 255], // index / pied gauche : cyan
    R: [255, 48, 180], // majeur / pied droit : magenta
    W: [255, 236, 205], // pression du doigt : blanc chaud
    G: [255, 190, 50], // or
    V: [70, 255, 130], // vert
    X: [255, 40, 40], // rouge (raté)
    B: [70, 95, 255], // bleu ambiant
  };
  FD.rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

  FD.roundRectPath = function (ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };
})();
