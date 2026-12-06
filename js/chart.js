/* Finger Dance — génération des pas à partir de la musique.
 * Le générateur simule deux "jambes" (index = gauche, majeur = droite) :
 * elles alternent, restent de leur côté, et suivent le contour de la mélodie
 * (la mélodie monte -> on avance vers le haut de la piste).
 * Dalles numérotées ligne par ligne (ex. 3x3 : 0 1 2 / 3 4 5 / 6 7 8)
 */
(function () {
  const FD = window.FD;

  /* Dispositions de piste. sym = angle de la flèche gravée (null = anneau central). */
  FD.LAYOUTS = {
    '2x2': { id: '2x2', cols: 2, rows: 2, sym: [270, 0, 180, 90] },
    '3x2': { id: '3x2', cols: 3, rows: 2, sym: [315, 0, 45, 270, 180, 90] },
    '3x3': { id: '3x3', cols: 3, rows: 3, sym: [315, 0, 45, 270, null, 90, 225, 180, 135] },
  };

  /* win = tolérance du jugement (multiplie les fenêtres de temps)
   * simple = chaque doigt garde sa colonne et ne fait que monter/descendre
   * cross  = croisements autorisés (index à droite du majeur) : Difficile uniquement
   * near   = déplacements limités aux dalles voisines */
  FD.DIFFS = [
    {
      id: 'debutant', name: 'DÉBUTANT', color: '#5de2ff', layout: FD.LAYOUTS['2x2'], win: 1.5,
      minGapSec: 0.7, grid: 8, drumGrid: 8, simple: true, cross: false, near: true,
      jumps: 0, holdMinBeats: 99, stepDuringHold: false,
      crossPenalty: 0, repeatPenalty: 0, approachBeats: 3,
    },
    {
      id: 'facile', name: 'FACILE', color: '#5dff8a', layout: FD.LAYOUTS['2x2'], win: 1.35,
      minGapSec: 0.38, grid: 4, drumGrid: 8, simple: true, cross: false, near: true,
      jumps: 0, holdMinBeats: 3, stepDuringHold: false,
      crossPenalty: 0, repeatPenalty: 0, approachBeats: 2.8,
    },
    {
      id: 'normal', name: 'NORMAL', color: '#ffd23c', layout: FD.LAYOUTS['3x2'], win: 1.15,
      minGapSec: 0.22, grid: 2, drumGrid: 4, simple: false, cross: false, near: true,
      jumps: 0.5, holdMinBeats: 2, stepDuringHold: true,
      crossPenalty: 0, repeatPenalty: 0.9, approachBeats: 2.4,
    },
    {
      id: 'difficile', name: 'DIFFICILE', color: '#ff4d6d', layout: FD.LAYOUTS['3x3'], win: 1,
      minGapSec: 0.1, grid: 1, drumGrid: 2, simple: false, cross: true, near: false,
      jumps: 1, holdMinBeats: 1.5, stepDuringHold: true,
      crossPenalty: 1.6, repeatPenalty: 1.2, approachBeats: 2.1,
    },
  ];
  FD.DIFFS.forEach((d) => (d.tiles = d.layout.sym.map((_, i) => i)));

  // tuiles de départ : index à gauche, majeur à droite, sur la rangée du milieu (ou du bas)
  FD.startTiles = function (lay) {
    const r = lay.rows === 3 ? 1 : lay.rows - 1;
    return { L: r * lay.cols, R: r * lay.cols + lay.cols - 1 };
  };

  let COLS = 3;
  const row = (t) => Math.floor(t / COLS);
  const col = (t) => t % COLS;
  const dist = (a, b) => Math.max(Math.abs(row(a) - row(b)), Math.abs(col(a) - col(b)));

  /* Sans croisement : l'index (L) reste strictement à gauche du majeur (R). */
  function legal(foot, t, st, cfg) {
    if (cfg.cross) return true;
    const oc = col(st.pos[foot === 'L' ? 'R' : 'L']);
    return foot === 'L' ? col(t) < oc : col(t) > oc;
  }

  function chooseTile(foot, st, cfg, dir, fast, rng, forbid) {
    const other = foot === 'L' ? 'R' : 'L';
    const cur = st.pos[foot];
    if (cfg.simple) {
      // motif lisible : le doigt reste dans sa colonne, monte quand la mélodie monte,
      // descend quand elle descend, retape la même dalle sinon
      const c = foot === 'L' ? 0 : COLS - 1;
      let r = row(cur);
      if (dir > 0) r = Math.max(0, r - 1);
      else if (dir < 0) r = Math.min(cfg.layout.rows - 1, r + 1);
      return r * COLS + c;
    }
    const oc = col(st.pos[other]);
    let best = -1, bestSc = -1e9;
    for (const t of cfg.tiles) {
      if (t === st.pos[other] || t === forbid) continue;
      if (!legal(foot, t, st, cfg)) continue;
      const d = dist(t, cur);
      if (cfg.near && d > 1) continue;
      let sc = rng() * 1.3;
      if (d === 0) sc -= cfg.repeatPenalty;
      else if (d === 1) sc += 1;
      else sc -= (d - 1) * (fast ? 3 : 1.2);
      if (cfg.cross) {
        if (foot === 'L' && col(t) > oc) sc -= cfg.crossPenalty;
        if (foot === 'R' && col(t) < oc) sc -= cfg.crossPenalty;
      }
      if (COLS > 2 && foot === 'L' && col(t) === COLS - 1) sc -= 1;
      if (COLS > 2 && foot === 'R' && col(t) === 0) sc -= 1;
      // contour mélodique
      if (dir > 0) sc += (row(cur) - row(t)) * 0.9;
      else if (dir < 0) sc += (row(t) - row(cur)) * 0.9;
      if (sc > bestSc) { bestSc = sc; best = t; }
    }
    return best >= 0 ? best : cur;
  }

  function chooseJump(st, cfg, rng) {
    let best = null, bestSc = -1e9;
    for (const a of cfg.tiles) for (const b of cfg.tiles) {
      if (a === b) continue;
      if (col(a) > col(b)) continue;
      if (col(a) === col(b) && (!cfg.cross || rng() < 0.5)) continue;
      let sc = rng() * 1.5 - dist(a, st.pos.L) * 0.8 - dist(b, st.pos.R) * 0.8;
      if (a === st.pos.L && b === st.pos.R) sc -= 2;
      if (dist(a, b) === 2) sc += 0.6; // grand écart = sauts lisibles
      if (sc > bestSc) { bestSc = sc; best = [a, b]; }
    }
    return best;
  }

  FD.generateChart = function (comp, cfg) {
    const rng = FD.mulberry32(FD.hashStr(comp.song.id + '/' + cfg.id + '/' + cfg.layout.id));
    COLS = cfg.layout.cols;
    const step = comp.step;
    const total = comp.totalSteps;
    const minGap = Math.max(cfg.grid, Math.ceil(Math.max(1, cfg.minGapSec / step) / cfg.grid - 1e-9) * cfg.grid);
    const holdMin = Math.round(cfg.holdMinBeats * 4);

    const cand = new Map();
    const get = (s) => { let c = cand.get(s); if (!c) cand.set(s, (c = {})); return c; };
    const sounding = new Uint8Array(total + 1);
    for (const n of comp.melody) {
      get(n.step).mel = n;
      for (let k = n.step; k < Math.min(total, n.step + n.len); k++) sounding[k] = 1;
    }
    for (const d of comp.drums) {
      if (d.type === 'k') get(d.step).kick = true;
      else if (d.type === 's') get(d.step).snare = true;
      else if (d.type === 'c') get(d.step).crash = true;
    }
    const steps = [...cand.keys()].sort((a, b) => a - b);
    const lastStep = steps[steps.length - 1];

    const st = { pos: FD.startTiles(cfg.layout), last: 'R', lastStep: -1e9, hold: null, lastMidi: null };
    const notes = [];

    for (const s of steps) {
      if (s < 16) continue; // laisse une mesure d'élan
      if (s % cfg.grid) continue;
      const c = cand.get(s);
      const drumOnly = !c.mel;
      if (drumOnly) {
        if (!(c.kick || c.snare || c.crash)) continue;
        if (sounding[s] && !c.crash) continue;
        if (s % cfg.drumGrid) continue;
      }
      if (s - st.lastStep < minGap) continue;
      if (st.hold && s <= st.hold.endStep && !cfg.stepDuringHold) continue;
      if (st.hold && s > st.hold.endStep) st.hold = null;

      const t = s * step;
      const fast = (s - st.lastStep) * step < 0.26;
      let dir = 0;
      if (c.mel) {
        if (st.lastMidi != null) dir = Math.sign(c.mel.midi - st.lastMidi);
        st.lastMidi = c.mel.midi;
      } else {
        dir = cfg.simple ? ((s / cfg.grid) % 2 ? 1 : -1) : rng() < 0.5 ? -1 : 1;
      }

      const isLast = s === lastStep;
      const wantJump = cfg.jumps > 0 && !st.hold && !fast && (
        c.crash || isLast ||
        (cfg.jumps >= 1 && s % 16 === 0 && c.mel && c.mel.len >= 4 && rng() < 0.4)
      );

      if (wantJump) {
        const [a, b] = chooseJump(st, cfg, rng);
        notes.push({ t, step: s, tile: a, foot: 'L', holdEnd: 0, jump: true });
        notes.push({ t, step: s, tile: b, foot: 'R', holdEnd: 0, jump: true });
        st.pos.L = a; st.pos.R = b;
        st.last = rng() < 0.5 ? 'L' : 'R';
        st.lastStep = s;
        continue;
      }

      let foot = st.last === 'L' ? 'R' : 'L';
      if (st.hold) foot = st.hold.foot === 'L' ? 'R' : 'L';
      const tile = chooseTile(foot, st, cfg, dir, fast, rng, st.hold ? st.hold.tile : -1);

      let holdEnd = 0;
      if (!st.hold && c.mel && c.mel.len >= holdMin && rng() < 0.75) {
        const endStep = s + c.mel.len - 1;
        holdEnd = endStep * step;
        st.hold = { tile, foot, endStep };
      }
      notes.push({ t, step: s, tile, foot, holdEnd, jump: false });
      st.pos[foot] = tile;
      st.last = foot;
      st.lastStep = s;
    }

    // statistiques & niveau (1..10 "pieds")
    const n = notes.length;
    const t0 = n ? notes[0].t : 0;
    const t1 = n ? notes[n - 1].t : 1;
    const nps = n / Math.max(1, t1 - t0);
    const holds = notes.filter((x) => x.holdEnd).length;
    const jumps = notes.filter((x) => x.jump).length / 2;
    const rating = FD.clamp(Math.round(nps * 1.9 + (jumps / Math.max(1, n)) * 6 + (cfg.tiles.length > 6 ? 1 : 0)), 1, 10);
    const lastEnd = n ? Math.max(...notes.map((x) => x.holdEnd || x.t)) : 0;
    return { notes, holds, jumps, nps, rating, firstT: t0, lastEnd, tiles: cfg.tiles, layout: cfg.layout };
  };
})();
