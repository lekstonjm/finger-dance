/* Finger Dance — génération des pas à partir de la musique.
 * Le générateur simule deux "jambes" (index = gauche, majeur = droite) :
 * elles alternent, restent de leur côté, et suivent le contour de la mélodie
 * (la mélodie monte -> on avance vers le haut de la piste).
 * Dalles : 0 1 2 / 3 4 5 / 6 7 8
 */
(function () {
  const FD = window.FD;

  FD.DIFFS = [
    {
      id: 'facile', name: 'FACILE', color: '#5dff8a',
      minGapSec: 0.38, grid: 4, drumGrid: 8, tiles: [1, 3, 5, 7],
      jumps: 0, holdMinBeats: 2.5, stepDuringHold: false,
      crossPenalty: 4, repeatPenalty: 0.6, approachBeats: 2.6,
    },
    {
      id: 'normal', name: 'NORMAL', color: '#ffd23c',
      minGapSec: 0.2, grid: 2, drumGrid: 4, tiles: [1, 3, 4, 5, 7],
      jumps: 0.5, holdMinBeats: 2, stepDuringHold: true,
      crossPenalty: 3, repeatPenalty: 0.9, approachBeats: 2.3,
    },
    {
      id: 'difficile', name: 'DIFFICILE', color: '#ff4d6d',
      minGapSec: 0.1, grid: 1, drumGrid: 2, tiles: [0, 1, 2, 3, 4, 5, 6, 7, 8],
      jumps: 1, holdMinBeats: 1.5, stepDuringHold: true,
      crossPenalty: 1.6, repeatPenalty: 1.2, approachBeats: 2.1,
    },
  ];

  const row = (t) => Math.floor(t / 3);
  const col = (t) => t % 3;
  const dist = (a, b) => Math.max(Math.abs(row(a) - row(b)), Math.abs(col(a) - col(b)));

  function chooseTile(foot, st, cfg, dir, fast, rng, forbid) {
    const other = foot === 'L' ? 'R' : 'L';
    const cur = st.pos[foot];
    const oc = col(st.pos[other]);
    let best = cfg.tiles[0], bestSc = -1e9;
    for (const t of cfg.tiles) {
      if (t === st.pos[other] || t === forbid) continue;
      let sc = rng() * 1.3;
      const d = dist(t, cur);
      if (d === 0) sc -= cfg.repeatPenalty;
      else if (d === 1) sc += 1;
      else sc -= (d - 1) * (fast ? 3 : 1.2);
      // chaque jambe reste de son côté (évite les croisements)
      if (foot === 'L' && col(t) > oc) sc -= cfg.crossPenalty;
      if (foot === 'R' && col(t) < oc) sc -= cfg.crossPenalty;
      if (foot === 'L' && col(t) === 2) sc -= 1;
      if (foot === 'R' && col(t) === 0) sc -= 1;
      // contour mélodique
      if (dir > 0) sc += (row(cur) - row(t)) * 0.9;
      else if (dir < 0) sc += (row(t) - row(cur)) * 0.9;
      if (sc > bestSc) { bestSc = sc; best = t; }
    }
    return best;
  }

  function chooseJump(st, cfg, rng) {
    let best = null, bestSc = -1e9;
    for (const a of cfg.tiles) for (const b of cfg.tiles) {
      if (a === b) continue;
      if (col(a) > col(b)) continue;
      if (col(a) === col(b) && rng() < 0.5) continue;
      let sc = rng() * 1.5 - dist(a, st.pos.L) * 0.8 - dist(b, st.pos.R) * 0.8;
      if (a === st.pos.L && b === st.pos.R) sc -= 2;
      if (dist(a, b) === 2) sc += 0.6; // grand écart = sauts lisibles
      if (sc > bestSc) { bestSc = sc; best = [a, b]; }
    }
    return best;
  }

  FD.generateChart = function (comp, cfg) {
    const rng = FD.mulberry32(FD.hashStr(comp.song.id + '/' + cfg.id));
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

    const st = { pos: { L: 3, R: 5 }, last: 'R', lastStep: -1e9, hold: null, lastMidi: null };
    if (!cfg.tiles.includes(3)) st.pos = { L: 3, R: 5 };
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
        dir = rng() < 0.5 ? -1 : 1;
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
    const rating = FD.clamp(Math.round(nps * 1.9 + (jumps / Math.max(1, n)) * 6 + (cfg.tiles.length > 5 ? 1 : 0)), 1, 10);
    const lastEnd = n ? Math.max(...notes.map((x) => x.holdEnd || x.t)) : 0;
    return { notes, holds, jumps, nps, rating, firstT: t0, lastEnd, tiles: cfg.tiles };
  };
})();
