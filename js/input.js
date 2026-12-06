/* Finger Dance — entrées : multi-touch (2 doigts = 2 jambes), souris, clavier */
(function () {
  const FD = window.FD;

  // event.code = position physique : fonctionne en AZERTY (A Z E / Q S D / W X C) comme en QWERTY
  const KEYMAP = {
    KeyQ: 0, KeyW: 1, KeyE: 2, KeyA: 3, KeyS: 4, KeyD: 5, KeyZ: 6, KeyX: 7, KeyC: 8,
    Numpad7: 0, Numpad8: 1, Numpad9: 2, Numpad4: 3, Numpad5: 4, Numpad6: 5, Numpad1: 6, Numpad2: 7, Numpad3: 8,
    ArrowUp: 1, ArrowLeft: 3, ArrowRight: 5, ArrowDown: 7,
  };

  class Input {
    constructor(el, app) {
      this.el = el;
      this.app = app;
      this.ptrs = new Map();
      this.keys = new Map();
      this.mode = 'touch';
      this.feet = { L: { tile: -1, down: false, t: 0 }, R: { tile: -1, down: false, t: 0 } };
      this.lastKeyFoot = 'R';
      const opt = { passive: false };
      el.addEventListener('pointerdown', (e) => this.down(e), opt);
      el.addEventListener('pointermove', (e) => this.move(e), opt);
      el.addEventListener('pointerup', (e) => this.up(e), opt);
      el.addEventListener('pointercancel', (e) => this.up(e), opt);
      el.addEventListener('contextmenu', (e) => e.preventDefault());
      window.addEventListener('keydown', (e) => this.keydown(e));
      window.addEventListener('keyup', (e) => this.keyup(e));
      window.addEventListener('blur', () => {
        this.keys.clear();
        this.ptrs.clear();
        this.feet.L.down = this.feet.R.down = false;
        this.app.onPointerChange();
      });
    }

    tileAt(x, y, prev) {
      const g = this.app.renderer.geom;
      const { cols, rows } = g;
      const cell = g.ts + g.gap;
      const ox = g.x + g.border - g.gap / 2, oy = g.y + g.border - g.gap / 2;
      const ix = x - ox, iy = y - oy;
      // hystérésis : on ne quitte une dalle qu'en s'enfonçant franchement dans la voisine
      if (prev >= 0 && prev < g.n) {
        const pr = Math.floor(prev / cols), pc = prev % cols;
        const lx = ix - pc * cell, ly = iy - pr * cell, m = cell * 0.14;
        if (lx > -m && lx < cell + m && ly > -m && ly < cell + m) return prev;
      }
      let c = Math.floor(ix / cell), r = Math.floor(iy / cell);
      if (c < 0 || c >= cols || r < 0 || r >= rows) {
        // tolérance hors du plateau : un doigt qui déborde compte pour la dalle du bord
        const m = cell * 0.35;
        if (ix < -m || ix > cols * cell + m || iy < -m || iy > rows * cell + m) return -1;
        c = FD.clamp(c, 0, cols - 1);
        r = FD.clamp(r, 0, rows - 1);
      }
      return r * cols + c;
    }

    /* Le doigt le plus à gauche est l'index (jambe gauche), l'autre le majeur. */
    footFor(e) {
      const used = new Set([...this.ptrs.values()].map((p) => p.foot));
      if (used.has('L') && !used.has('R')) return 'R';
      if (used.has('R') && !used.has('L')) return 'L';
      const g = this.app.renderer.geom;
      return e.clientX < g.cx ? 'L' : 'R';
    }

    setFoot(foot, tile, down) {
      const f = this.feet[foot];
      if (tile >= 0) f.tile = tile;
      f.down = down;
      f.t = performance.now();
    }

    down(e) {
      e.preventDefault();
      this.mode = e.pointerType === 'mouse' ? 'mouse' : 'touch';
      try { this.el.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      const t = this.tileAt(e.clientX, e.clientY, -1);
      const foot = this.footFor(e);
      this.ptrs.set(e.pointerId, { tile: t, foot });
      this.setFoot(foot, t, t >= 0);
      if (t >= 0) this.app.onStep(t, e.timeStamp, foot);
      this.app.onPointerChange();
    }

    move(e) {
      const p = this.ptrs.get(e.pointerId);
      if (!p) return;
      e.preventDefault();
      let list = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
      if (!list || !list.length) list = [e];
      let changed = false;
      for (const ce of list) {
        const t = this.tileAt(ce.clientX, ce.clientY, p.tile);
        if (t !== p.tile) {
          p.tile = t;
          changed = true;
          this.setFoot(p.foot, t, t >= 0);
          if (t >= 0) this.app.onStep(t, ce.timeStamp || e.timeStamp, p.foot);
        }
      }
      if (changed) this.app.onPointerChange();
    }

    up(e) {
      const p = this.ptrs.get(e.pointerId);
      if (!p) return;
      this.ptrs.delete(e.pointerId);
      this.setFoot(p.foot, -1, false);
      this.app.onPointerChange();
    }

    keydown(e) {
      const k3 = KEYMAP[e.code];
      if (k3 === undefined) return;
      const t = this.mapKey(k3, e.code);
      if (t < 0) return;
      if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      e.preventDefault();
      if (e.repeat) return;
      if (t >= this.app.renderer.geom.n) return;
      this.mode = 'keyboard';
      const foot = (this.lastKeyFoot = this.lastKeyFoot === 'L' ? 'R' : 'L');
      this.keys.set(e.code, { tile: t, foot });
      this.setFoot(foot, t, true);
      this.app.onStep(t, e.timeStamp, foot);
      this.app.onPointerChange();
    }

    /* Les touches décrivent une grille 3x3 ; on les projette sur la piste courante. */
    mapKey(k3, code) {
      const g = this.app.renderer.geom;
      const lay = this.app.renderer.lay;
      const ARROW = { ArrowUp: 0, ArrowRight: 90, ArrowDown: 180, ArrowLeft: 270 };
      if (code in ARROW) return lay.sym.indexOf(ARROW[code]);
      let r = Math.floor(k3 / 3), c = k3 % 3;
      if (g.cols === 2) {
        if (c === 1) return -1;
        c = c ? 1 : 0;
      }
      if (g.rows === 2) {
        if (g.cols === 2) { if (r === 1) return -1; r = r ? 1 : 0; }
        else r = r ? 1 : 0;
      }
      return r * g.cols + c;
    }

    keyup(e) {
      const k = this.keys.get(e.code);
      if (!k) return;
      this.keys.delete(e.code);
      if (this.feet[k.foot].tile === k.tile) this.setFoot(k.foot, -1, false);
      this.app.onPointerChange();
    }

    occupied(tile) {
      for (const p of this.ptrs.values()) if (p.tile === tile) return true;
      for (const k of this.keys.values()) if (k.tile === tile) return true;
      return false;
    }

    onGridCount() {
      let n = 0;
      for (const p of this.ptrs.values()) if (p.tile >= 0) n++;
      return n + this.keys.size;
    }

    pressedTiles() {
      const s = new Set();
      for (const p of this.ptrs.values()) if (p.tile >= 0) s.add(p.tile);
      for (const k of this.keys.values()) s.add(k.tile);
      return s;
    }
  }
  FD.Input = Input;
})();
