// The 3D gift: follows the left palm, detects the right hand approaching, plays the opening
// sequence and reveals the Polaroid photo from inside the box.
import * as THREE from "three";
import { clamp, lerp, smoothstep, damp, dampAngle, easeOutCubic, easeOutBack, easeInOutCubic } from "./smoothing.js";
import { closestApproach } from "./hand-tracking.js";

const ASPECT = 780 / 640;     // polaroid card height / width
const T = { ribbon0: 0.9, ribbon1: 1.6, lid0: 1.4, lid1: 2.4, burst: 1.5, rise0: 2.2, rise1: 3.2, fly0: 3.2, fly1: 4.6, show: 8, fade: 1.0 };
// Gesture thresholds (distance in units of gift size). Responsive dwell + auto-arm so approaching hands always trigger reliably.
const ENTER = 1.12, EXIT = 1.45, ARM = 1.25, DWELL = 0.24;
const SFX_URL = "/static/assets/gift-open-sfx.mp3";
const BGM_URL = "/static/assets/christmas-bgm.mp3";

class GiftSfx {
  constructor(url) {
    this.url = url;
    this.ctx = null;
    this.buffer = null;
    this.loading = null;
    this.source = null;
    this.fallback = new Audio(url);
    this.fallback.preload = "auto";

    this.bgmBuffer = null;
    this.bgmLoading = null;
    this.bgmSource = null;
    this.bgmStarted = false;
    this.bgmFallback = new Audio(BGM_URL);
    this.bgmFallback.loop = true;
    this.bgmFallback.preload = "auto";
    this.bgmFallback.volume = 0.25;
  }

  unlock() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx && !this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    if (!this.loading) {
      this.loading = fetch(this.url)
        .then((r) => r.arrayBuffer())
        .then((buf) => (this.ctx ? this.ctx.decodeAudioData(buf) : null))
        .then((decoded) => { this.buffer = decoded; })
        .catch(() => {});
    }
    if (!this.bgmLoading) {
      this.bgmLoading = fetch(BGM_URL)
        .then((r) => r.arrayBuffer())
        .then((buf) => (this.ctx ? this.ctx.decodeAudioData(buf) : null))
        .then((decoded) => {
          this.bgmBuffer = decoded;
          if (this.bgmStarted && !this.bgmSource) this._playBgmBuffer();
        })
        .catch(() => {});
    }
  }

  startBgm(volume = 0.25) {
    this.bgmVolume = volume;
    this.bgmFallback.volume = volume;
    this.bgmStarted = true;
    this.unlock();
    if (this.ctx && this.bgmBuffer) {
      if (!this.bgmSource) this._playBgmBuffer();
      return;
    }
    if (this.bgmFallback.paused) {
      this.bgmFallback.play().catch(() => {});
    }
  }

  _playBgmBuffer() {
    if (!this.ctx || !this.bgmBuffer || this.bgmSource) return;
    if (!this.bgmFallback.paused) this.bgmFallback.pause();
    if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
    const src = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    gain.gain.value = this.bgmVolume ?? 0.25;
    src.buffer = this.bgmBuffer;
    src.loop = true;
    src.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(0);
    this.bgmSource = src;
  }

  play() {
    this.stop();
    if (this.ctx && this.buffer) {
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      const src = this.ctx.createBufferSource();
      const gain = this.ctx.createGain();
      gain.gain.value = 0.9;
      src.buffer = this.buffer;
      src.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(0);
      this.source = src;
      return;
    }
    this.fallback.currentTime = 0;
    this.fallback.volume = 0.9;
    this.fallback.play().catch(() => {});
  }

  stop() {
    if (this.source) {
      try { this.source.stop(); } catch (e) {}
      this.source = null;
    }
    if (!this.fallback.paused) {
      this.fallback.pause();
      this.fallback.currentTime = 0;
    }
  }
}

function radialTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const g = c.getContext("2d"), gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, "rgba(255,250,225,1)"); gr.addColorStop(0.25, "rgba(255,220,130,.65)"); gr.addColorStop(1, "rgba(255,200,80,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}
function rayTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const g = c.getContext("2d"); g.translate(128, 128);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, 128);
  gr.addColorStop(0, "rgba(255,245,200,.95)"); gr.addColorStop(1, "rgba(255,230,150,0)");
  g.fillStyle = gr;
  for (let i = 0; i < 14; i++) { g.rotate((Math.PI * 2) / 14); g.beginPath(); g.moveTo(0, 0); g.lineTo(128, -7); g.lineTo(128, 7); g.closePath(); g.fill(); }
  return new THREE.CanvasTexture(c);
}
function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function holly(g, x, y, rot, s) {
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s);
  g.fillStyle = "#1f7a3a"; g.strokeStyle = "#0f4a22"; g.lineWidth = 2;
  for (const a of [-0.7, 0.7]) {
    g.save(); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(10, -22, 46, -22, 64, 0); g.bezierCurveTo(46, 22, 10, 22, 0, 0); g.fill(); g.stroke(); g.restore();
  }
  g.fillStyle = "#d62839";
  for (const [bx, by] of [[-4, -5], [6, 2], [-3, 8]]) { g.beginPath(); g.arc(bx, by, 8, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = "rgba(255,255,255,.7)"; g.beginPath(); g.arc(-6, -8, 2.5, 0, Math.PI * 2); g.fill();
  g.restore();
}

async function makePolaroid(img, caption) {
  try { await Promise.race([document.fonts.load('700 54px "Mountains of Christmas"'), new Promise((r) => setTimeout(r, 1500))]); } catch (e) { /* fallback font */ }
  const c = document.createElement("canvas"); c.width = 640; c.height = 780;
  const g = c.getContext("2d");
  const card = g.createLinearGradient(0, 0, 0, 780); card.addColorStop(0, "#fffdf7"); card.addColorStop(1, "#f4ecda");
  roundRect(g, 6, 6, 628, 768, 22); g.fillStyle = card; g.fill();
  g.save(); roundRect(g, 20, 20, 600, 740, 14); g.lineWidth = 7; g.strokeStyle = "#d62839"; g.setLineDash([20, 20]); g.stroke();
  g.strokeStyle = "#1f7a3a"; g.lineDashOffset = 20; g.stroke(); g.restore();

  const px = 48, py = 56, ps = 544;
  g.fillStyle = "#c9a24a"; g.fillRect(px - 6, py - 6, ps + 12, ps + 12);
  const s = Math.max(ps / img.width, ps / img.height), dw = img.width * s, dh = img.height * s;
  g.save(); g.beginPath(); g.rect(px, py, ps, ps); g.clip(); g.drawImage(img, px + (ps - dw) / 2, py + (ps - dh) / 2, dw, dh); g.restore();
  const vg = g.createRadialGradient(320, 328, 220, 320, 328, 400); vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,.18)");
  g.fillStyle = vg; g.fillRect(px, py, ps, ps);

  holly(g, 590, 70, -0.6, 0.9); holly(g, 60, 640, 2.6, 0.8);
  // candy-stripe tape
  g.save(); g.translate(320, 30); g.rotate(-0.04); g.globalAlpha = 0.88; g.beginPath(); g.rect(-80, -18, 160, 36); g.clip();
  for (let i = -10; i < 14; i++) { g.fillStyle = i % 2 ? "#ffffff" : "#d62839"; g.beginPath(); g.moveTo(i * 22, -20); g.lineTo(i * 22 + 14, -20); g.lineTo(i * 22 - 6, 20); g.lineTo(i * 22 - 20, 20); g.fill(); }
  g.restore();

  let size = 58; const font = (n) => `700 ${n}px "Mountains of Christmas", "Brush Script MT", cursive`;
  g.font = font(size); while (g.measureText(caption).width > 440 && size > 26) { size -= 2; g.font = font(size); }
  g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#b3202e"; g.fillText(caption, 320, 672);
  g.fillStyle = "#c9a24a"; g.font = '700 22px "Nunito", sans-serif'; g.fillText(`✦  ${new Date().getFullYear()}  ✦`, 320, 725);
  return c;
}

export class GiftExperience {
  constructor(scene, effects) {
    this.scene = scene; this.effects = effects; this.W = 1; this.H = 1;
    this.phase = "idle"; this.t = 0; this.time = 0;
    this.shown = false; this.appearT = 0; this.lostTimer = 0; this.hasPose = false; this.snap = false; this.target = null;
    this.holderSide = null; this.opener = null; this.holdAge = 0;
    this.customPhoto = null; this.customCaption = null;
    this.pos = { x: 0, y: 0 }; this.size = 100; this.angle = 0;
    this.armed = false; this.dwell = 0; this.prox = 9; this.ringProgress = 0;
    this.flags = {}; this.shake = { x: 0, r: 0, s: 0 }; this.sparkAcc = 0;
    this.sfx = new GiftSfx(SFX_URL);
    this._build();
    this.reset(true);
  }

