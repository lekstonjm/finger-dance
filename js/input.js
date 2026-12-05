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
      const opt = { passive: false };
      el.addEventListener('pointerdown', (e) => this.down(e), opt);
      el.addEventListener('pointermove', (e) => this.move(e), opt);
      el.addEventListener('pointerup', (e) => this.up(e), opt);
      el.addEventListener('pointercancel', (e) => this.up(e), opt);
      el.addEventListener('contextmenu', (e) => e.preventDefault());
      window.addEventListener('keydown', (e) => this.keydown(e));
      window.addEventListener('keyup', (e) => this.keyup(e));
      window.addEventListener('blur', () => { this.keys.clear(); this.ptrs.clear(); this.app.onPointerChange(); });
    }

    tileAt(x, y, prev) {
      const g = this.app.renderer.geom;
      const cell = g.ts + g.gap;
      const ox = g.x + g.border - g.gap / 2, oy = g.y + g.border - g.gap / 2;
      const ix = x - ox, iy = y - oy;
      // hystérésis : on ne quitte une dalle qu'en s'enfonçant franchement dans la voisine
      if (prev >= 0) {
        const pr = Math.floor(prev / 3), pc = prev % 3;
        const lx = ix - pc * cell, ly = iy - pr * cell, m = cell * 0.12;
        if (lx > -m && lx < cell + m && ly > -m && ly < cell + m) return prev;
      }
      let c = Math.floor(ix / cell), r = Math.floor(iy / cell);
      if (c < 0 || c > 2 || r < 0 || r > 2) {
        const m = cell * 0.3;
        if (ix < -m || ix > 3 * cell + m || iy < -m || iy > 3 * cell + m) return -1;
        c = FD.clamp(c, 0, 2);
        r = FD.clamp(r, 0, 2);
      }
      return r * 3 + c;
    }

    down(e) {
      e.preventDefault();
      this.mode = e.pointerType === 'mouse' ? 'mouse' : 'touch';
      try { this.el.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      const t = this.tileAt(e.clientX, e.clientY, -1);
      this.ptrs.set(e.pointerId, { tile: t });
      if (t >= 0) this.app.onStep(t, e.timeStamp);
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
          if (t >= 0) this.app.onStep(t, ce.timeStamp || e.timeStamp);
        }
      }
      if (changed) this.app.onPointerChange();
    }

    up(e) {
      if (!this.ptrs.has(e.pointerId)) return;
      this.ptrs.delete(e.pointerId);
      this.app.onPointerChange();
    }

    keydown(e) {
      const t = KEYMAP[e.code];
      if (t === undefined) return;
      if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      e.preventDefault();
      if (e.repeat) return;
      this.mode = 'keyboard';
      this.keys.set(e.code, t);
      this.app.onStep(t, e.timeStamp);
      this.app.onPointerChange();
    }

    keyup(e) {
      if (this.keys.delete(e.code)) this.app.onPointerChange();
    }

    occupied(tile) {
      for (const p of this.ptrs.values()) if (p.tile === tile) return true;
      for (const t of this.keys.values()) if (t === tile) return true;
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
      for (const t of this.keys.values()) s.add(t);
      return s;
    }
  }
  FD.Input = Input;
})();
