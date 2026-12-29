/* 陽光農場專用 AudioDirector。來源為共用音訊接線範本，音量隨農場存檔。
 * 第一次碰觸才開聲。音樂和環境音按需解碼，各只留目前使用的緩衝區。 */
(function (root) {
  "use strict";
  const dir = "assets/audio/farm/";
  const gain = db => 10 ** (db / 20);
  const notes = ["harvest_a", "harvest_b", "harvest_c", "harvest_d", "harvest_e", "harvest_f", "harvest_g", "harvest_h"];
  const calls = { chicken: "hen", duck: "duck", cow: "cow", sheep: "sheep", bee: "bee" };
  const chapters = ["c1_first_meal", "c2_picnic_table", "c3_harvest_picnic", "c4_notice_bench", "c5_festival_dinner"];
  const kitchen = "#worldModal.show #stoveScene, #worldModal.show #kitchenNeighbors, .r75b-cook-overlay, #worldModal.show #farmSkill[data-mode=cook]";

  class AudioDirector {
    constructor() {
      this.ads = 0;
      this.hidden = false;
      this.level = {};
      this.bus = {};
      this.layers = {};
      this.pending = {};
      this.failed = new Set();
      this.when = {};
      this.last = {};
      this.live = {};
      this.lastCrop = -10;
      this.nextCall = 0;
      this.nextBell = 0;
      this.streak = 0;
    }

    bind(getState) {
      this.getState = getState;
      if (this.bound || !(root.AudioContext || root.webkitAudioContext)) return;
      this.bound = true;
      // 觸碰前只取本地檔案，不會啟動聲音或改動裝置音量。
      this.ready = this.read("audio.json", "json").then(set => {
        this.set = set;
        if (set) this.spriteData = this.read(set.sprite + ".m4a", "arrayBuffer");
      });
      for (const ev of ["pointerdown", "touchend", "keydown"]) {
        document.addEventListener(ev, () => this.unlock(), { capture: true, passive: true });
      }
      document.addEventListener("click", e => {
        const button = e.target.closest?.("button");
        if (!button || button.disabled || button.dataset.settingKey || button.hasAttribute("data-stove")) return;
        const label = window.PlayLocale?.original(button,"aria-label") || button.getAttribute("aria-label") || window.PlayLocale?.sourceText(button)?.trim() || button.textContent.trim();
        if (/^(返回|關閉|取消|回到|離開|收起|先不要|×)/.test(label)) this.play("ui_back");
        else if (/^(確定|確認|出發|開始|好，|就這樣)/.test(label)) this.play("ui_confirm");
        else this.play("ui_tap", { db: -5 });
      }, true);
    }

    async read(file, type) {
      try {
        const res = await fetch(dir + file);
        if (res.ok) return await res[type]();
      } catch (_) { /* 缺檔不影響遊玩 */ }
      this.failed.add(file);
      return null;
    }

    async decode(name, bytes) {
      if (bytes) {
        try { return await this.ctx.decodeAudioData(bytes); } catch (_) { /* 只停用出錯的那段 */ }
      }
      this.failed.add(name);
      return null;
    }

    _open() {
      if (navigator.audioSession) try { navigator.audioSession.type = "ambient"; } catch (_) {}
      const c = this.ctx = new (root.AudioContext || root.webkitAudioContext)({ latencyHint: "interactive" });
      const lim = c.createDynamicsCompressor();
      lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = .002; lim.release.value = .12;
      lim.connect(c.destination);
      this.duckGain = c.createGain();
      const music = c.createGain(), fx = c.createGain();
      this.duckGain.connect(music);
      music.connect(lim);
      fx.connect(lim);
      this.bus = { music, fx, backing: this.duckGain };
      this.level = {};
      this.layers = {};
      this.live = {};
      this.when = {};
      this.lastCrop = -10;
      this.nextCall = this.nextBell = 0;
      this.sync();
    }

    unlock() {
      if (!this.bound || this.hidden || this.ads || document.hidden) return;
      try {
        if (!this.ctx || this.ctx.state === "closed") {
          this._open();
          this.ready.then(async () => {
            if (!this.set) return;
            if (!this.sprite) {
              this.sprite = await this.decode(this.set.sprite, await this.spriteData);
              this.spriteData = null;
            }
            this.sync();
            const first = this.firstSound;
            this.firstSound = null;
            if (this.sprite && first && Date.now() - first.time < 600) this.play(first.name, first.options);
          });
        }
        const c = this.ctx;
        if (c.state !== "running" && !this.waking) {
          this.waking = true;
          // 廣告、來電等中斷後若系統一直沒有回應，下一次觸碰仍能重試。
          Promise.race([c.resume().catch(() => {}), new Promise(done => setTimeout(done, 400))]).then(() => {
            this.waking = false;
            if (this.hidden || this.ads || document.hidden) c.suspend().catch(() => {});
            else if (c.state === "running") this.sync();
          });
        }
      } catch (_) { this.failed.add("audio-context"); }
    }

    pause(hidden) {
      this.hidden = hidden;
      if (!this.ctx) return;
      if (hidden || this.ads || document.hidden) this.ctx.suspend().catch(() => {});
      else this.unlock();
    }
    adBegin() { this.ads++; this.pause(this.hidden); }
    adEnd() { this.ads = Math.max(0, this.ads - 1); this.pause(this.hidden); }

    sync() {
      if (!this.ctx) return;
      const s = this.getState()?.settings;
      if (!s) return;
      const music = s.musicEnabled === false ? 0 : s.musicVolume;
      const fx = s.soundEnabled === false ? 0 : s.soundVolume;
      for (const [key, value] of [["fx", fx], ["music", music]]) {
        if (this.level[key] === value) continue;
        this.level[key] = value;
        this.bus[key].gain.setTargetAtTime(value * gain(key === "fx" ? -3 : -2), this.ctx.currentTime, .025);
      }
      this.scene(Date.now());
    }

    // 避免短時間重複開關廚房導致同一段聲音同時解碼多次。
    async clip(m) {
      if (!this.pending[m.file]) {
        this.pending[m.file] = (async () => {
          const format = typeof m.pad === "object" && !document.createElement("audio").canPlayType("audio/mp4") ? "ogg" : "m4a";
          const buf = await this.decode(m.file, await this.read(m.file + "." + format, "arrayBuffer"));
          delete this.pending[m.file];
          return { buf, pad: m.pad[format] ?? m.pad, format };
        })();
      }
      return this.pending[m.file];
    }

    async change(channel, track, duration) {
      const layer = this.layers[channel] ||= {};
      if (layer.want === track) return;
      layer.want = track;
      const m = this.set[channel][track];
      const clip = m && await this.clip(m);
      if (layer !== this.layers[channel] || track !== layer.want || layer.track === track || (m && !clip.buf)) return;
      const c = this.ctx, t = c.currentTime;
      if (layer.node) {
        const f = layer.gain;
        if (f.cancelAndHoldAtTime) f.cancelAndHoldAtTime(t);
        else { const level = f.value; f.cancelScheduledValues(t); f.setValueAtTime(level, t); }
        f.linearRampToValueAtTime(0, t + duration);
        layer.node.stop(t + duration + .04);
      }
      layer.track = track;
      layer.node = null;
      if (!m) return;
      const n = layer.node = c.createBufferSource(), g = c.createGain();
      layer.gain = g.gain;
      layer.format = clip.format;
      n.buffer = clip.buf;
      n.loop = true;
      n.loopStart = clip.pad;
      n.loopEnd = clip.pad + m.seconds;
      n.connect(g).connect(channel === "music" ? this.bus.backing : this.bus.fx);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(1, t + duration);
      n.start(t, clip.pad);
    }

    scene(t) {
      if (!this.set || this.hidden || this.ads || !this.ctx || this.ctx.state !== "running") return;
      const state = this.getState();
      if (!state) return;
      const hour = new Date(t).getHours(), night = hour < 6 || hour >= 18;
      const weather = root.currentWeather(state, t), rain = weather === "rain" || weather === "storm";
      const stove = !!document.querySelector(kitchen);
      const tile = root.getTileById(state, state.player.tileId);
      const river = tile && (tile.bridge || root.getTileXY(state, tile.x + 1, tile.y)?.terrain === "water"
        || root.getTileXY(state, tile.x - 1, tile.y)?.terrain === "water");
      const nearWater = river || document.querySelector("#worldModal.show #worldCatch,#worldModal.show #farmSkill[data-mode=fish]");
      const period = night ? "night" : hour < 9 ? "dawn" : hour < 16 ? "day" : "dusk";
      const env = stove ? "amb_hearth" : rain ? "amb_rain" : nearWater ? "amb_river" : night ? "amb_night" : "amb_day";
      this.change("music", this.level.music ? (rain || night || period==="dusk" ? "night_rain" : "day") : "", 3);
      this.change("ambience", this.level.fx ? env : "", 1.2);
      if (this.stove !== undefined && this.stove !== stove) this.play("door", {db: -6});
      if (this.night !== undefined && this.night !== night) {
        if (night) this.play("lamp_on");
        else { this.play("rooster"); this.play("sunrise", {delay: 1.25}); }
      }
      if (this.weather !== weather && !stove) {
        if (weather === "windy") this.play("gust");
        if (weather === "storm") this.play("thunder_far");
      }
      this.stove = stove;
      this.weather = weather;
      this.night = night;
      this.period = period;
      const claimed = state.adventure?.claimed;
      const done = chapters.filter(key => claimed?.[key]).length;
      if (state === this.lastState && done > this.completed) this.celebrate();
      this.lastState = state;
      this.completed = done;
      const now = this.ctx.currentTime;
      if (now >= this.nextCall) {
        if (this.nextCall && !stove && !night && state.animals?.length) {
          const pet = state.animals[Math.floor(Math.random() * state.animals.length)];
          const call = period==="dawn" && pet.type==="chicken" ? "rooster" :
            period==="dusk" ? "cowbell" : calls[pet.type];
          this.play(call, {db: period==="dusk" ? -10 : -5});
        }
        this.nextCall = now + (period==="dawn" ? 14 : period==="dusk" ? 36 : 20) + Math.random() * 22;
      }
    }

    bell() {
      if (!this.ctx || this.stove || this.ctx.currentTime < this.nextBell) return;
      if (this.nextBell) this.play("cowbell", {db: -9});
      this.nextBell = this.ctx.currentTime + 20 + Math.random() * 20;
    }

    async celebrate(delay = 0) {
      if (!this.level.music || this.fanfare || !this.set) return;
      const m = this.set.music.harvest;
      this.fanfare = true;
      const clip = await this.clip(m);
      if (!clip.buf || !this.level.music || this.hidden || this.ads) { this.fanfare = false; return; }
      const c = this.ctx, n = c.createBufferSource(), t = c.currentTime + delay;
      n.buffer = clip.buf;
      n.connect(this.bus.music);
      n.onended = () => { this.fanfare = false; };
      this.duck(8, m.seconds, t);
      n.start(t, clip.pad, m.seconds);
    }

    duck(db, hold, t) {
      const g = this.duckGain.gain;
      g.cancelScheduledValues(t);
      g.setTargetAtTime(gain(-db), t, .03);
      g.setTargetAtTime(1, t + hold, .35);
    }

    harvest(count) {
      const now = this.ctx.currentTime;
      for (let i = 0; i < count; i++) {
        const at = Math.max(now, this.lastCrop + .07);
        this.streak = at - this.lastCrop > 1.2 ? 1 : this.streak + 1;
        this.lastCrop = at;
        const delay = at - now;
        this.play(notes[Math.min(7, this.streak - 1)], {delay});
        this.play("crop_pop", {db: -9, delay: delay + .02});
        if (i % 3 === 2) this.play("sun_push", {delay, db: -8});
        if (this.streak === 4) this.celebrate(delay);
      }
    }

    // 每一種音效依 audio.json 的最小間隔、音量變化及聲部上限播放。
    play(name, {db = 0, delay = 0, count = 1} = {}) {
      const c = this.ctx;
      if (!c || this.hidden || this.ads || document.hidden) return;
      if (!this.sprite && this.spriteData && this.level.fx) {
        this.firstSound = { name, options: {db, delay, count}, time: Date.now() };
        return;
      }
      if (name === "harvest") { this.harvest(count); return; }
      const e = this.set?.sfx[name];
      if (!e || !this.level.fx || !this.sprite || c.state === "closed") return;
      const t = c.currentTime + delay;
      if (t - (this.when[name] ?? -9) < e.gap) return;
      this.when[name] = t;
      const k = e.web.length;
      let i = Math.floor(Math.random() * k);
      if (k > 1 && i === this.last[name]) i = (i + 1 + Math.floor(Math.random() * (k - 1))) % k;
      this.last[name] = i;
      const on = this.live[name] ??= [];
      if (on.length >= e.voices) on.shift().stop(t);
      const n = c.createBufferSource(), g = c.createGain();
      n.buffer = this.sprite;
      n.playbackRate.value = 1 + (Math.random() * 2 - 1) * e.pitch;
      g.gain.value = gain(db - Math.random() * e.gain);
      n.connect(g).connect(this.bus.fx);
      n.onended = () => { const j = on.indexOf(n); if (j >= 0) on.splice(j, 1); };
      n.start(t, e.web[i][0], e.web[i][1] + .03);
      on.push(n);
      if (e.duck && !this.fanfare) this.duck(e.duck, e.web[i][1] * .6, t);
    }

    info() {
      const layer = this.layers.music;
      return {
        wanted: !!this.level.music && !this.hidden && !this.ads,
        src: layer?.track ? dir + layer.track + "." + layer.format : null,
        volume: this.level.music, soundVolume: this.level.fx, ambience: this.layers.ambience?.track, period: this.period,
        paused: this.ctx?.state !== "running" || !layer?.track,
        sfx: !!this.sprite, celebrating: !!this.fanfare, played: Object.keys(this.when),
        failed: this.failed.size > 0, errors: Array.from(this.failed)
      };
    }
  }

  root.FarmAudio = new AudioDirector();
})(window);