  unlockAudio() { this.sfx.unlock(); }
  startBgm(volume = 0.25) { this.sfx.startBgm(volume); }

  setView(w, h) { this.W = w; this.H = h; }
  get screen() { return { x: this.pos.x, y: this.pos.y, size: this.size }; }
  get active() { return this.shown && this.appearT > 0.5; }
  get canReplay() { return (this.phase === "sequence" && this.t >= T.fly1) || this.phase === "done"; }

  // ---------- model ----------
  _build() {
    const mat = (c, sh = 40, em = 0x000000) => new THREE.MeshPhongMaterial({ color: c, shininess: sh, emissive: em });
    const red = mat(0xc81e2b, 45, 0x2a0508), gold = mat(0xffc83d, 90, 0x3a2600), green = mat(0x1f8a3f, 30), berry = mat(0xe01b2d, 80);
    const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    const fade = (m) => { const c = m.clone(); c.transparent = true; return c; };

    this.root = new THREE.Group(); this.gift = new THREE.Group(); this.root.add(this.gift);
    // open-top body so the photo really sits inside the box
    for (const [w, h, d, x, y, z] of [[1, 0.04, 1, 0, -0.48, 0], [1, 1, 0.04, 0, 0, 0.48], [1, 1, 0.04, 0, 0, -0.48], [0.04, 1, 1, -0.48, 0, 0], [0.04, 1, 1, 0.48, 0, 0]]) {
      const m = box(w, h, d, red); m.position.set(x, y, z); this.gift.add(m);
    }
    this.ribbons = [];
    for (const [w, h, d, x, z, dx, dz] of [[0.16, 1, 0.02, 0, 0.5, 0, 1], [0.16, 1, 0.02, 0, -0.5, 0, -1], [0.02, 1, 0.16, -0.5, 0, -1, 0], [0.02, 1, 0.16, 0.5, 0, 1, 0]]) {
      const m = box(w, h, d, fade(gold)); m.position.set(x, 0, z); this.gift.add(m);
      this.ribbons.push({ mesh: m, mat: m.material, base: m.position.clone(), dir: new THREE.Vector3(dx, 0, dz) });
    }
    // lid hinged at the back edge
    this.lid = new THREE.Group(); this.lid.position.set(0, 0.5, -0.54); this.gift.add(this.lid);
    const lidMesh = box(1.1, 0.16, 1.1, red); lidMesh.position.set(0, 0.08, 0.54); this.lid.add(lidMesh);
    for (const [w, d] of [[0.16, 1.1], [1.1, 0.16]]) {
      const m = box(w, 0.012, d, fade(gold)); m.position.set(0, 0.166, 0.54); this.lid.add(m);
      this.ribbons.push({ mesh: m, mat: m.material, base: m.position.clone(), dir: new THREE.Vector3(0, 1, 0) });
    }
    // bow (detaches when the ribbon is released)
    this.bow = new THREE.Group(); this.bowMats = [];
    const bm = () => { const m = fade(gold); this.bowMats.push(m); return m; };
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), bm()); knot.scale.set(1, 0.8, 1); this.bow.add(knot);
    for (const s of [-1, 1]) {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.03, 12, 28), bm()); loop.position.set(0.13 * s, 0.07, 0); loop.rotation.z = 0.5 * s; loop.scale.set(1.15, 1, 0.7); this.bow.add(loop);
      const tail = box(0.07, 0.22, 0.012, bm()); tail.position.set(0.06 * s, -0.02, 0.1); tail.rotation.z = 0.35 * s; tail.rotation.x = -1.2; this.bow.add(tail);
    }
    this.bowBase = new THREE.Vector3(0, 0.17, 0.54); this.bow.position.copy(this.bowBase); this.lid.add(this.bow);
    // holly decoration stays on the lid
    const holly3 = new THREE.Group(); holly3.position.set(-0.3, 0.17, 0.3);
    for (const a of [0.5, -0.9]) { const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), green); leaf.scale.set(1.4, 0.18, 0.55); leaf.rotation.y = a; leaf.position.set(Math.cos(a) * 0.05, 0.01, -Math.sin(a) * 0.05); holly3.add(leaf); }
    for (const [x, z] of [[0, 0], [0.05, 0.03], [-0.03, 0.05]]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), berry); b.position.set(x, 0.04, z); holly3.add(b); }
    this.lid.add(holly3);

    // light from inside
    this.glowFloor = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0, depthWrite: false }));
    this.glowFloor.rotation.x = -Math.PI / 2; this.glowFloor.position.y = -0.455; this.gift.add(this.glowFloor);
    const sprite = (tex) => new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false }));
    this.glow = sprite(radialTexture()); this.rays = sprite(rayTexture());
    for (const s of [this.glow, this.rays]) { s.position.set(0, 0.55, 0.1); s.renderOrder = 5; this.gift.add(s); }

    // photo plane (starts inside the box)
    this.photoMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, toneMapped: false });
    this.photo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.photoMat);
    this.photoGlow = sprite(radialTexture()); this.photoGlow.scale.set(1.9, 1.7, 1); this.photoGlow.renderOrder = 9; this.photo.add(this.photoGlow);
    this.root.traverse((o) => { if (o.isMesh || o.isSprite) o.renderOrder = Math.max(o.renderOrder, 3); });
    this.scene.add(this.root);
  }

  async setCustomPhoto(img, caption) {
    this.customPhoto = img || null;
    this.customCaption = caption !== undefined ? caption : this.customCaption;
    await this.loadPhoto();
  }

  async loadPhoto() {
    let img = this.customPhoto;
    let caption = this.customCaption;
    if (!img || !caption) {
      const cfg = await (await fetch("/api/config", { cache: "no-store" })).json();
      if (!caption) caption = cfg.caption || "Merry Christmas!";
      if (!img) {
        img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = cfg.photo_url; });
      }
    }
    const tex = new THREE.CanvasTexture(await makePolaroid(img, caption || "Merry Christmas!"));
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    if (this.photoMat.map) this.photoMat.map.dispose();
    this.photoMat.map = tex; this.photoMat.needsUpdate = true;
  }

  reset(initial = false) {
    this.phase = "idle"; this.t = 0; this.flags = {}; this.armed = false; this.dwell = 0; this.ringProgress = 0; this.holdAge = 0;
    this.sfx.stop();
    this.lid.rotation.set(0, 0, 0);
    for (const r of this.ribbons) { r.mesh.position.copy(r.base); r.mat.opacity = 1; }
    this.lid.add(this.bow); this.bow.position.copy(this.bowBase); this.bow.rotation.set(0, 0, 0); this.bow.scale.set(1, 1, 1); this.bow.visible = true;
    this.bowMats.forEach((m) => (m.opacity = 1));
    this.gift.add(this.photo); this.photo.position.set(0, -0.25, 0); this.photo.scale.set(0.76, 0.76 * ASPECT, 1); this.photo.rotation.set(0, 0, 0);
    this.photo.visible = false; this.photo.renderOrder = 0; this.photoMat.opacity = 1; this.photoMat.depthTest = true;
    for (const s of [this.glow, this.rays, this.photoGlow]) s.material.opacity = 0;
    this.glowFloor.material.opacity = 0; this.shake = { x: 0, r: 0, s: 0 };
    if (!initial) this.loadPhoto().catch(() => {});
  }

  forceHide() {
    this.shown = false; this.appearT = 0; this.hasPose = false; this.target = null; this.lostTimer = 0;
    this.holderSide = null; this.opener = null;
    this.sfx.stop();
    if (this.phase === "sequence") this.reset();
    this.root.visible = false;
  }

  // ---------- per-frame ----------
  update(dt, hands) {
    this.time += dt;
    const { left, right } = hands;
    let holder = null, opener = null;
    if (this.phase === "sequence" && this.holderSide) {
      holder = hands[this.holderSide];
      opener = hands[this.holderSide === "left" ? "right" : "left"];
    } else if (this.holderSide && hands[this.holderSide] && (hands[this.holderSide].isMeminta || this.shown)) {
      // Hysteresis: keep holding once asking/meminta pose is locked in until the hand leaves or closes.
      holder = hands[this.holderSide];
      opener = hands[this.holderSide === "left" ? "right" : "left"];
    } else if (left && left.isMeminta) {
      holder = left; opener = right; this.holderSide = "left";
    } else if (right && right.isMeminta) {
      holder = right; opener = left; this.holderSide = "right";
    } else {
      this.holderSide = null;
    }
    this.opener = opener;
    this.holdAge = holder ? this.holdAge + dt : 0;

    this._follow(dt, holder);
    this._proximity(dt, holder, opener);
    if (this.phase === "sequence") this._sequence(dt);
    this._bowFlight(dt);
    this._apply();
  }

  _follow(dt, holder) {
    const running = this.phase === "sequence";
    if (holder) {
      this.lostTimer = 0;
      const size = clamp(holder.size * 1.18, 70, 320);
      this.target = {
        x: holder.palm.x + holder.up.x * (size * 0.16),
        y: holder.palm.y - size * 0.45 + holder.up.y * (size * 0.16),
        size,
        angle: clamp(holder.angle * 0.35, -0.45, 0.45),
      };
      if (!this.shown) { this.shown = true; this.snap = true; }
    } else {
      this.lostTimer += dt;
      if (this.lostTimer > 0.45 && !running) this.shown = false;
    }
    this.appearT = clamp(this.appearT + (this.shown || running ? dt / 0.45 : -dt / 0.25), 0, 1);
    if (!this.target) return;
    if (this.snap || !this.hasPose) {
      this.pos.x = this.target.x; this.pos.y = this.target.y; this.size = this.target.size; this.angle = this.target.angle; this.hasPose = true; this.snap = false;
    } else {
      this.pos.x = damp(this.pos.x, this.target.x, 22, dt); this.pos.y = damp(this.pos.y, this.target.y, 22, dt);
      this.size = damp(this.size, this.target.size, 10, dt); this.angle = dampAngle(this.angle, this.target.angle, 14, dt);
    }
  }

  _proximity(dt, holder, opener) {
    this.ringProgress = 0;
    if (this.phase !== "idle" || !holder || !this.active) { this.dwell = 0; return; }
    if (!opener) { this.dwell = Math.max(0, this.dwell - dt * 2.0); this.prox = 9; return; }
    const d = closestApproach(opener, this.pos.x, this.pos.y) / this.size;
    const depthRatio = opener.size / holder.size;
    this.prox = d;
    if (d > ARM || this.holdAge > 0.55) this.armed = true; // auto-arms cleanly even if hands start close
    const depthOk = depthRatio > 0.4 && depthRatio < 2.4;
    if (this.armed && depthOk && d < (this.dwell > 0 ? EXIT : ENTER)) this.dwell += dt;
    else this.dwell = Math.max(0, this.dwell - dt * 2.0);
    this.ringProgress = clamp(this.dwell / DWELL, 0, 1);
    if (this.ringProgress >= 1) this._trigger();
  }

  _trigger() {
    this.phase = "sequence"; this.t = 0; this.flags = {}; this.dwell = 0; this.ringProgress = 0;
  }

  _sequence(dt) {
    this._seqDt = dt;
    const t = (this.t += dt), size = this.size, sx = this.pos.x, sy = this.pos.y;
    const amp = smoothstep(0, 0.5, t) * (1 - smoothstep(1.2, 1.6, t));
    this.shake = { x: Math.sin(t * 58) * amp, r: Math.sin(t * 46 + 1) * amp, s: Math.sin(t * 33) * amp };

    if (t >= T.ribbon0) {
      const p = clamp((t - T.ribbon0) / (T.ribbon1 - T.ribbon0), 0, 1);
      for (const r of this.ribbons) { r.mat.opacity = 1 - p; r.mesh.position.copy(r.base).addScaledVector(r.dir, 0.18 * easeOutCubic(p)); }
      if (!this.flags.bow) {
        this.flags.bow = true; this.scene.attach(this.bow);
        this.bowVel = { x: (Math.random() < 0.5 ? -1 : 1) * 170, y: 430, r: (Math.random() < 0.5 ? -1 : 1) * 5 }; this.bowAge = 0;
      }
    }
    this.lid.rotation.x = -2.05 * easeOutBack(clamp((t - T.lid0) / (T.lid1 - T.lid0), 0, 1), 1.2);

    // Play the glitter SFX right as the gift lid opens
    if (t >= T.lid0 && !this.flags.sfx) { this.flags.sfx = true; this.sfx.play(); }
    if (t >= T.burst && !this.flags.burst) { this.flags.burst = true; this.effects.burst(sx, sy - size * 0.3, 1); }
    const gi = smoothstep(1.5, 1.9, t) * (1 - 0.8 * smoothstep(4.0, 5.2, t));
    const gs = 2.2 + 2.0 * easeOutCubic(clamp((t - 1.5) / 0.8, 0, 1));
    this.glow.material.opacity = gi; this.glow.scale.set(gs, gs, 1);
    this.rays.material.opacity = gi * 0.8; this.rays.scale.set(gs * 1.5, gs * 1.5, 1); this.rays.material.rotation = this.time * 0.6;
    this.glowFloor.material.opacity = gi;

    if (t >= T.rise0 && !this.flags.rise) { this.flags.rise = true; this.photo.visible = true; }
    if (t >= T.rise0 && t < T.fly0) {
      const rp = easeOutCubic(clamp((t - T.rise0) / (T.rise1 - T.rise0), 0, 1));
      this.photo.position.set(0, lerp(-0.25, 1.0, rp), 0); this.photo.rotation.z = Math.sin(rp * 6) * 0.05 * (1 - rp);
    }
    if (t >= T.fly0) this._photoFlight(t);
  }

  _photoFlight(t) {
    const ph = this.photo;
    if (!this.flags.launched) {
      this.flags.launched = true;
      this.scene.attach(ph);
      this.launch = { p: ph.position.clone(), s: ph.scale.clone(), r: ph.rotation.clone(), size: this.size };
      this.photoMat.depthTest = false; ph.renderOrder = 10;
      this.effects.burst(this.pos.x, this.pos.y - this.size * 0.9, 0.5);
    }
    const L = this.launch, fw = clamp(Math.min(this.W * 0.52, (this.H * 0.62) / ASPECT), 220, 600), fh = fw * ASPECT;
    const tx = this.W / 2, ty = this.H - this.H * 0.48;
    const p = clamp((t - T.fly0) / (T.fly1 - T.fly0), 0, 1), ep = easeOutCubic(p), sb = easeOutBack(p, 1.1);
    let x = lerp(L.p.x, tx, ep), y = lerp(L.p.y, ty, ep) + Math.sin(p * Math.PI) * L.size * 0.25;
    let rz = lerp(L.r.z, -0.05, easeInOutCubic(p)), ry = lerp(L.r.y, 0, ep);
    let sw = lerp(L.s.x, fw, sb), sh = lerp(L.s.y, fh, sb), op = 1;

    if (t >= T.fly1) {
      const k = this.time;
      y += Math.sin(k * 1.7) * 10; rz = -0.05 + Math.sin(k * 1.1) * 0.025; ry = Math.sin(k * 0.9) * 0.12;
      this.sparkAcc += (this._seqDt || 0.016) * 24;
      while (this.sparkAcc >= 1) { this.sparkAcc--; this.effects.sparkleRect(x, this.H - y, sw, sh, 1); }
      const fp = clamp((t - (T.fly1 + T.show)) / T.fade, 0, 1);
      op = 1 - fp; sw *= 1 - 0.08 * fp; sh *= 1 - 0.08 * fp;
      if (fp >= 1) { ph.visible = false; this.phase = "done"; }
    }
    ph.position.set(x, y, 400); ph.rotation.set(lerp(L.r.x, 0, ep), ry, rz); ph.scale.set(sw, sh, 1);
    this.photoMat.opacity = op;
    this.photoGlow.material.opacity = op * (0.75 + 0.2 * Math.sin(this.time * 4)) * smoothstep(3.2, 4.2, t);
  }

  _bowFlight(dt) {
    if (!this.flags.bow || !this.bowVel || !this.bow.visible || this.bow.parent !== this.scene) return;
    const v = this.bowVel, b = this.bow; this.bowAge += dt; v.y -= 1100 * dt;
    b.position.x += v.x * dt; b.position.y += v.y * dt; b.rotation.z += v.r * dt;
    const o = clamp(1 - (this.bowAge - 0.35) / 0.6, 0, 1); this.bowMats.forEach((m) => (m.opacity = o));
    if (o <= 0) b.visible = false;
  }

  _apply() {
    const vis = this.hasPose && this.appearT > 0.001;
    this.root.visible = vis;
    if (!vis) return;
    const s = this.size * Math.max(easeOutBack(this.appearT), 0.001) * (1 + 0.03 * this.shake.s);
    this.root.position.set(this.pos.x + this.shake.x * this.size * 0.03, this.H - this.pos.y + Math.sin(this.time * 2) * this.size * 0.02, 160);
    this.root.scale.setScalar(s);
    this.root.rotation.z = -this.angle * 0.9 + this.shake.r * 0.08;
    this.gift.rotation.set(0.5, 0.45 + Math.sin(this.time * 1.2) * 0.1, 0);
  }
}
