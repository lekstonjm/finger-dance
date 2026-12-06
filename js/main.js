/* Finger Dance — boucle de jeu, écrans et jugement */
(function () {
  const FD = window.FD;
  const { clamp } = FD;
  const $ = (id) => document.getElementById(id);

  const WIN = [
    { id: 'parfait', w: 0.045, label: 'PARFAIT', val: 1, life: 0.02, combo: true, ck: 'W', power: 1 },
    { id: 'genial', w: 0.09, label: 'GÉNIAL', val: 0.85, life: 0.015, combo: true, ck: 'G', power: 0.75 },
    { id: 'bien', w: 0.135, label: 'BIEN', val: 0.5, life: 0.004, combo: true, ck: 'V', power: 0.45 },
    { id: 'bof', w: 0.18, label: 'BOF', val: 0.2, life: -0.03, combo: false, ck: 'B', power: 0.2 },
  ];
  const WMAX = 0.18;
  const LEAD_IN = 2.4;
  const DEFAULTS = { offset: 0, speed: 1, volume: 0.8, balance: true, nofail: false, clap: false };
  const HAS_TOUCH = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (_) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* ignore */ } },
  };

  const App = {
    init() {
      this.settings = Object.assign({}, DEFAULTS, store.get('fd:settings', {}));
      this.synth = new FD.Synth();
      this.player = new FD.Player(this.synth);
      this.preview = new FD.Player(this.synth);
      this.renderer = new FD.Renderer($('stage'));
      this.input = new FD.Input($('stage'), this);
      this.fallT = -1e9;
      this.dancer = new FD.Dancer($('scene'));
      this.renderer.onLayout = () => this.dancer.resize();
      this.dancer.resize();
      this.lights = Array.from({ length: 9 }, () => []);
      this.state = 'title';
      this.songIdx = store.get('fd:song', 0) % FD.SONGS.length;
      this.diffIdx = store.get('fd:diff', 0) % FD.DIFFS.length;
      this.compiled = FD.SONGS.map((s) => FD.compileSong(s));
      this.charts = this.compiled.map((c) => FD.DIFFS.map((d) => FD.generateChart(c, d)));
      this.hudCache = {};
      this.demo = /[?&]demo/.test(location.search);
      this.bindUI();
      this.buildSelect();
      window.addEventListener('resize', () => {
        clearTimeout(this._rz);
        this._rz = setTimeout(() => this.renderer.resize(), 160);
      });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden && this.state === 'playing') this.pause();
      });
      requestAnimationFrame((t) => this.frame(t));
    },

    show(...ids) {
      document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', ids.includes(s.id)));
    },

    /* ---------------- UI ---------------- */
    bindUI() {
      const click = (id, fn) => $(id).addEventListener('click', fn);
      click('btn-start', () => {
        this.synth.init();
        this.synth.setVolume(this.settings.volume);
        this.synth.sfx('select');
        try { if (HAS_TOUCH && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {}); } catch (_) { /* ignore */ }
        this.goSelect();
      });
      click('btn-go', () => this.startGame());
      click('btn-settings', () => { this.synth.sfx('move'); this.state = 'settings'; this.show('scr-settings'); });
      click('btn-settings-back', () => { this.synth.sfx('back'); this.goSelect(true); });
      click('btn-pause', () => this.pause());
      click('btn-resume', () => this.resume());
      click('btn-retry', () => this.retry());
      click('btn-quit', () => this.quit());
      click('btn-res-retry', () => this.retry());
      click('btn-res-menu', () => this.quit());
      click('btn-ready-go', () => { if (this.state === 'ready') this.beginPlay(); });

      const s = this.settings;
      const bindRange = (id, key, fmt) => {
        const el = $('s-' + id), out = $('o-' + id);
        el.value = s[key];
        out.textContent = fmt(s[key]);
        el.addEventListener('input', () => {
          s[key] = parseFloat(el.value);
          out.textContent = fmt(s[key]);
          if (key === 'volume') this.synth.setVolume(s.volume);
          store.set('fd:settings', s);
        });
      };
      bindRange('offset', 'offset', (v) => (v > 0 ? '+' : '') + v + ' ms');
      bindRange('speed', 'speed', (v) => '×' + v.toFixed(1));
      bindRange('volume', 'volume', (v) => Math.round(v * 100) + ' %');
      for (const k of ['balance', 'nofail', 'clap']) {
        const el = $('s-' + k);
        el.checked = s[k];
        el.addEventListener('change', () => { s[k] = el.checked; store.set('fd:settings', s); });
      }

      window.addEventListener('keydown', (e) => {
        if (e.code === 'Escape') {
          if (this.state === 'playing') this.pause();
          else if (this.state === 'paused') this.resume();
        }
        if ((e.code === 'Space' || e.code === 'Enter') && this.state === 'ready') {
          e.preventDefault();
          this.input.mode = 'keyboard';
          this.beginPlay();
        }
      });

      $('ready-text').innerHTML = HAS_TOUCH
        ? 'Pose l’<b class="cL">INDEX</b> sur ◀<br>et le <b class="cR">MAJEUR</b> sur ▶'
        : 'Appuie sur <b>ESPACE</b> pour danser';
    },

    buildSelect() {
      const list = $('songs');
      list.innerHTML = '';
      FD.SONGS.forEach((song, i) => {
        const b = document.createElement('button');
        b.className = 'song';
        b.style.setProperty('--c', song.color);
        const dur = this.compiled[i].duration;
        b.innerHTML = `<span class="s-title">${song.title}</span>
          <span class="s-meta">${song.bpm} BPM · ${Math.floor(dur / 60)}:${String(Math.round(dur % 60)).padStart(2, '0')}</span>`;
        b.addEventListener('click', () => {
          if (this.songIdx === i) return;
          this.songIdx = i;
          store.set('fd:song', i);
          this.synth.sfx('move');
          this.refreshSelect();
          this.startPreview();
        });
        list.appendChild(b);
      });
      const dl = $('diffs');
      dl.innerHTML = '';
      FD.DIFFS.forEach((d, j) => {
        const b = document.createElement('button');
        b.className = 'diff';
        b.style.setProperty('--c', d.color);
        b.innerHTML = `<span class="d-name">${d.name}</span><span class="feet"></span><span class="best"></span>`;
        b.addEventListener('click', () => {
          this.diffIdx = j;
          store.set('fd:diff', j);
          this.synth.sfx('move');
          this.refreshSelect();
        });
        dl.appendChild(b);
      });
      this.refreshSelect();
    },

    refreshSelect() {
      this.renderer.setLayout(FD.DIFFS[this.diffIdx].layout);
      [...$('songs').children].forEach((b, i) => b.classList.toggle('sel', i === this.songIdx));
      const song = FD.SONGS[this.songIdx];
      [...$('diffs').children].forEach((b, j) => {
        b.classList.toggle('sel', j === this.diffIdx);
        const ch = this.charts[this.songIdx][j];
        let feet = '';
        for (let k = 1; k <= 10; k++) feet += `<i class="${k <= ch.rating ? 'on' : ''}"></i>`;
        b.querySelector('.feet').innerHTML = feet;
        const best = store.get(`fd:best:${song.id}:${FD.DIFFS[j].id}`, null);
        b.querySelector('.best').textContent = best ? best.grade : '—';
      });
      const ch = this.charts[this.songIdx][this.diffIdx];
      $('chart-info').textContent = `Piste ${ch.layout.cols}×${ch.layout.rows} · ${ch.notes.length} pas · ${ch.jumps} sauts · ${ch.holds} tenus`;
    },

    goSelect(keepPreview) {
      this.state = 'select';
      this.show('scr-select');
      this.refreshSelect();
      if (!keepPreview || !this.preview.playing) this.startPreview();
    },

    startPreview() {
      if (!this.synth.ctx) return;
      const comp = this.compiled[this.songIdx];
      const sec = comp.sections.find((s) => s.name === comp.song.preview) || comp.sections[1];
      const idx = this.songIdx;
      this.preview.start(comp, sec.t, 0.12, {
        fadeIn: 0.5,
        stopAfter: 16 * 16 * comp.step,
        onEnd: () => setTimeout(() => {
          if (this.state === 'select' && this.songIdx === idx && !this.preview.playing) this.startPreview();
        }, 900),
      });
    },

    /* ---------------- partie ---------------- */
    startGame() {
      this.synth.init();
      this.preview.stop(0.25);
      this.player.stop(0.05);
      const comp = this.compiled[this.songIdx];
      const diff = FD.DIFFS[this.diffIdx];
      const chart = this.charts[this.songIdx][this.diffIdx];
      const notes = chart.notes.map((n) => Object.assign({}, n, { judged: null }));
      const units = notes.length + chart.holds;
      this.renderer.setLayout(chart.layout);
      const st0 = FD.startTiles(chart.layout);
      this.demoFeet = { L: { tile: st0.L, down: true }, R: { tile: st0.R, down: true } };
      this.g = {
        comp, diff, chart, notes, units, win: diff.win || 1,
        unitVal: 1e6 / Math.max(1, units),
        scan: 0, holds: [], score: 0, combo: 0, maxCombo: 0, life: 0.5,
        counts: { parfait: 0, genial: 0, bien: 0, bof: 0, rate: 0, ok: 0, ng: 0 },
        approach: (diff.approachBeats * 60) / comp.bpm / this.settings.speed,
        beatDur: 60 / comp.bpm,
        offSince: null, fell: false, grace: -1e9, failed: false,
        errSum: 0, errN: 0, falls: 0, everOn: false,
      };
      this._lastNow = null;
      this.hudCache = {};
      $('hud-title').textContent = `${comp.song.title} · ${diff.name}`;
      $('judge').className = 'judge';
      $('judge').textContent = '';
      $('combo').textContent = '';
      $('countdown').textContent = '';
      this.state = 'ready';
      this.show('hud');
      $('ready').classList.add('show');
      this.synth.sfx('select');
    },

    beginPlay() {
      const g = this.g;
      this.state = 'playing';
      $('ready').classList.remove('show');
      let events = g.comp.events;
      if (this.settings.clap) {
        const ts = [...new Set(g.notes.map((n) => n.t))];
        events = events.concat(ts.map((t) => ({ t, ch: 'drum', type: 'x' }))).sort((a, b) => a.t - b.t);
      }
      this.player.start(g.comp, 0, LEAD_IN, { events });
      this.synth.sfx('go');
      this._lastNow = null;
    },

    songTime() {
      return this.player.songTime() - this.synth.latency() - this.settings.offset / 1000;
    },

    songTimeAtEvent(ts) {
      const lag = (performance.now() - ts) / 1000;
      return this.songTime() - (lag >= 0 && lag < 0.5 ? lag : 0);
    },

    onPointerChange() {
      if (this.state === 'ready') this.checkReady();
    },

    checkReady() {
      const need = this.input.mode === 'touch' ? 2 : 1;
      if (this.input.onGridCount() >= need) this.beginPlay();
    },

    onStep(tile, ts) {
      if (this.state === 'playing') {
        this.renderer.flash(tile, 'W', 0.35, 0.15);
        this.judgeStep(tile, this.songTimeAtEvent(ts));
      } else if (this.state === 'ready') {
        this.renderer.flash(tile, 'W', 0.5, 0.2);
        this.checkReady();
      } else if (this.state !== 'paused') {
        const ck = Math.random() < 0.5 ? 'L' : 'R';
        this.renderer.flash(tile, ck, 0.9, 0.35);
        this.renderer.burst(tile, ck, 0.3);
      }
    },

    judgeStep(tile, t) {
      const g = this.g, N = g.notes;
      for (let i = g.scan; i < N.length; i++) {
        const n = N[i];
        if (n.t - t > WMAX * g.win) break;
        if (n.judged || n.tile !== tile) continue;
        const dt = t - n.t;
        if (dt > WMAX * g.win) continue;
        const w = WIN.find((x) => Math.abs(dt) <= x.w * g.win);
        this.applyJudge(n, w, dt);
        return;
      }
    },

    applyJudge(n, w, dt) {
      const g = this.g;
      n.judged = w.id;
      g.counts[w.id]++;
      g.score += g.unitVal * w.val;
      if (w.combo) { g.combo++; g.maxCombo = Math.max(g.maxCombo, g.combo); } else g.combo = 0;
      g.errSum += dt; g.errN++;
      this.addLife(w.life);
      this.renderer.flash(n.tile, n.foot, 1.0, 0.3);
      if (w.id === 'parfait') this.renderer.flash(n.tile, 'W', 0.5, 0.12);
      this.renderer.burst(n.tile, w.id === 'parfait' ? n.foot : w.ck, w.power);
      this.showJudge(w.label, w.id, w.id === 'parfait' ? '' : dt < 0 ? 'TÔT' : 'TARD');
      if (n.holdEnd) this.g.holds.push({ n, off: 0 });
      if (this.demo) this.demoFeet[n.foot] = { tile: n.tile, down: true };
    },

    miss(n) {
      const g = this.g;
      n.judged = 'rate';
      g.counts.rate++;
      if (n.holdEnd) g.counts.ng++;
      g.combo = 0;
      this.addLife(-0.08);
      this.renderer.flash(n.tile, 'X', 0.55, 0.3);
      this.showJudge('RATÉ', 'rate', '');
    },

    holdDone(h, ok) {
      const g = this.g, n = h.n;
      if (ok) {
        g.counts.ok++;
        g.score += g.unitVal;
        this.renderer.flash(n.tile, n.foot, 1, 0.35);
        this.renderer.burst(n.tile, 'G', 0.8);
        this.showJudge('TENU !', 'ok', '');
      } else {
        g.counts.ng++;
        g.combo = 0;
        this.addLife(-0.06);
        this.renderer.flash(n.tile, 'X', 0.5, 0.3);
        this.showJudge('LÂCHÉ', 'ng', '');
      }
    },

    fall() {
      const g = this.g;
      g.falls++;
      g.combo = 0;
      this.addLife(-0.1);
      this.synth.sfx('fall');
      for (let i = 0; i < this.renderer.geom.n; i++) this.renderer.flash(i, 'X', 0.7, 0.4);
      this.fallT = performance.now();
      this.showJudge('CHUTE !', 'fall', 'garde un doigt au sol');
      const st = $('stage');
      st.classList.remove('shake');
      void st.offsetWidth;
      st.classList.add('shake');
    },

    addLife(d) {
      const g = this.g;
      g.life = clamp(g.life + d, 0, 1);
      if (g.life <= 0 && !this.settings.nofail) g.failed = true;
    },

    update(now, dt) {
      const g = this.g, N = g.notes;
      for (let i = g.scan; i < N.length; i++) {
        const n = N[i];
        if (n.t > now - WMAX * g.win) break;
        if (!n.judged) this.miss(n);
      }
      if (this.demo) {
        for (let i = g.scan; i < N.length && N[i].t <= now; i++) if (!N[i].judged) this.applyJudge(N[i], WIN[0], 0);
      }
      while (g.scan < N.length && N[g.scan].judged && N[g.scan].t < now - WMAX * g.win) g.scan++;

      g.holds = g.holds.filter((h) => {
        if (now >= h.n.holdEnd) { this.holdDone(h, true); return false; }
        if (this.demo || this.input.occupied(h.n.tile)) h.off = 0;
        else {
          h.off += dt;
          if (h.off > 0.22) { this.holdDone(h, false); return false; }
        }
        return true;
      });

      // Équilibre : un danseur ne lévite pas ! (tactile uniquement)
      if (this.settings.balance && this.input.mode === 'touch' && now > g.chart.firstT - 0.6 && now < g.chart.lastEnd && now > g.grace) {
        const on = this.input.onGridCount();
        if (on) g.everOn = true;
        if (on === 0 && g.everOn) {
          if (g.offSince == null) g.offSince = now;
          else if (!g.fell && now - g.offSince > 0.9) { g.fell = true; this.fall(); }
        } else { g.offSince = null; g.fell = false; }
      } else g.offSince = null;

      if (g.failed) this.finish(true);
      else if (now > g.comp.duration + 0.6 && !g.holds.length) this.finish(false);
    },

    finish(failed) {
      const g = this.g;
      this.state = 'results';
      this.player.stop(failed ? 0.5 : 2);
      this.synth.sfx(failed ? 'fail' : 'clear');
      const score = Math.round(g.score);
      let grade = 'D';
      if (failed) grade = 'E';
      else if (score >= 990000) grade = 'AAA';
      else if (score >= 950000) grade = 'AA';
      else if (score >= 900000) grade = 'A';
      else if (score >= 800000) grade = 'B';
      else if (score >= 700000) grade = 'C';
      const c = g.counts;
      const fc = !failed && c.rate === 0 && c.bof === 0 && c.ng === 0;
      const pfc = fc && c.genial === 0 && c.bien === 0;
      const key = `fd:best:${g.comp.song.id}:${g.diff.id}`;
      const best = store.get(key, null);
      const isBest = !failed && (!best || score > best.score);
      if (isBest) store.set(key, { score, grade });

      $('res-title').textContent = failed ? 'ÉCHEC…' : 'PISTE TERMINÉE !';
      $('res-song').textContent = `${g.comp.song.title} · ${g.diff.name}`;
      const ge = $('res-grade');
      ge.textContent = grade;
      ge.className = 'grade g-' + grade.toLowerCase();
      $('res-score').textContent = String(score).padStart(7, '0');
      $('res-badge').textContent = pfc ? '★ PARFAIT TOTAL ★' : fc ? '★ FULL COMBO ★' : isBest ? 'NOUVEAU RECORD !' : best ? `Record : ${String(best.score).padStart(7, '0')}` : '';
      const rows = [
        ['PARFAIT', c.parfait, 'parfait'], ['GÉNIAL', c.genial, 'genial'], ['BIEN', c.bien, 'bien'],
        ['BOF', c.bof, 'bof'], ['RATÉ', c.rate, 'rate'], ['TENUS', `${c.ok}/${g.chart.holds}`, 'ok'],
        ['COMBO MAX', g.maxCombo, ''], ['CHUTES', g.falls, 'fall'],
      ];
      $('res-table').innerHTML = rows.map(([a, b, cl]) => `<div class="r ${cl}"><span>${a}</span><b>${b}</b></div>`).join('');
      const avg = g.errN ? Math.round((g.errSum / g.errN) * 1000) : 0;
      $('res-timing').textContent = g.errN
        ? `Décalage moyen : ${avg > 0 ? '+' : ''}${avg} ms ${Math.abs(avg) < 15 ? '· pile dans le temps !' : avg > 0 ? '· tu es en retard' : '· tu es en avance'}`
        : '';
      setTimeout(() => {
        if (this.state === 'results') this.show('scr-results');
      }, failed ? 900 : 1400);
    },

    pause() {
      if (this.state !== 'playing') return;
      this.state = 'paused';
      this.synth.ctx.suspend();
      this.show('hud', 'scr-pause');
    },

    resume() {
      if (this.state !== 'paused') return;
      this.synth.ctx.resume();
      this.state = 'playing';
      this.show('hud');
      this.g.grace = this.songTime() + 2;
      this._lastNow = null;
    },

    retry() {
      this.player.stop(0.05);
      if (this.synth.ctx.state !== 'running') this.synth.ctx.resume();
      this.startGame();
    },

    quit() {
      this.player.stop(0.2);
      if (this.synth.ctx.state !== 'running') this.synth.ctx.resume();
      this.synth.sfx('back');
      this.goSelect();
    },

    showJudge(label, cls, sub) {
      const el = $('judge');
      el.innerHTML = label + (sub ? `<small>${sub}</small>` : '');
      el.className = 'judge ' + cls;
      void el.offsetWidth;
      el.classList.add('pop');
    },

    setHud(id, val, apply) {
      if (this.hudCache[id] === val) return;
      this.hudCache[id] = val;
      apply(val);
    },

    /* ---------------- rendu ---------------- */
    frame() {
      requestAnimationFrame((t) => this.frame(t));
      const pn = performance.now();
      const rdt = this._pn ? clamp((pn - this._pn) / 1000, 0, 0.1) : 0.016;
      this._pn = pn;
      const L = this.lights;
      for (const a of L) a.length = 0;
      const st = { lights: L, approaches: null, holds: null, active: null, pulse: 0, beat: 0 };
      const inGame = this.g && (this.state === 'playing' || this.state === 'paused' || this.state === 'ready');
      if (inGame) this.gameLights(st);
      else this.attractLights(st);
      for (const t of this.input.pressedTiles()) if (L[t]) L[t].push(['W', 0.3]);
      this.renderer.draw(st);
      this.drawScene(rdt, st, inGame);
    },

    drawScene(dt, st, inGame) {
      if (!this.dancer || !this.dancer.ok) return;
      // garde-fou : si l'appareil peine (< ~42 i/s), la scène ne se redessine qu'une image sur deux
      this._ema = this._ema == null ? dt : this._ema * 0.95 + dt * 0.05;
      this._acc = (this._acc || 0) + dt;
      this._skip = !this._skip;
      if (this._ema > 0.024 && this._skip) return;
      dt = this._acc;
      this._acc = 0;
      const n = this.renderer.geom.n;
      const tiles = this.sceneTiles || (this.sceneTiles = Array.from({ length: 9 }, () => [0, 0, 0]));
      for (let i = 0; i < 9; i++) {
        const t = tiles[i];
        t[0] = t[1] = t[2] = 0;
        if (i >= n) continue;
        for (const [ck, a] of st.lights[i]) {
          const c = FD.COLORS[ck], k = Math.min(1, a) / 255;
          t[0] += c[0] * k; t[1] += c[1] * k; t[2] += c[2] * k;
        }
      }
      let feet, liftable = false;
      if (inGame && this.demo) feet = this.demoFeet;
      else if (inGame) { feet = this.input.feet; liftable = this.input.mode === 'touch'; }
      else feet = this.virtualFeet(st.beat);
      this.dancer.render(this.state === 'paused' ? 0 : Math.min(dt, 0.1), {
        lay: this.renderer.lay, feet, liftable, beat: st.beat, pulse: st.pulse,
        fall: (performance.now() - this.fallT) / 1000, tiles,
      });
    },

    /* Pas automatiques du danseur dans les menus */
    virtualFeet(beat) {
      const lay = this.renderer.lay, b = Math.floor(beat);
      if (this._vfb !== b) {
        this._vfb = b;
        const st = FD.startTiles(lay);
        const vf = this._vf || (this._vf = { L: { tile: st.L, down: true }, R: { tile: st.R, down: true } });
        const foot = b % 2 ? 'R' : 'L';
        const rng = FD.mulberry32(b * 31 + 7);
        const cols = lay.cols, half = cols === 2 ? [0] : [0, 1];
        const c = foot === 'L' ? half[Math.floor(rng() * half.length)] : cols - 1 - half[Math.floor(rng() * half.length)];
        const r = Math.floor(rng() * lay.rows);
        const t = r * cols + c;
        if (t !== vf[foot === 'L' ? 'R' : 'L'].tile) vf[foot].tile = t;
        if (b % 8 === 0) { vf.L.tile = st.L; vf.R.tile = st.R; }
      }
      return this._vf;
    },

    gameLights(st) {
      const g = this.g, L = st.lights, N = g.notes;
      const n = this.renderer.geom.n;
      if (this.state === 'ready') {
        const k = 0.35 + 0.3 * Math.sin(performance.now() / 180);
        const s0 = FD.startTiles(g.chart.layout);
        if (HAS_TOUCH) { L[s0.L].push(['L', k]); L[s0.R].push(['R', k]); }
        for (let i = 0; i < n; i++) L[i].push(['B', 0.05]);
        st.beat = performance.now() / 600;
        return;
      }
      const now = this.songTime();
      const dt = this._lastNow == null ? 0 : now - this._lastNow;
      this._lastNow = now;
      if (this.state === 'playing') this.update(now, clamp(dt, 0, 0.1));
      if (this.state === 'results') return;

      const beat = now / g.beatDur;
      const ph = beat - Math.floor(beat);
      const pulse = now > 0 && now < g.comp.duration ? Math.exp(-ph * 5) : 0;
      st.pulse = pulse * 0.6;
      st.beat = Math.max(0, beat);
      for (let i = 0; i < n; i++) L[i].push(['B', 0.05 + 0.1 * pulse]);

      const aps = (st.approaches = []);
      for (let i = g.scan; i < N.length; i++) {
        const nt = N[i];
        const dtn = nt.t - now;
        if (dtn > g.approach) break;
        if (nt.judged) continue;
        const p = 1 - dtn / g.approach;
        aps.push({ tile: nt.tile, p, foot: nt.foot, hold: !!nt.holdEnd, jump: nt.jump });
        L[nt.tile].push([nt.foot, 0.08 + 0.45 * Math.pow(clamp(p, 0, 1), 3)]);
      }
      // affiche les plus lointains en premier
      aps.reverse();
      st.holds = g.holds.map((h) => {
        L[h.n.tile].push([h.n.foot, 0.65 + 0.12 * Math.sin(now * 32)]);
        return { tile: h.n.tile, foot: h.n.foot, frac: clamp((now - h.n.t) / (h.n.holdEnd - h.n.t), 0, 1), ok: h.off === 0 };
      });

      // compte à rebours
      let cd = '';
      if (now < -1.6) cd = '3';
      else if (now < -0.8) cd = '2';
      else if (now < 0) cd = '1';
      else if (now < 0.6) cd = 'DANSE !';
      this.setHud('cd', cd, (v) => {
        const el = $('countdown');
        el.textContent = v;
        el.classList.remove('pop');
        void el.offsetWidth;
        if (v) el.classList.add('pop');
        if (v && this.state === 'playing') this.synth.sfx(v.length > 1 ? 'countgo' : 'count');
      });
      this.setHud('score', Math.round(g.score), (v) => ($('hud-score').textContent = String(v).padStart(7, '0')));
      this.setHud('life', Math.round(g.life * 100), (v) => {
        const f = $('life-fill');
        f.style.width = v + '%';
        f.parentNode.classList.toggle('danger', v < 25);
        f.parentNode.classList.toggle('full', v >= 100);
      });
      this.setHud('combo', g.combo, (v) => {
        const el = $('combo');
        el.innerHTML = v >= 4 ? `${v}<small> COMBO</small>` : '';
        el.classList.remove('pop');
        void el.offsetWidth;
        if (v >= 4) el.classList.add('pop');
      });
      this.setHud('prog', Math.round((clamp(now / g.comp.duration, 0, 1)) * 200), (v) => ($('progress').style.width = v / 2 + '%'));
    },

    attractLights(st) {
      const L = st.lights;
      const g = this.renderer.geom, cols = g.cols, n = g.n;
      let beat;
      if (this.preview.playing) beat = this.preview.songTime() * this.compiled[this.songIdx].bpm / 60;
      else beat = performance.now() / 500;
      st.beat = Math.max(0, beat);
      const b = Math.floor(beat), ph = beat - b;
      const k = Math.exp(-ph * 3.5);
      st.pulse = k * 0.5;
      const pat = Math.floor(b / 8) % 3;
      const rng = FD.mulberry32(b * 7919);
      const pick = Math.floor(rng() * n);
      const diag = cols + g.rows - 1;
      for (let i = 0; i < n; i++) {
        const r = Math.floor(i / cols), c = i % cols;
        const ck = (r + c) % 2 ? 'L' : 'R';
        L[i].push(['B', 0.05 + 0.03 * Math.sin(beat * 0.8 + i)]);
        let on = false;
        if (pat === 0) on = b % diag === r + c;
        else if (pat === 1) on = b % 2 ? (r + c) % 2 === 0 : (r + c) % 2 === 1;
        else on = i === pick || i === n - 1 - pick;
        if (on) L[i].push([ck, k * 0.85]);
      }
    },
  };

  window.addEventListener('DOMContentLoaded', () => App.init());
  FD.App = App;
})();
