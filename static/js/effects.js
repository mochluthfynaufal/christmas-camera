// 2D atmosphere layer: snow, ornaments, twinkling stars, blinking lights, side Christmas trees & gifts,
// flying Santa sleigh, particle bursts, and hand markers.
const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);

function glowSprite(r, g, b) {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const x = c.getContext("2d"), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, `rgba(${r},${g},${b},0.95)`); gr.addColorStop(0.3, `rgba(${r},${g},${b},0.45)`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  return c;
}

function star(g, x, y, r, rot) {
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = rot + (i * Math.PI) / 4, rr = i % 2 ? r * 0.28 : r;
    if (i) g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath(); g.fill();
}

function star5(g, x, y, rOuter, rInner) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? rOuter : rInner;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    if (i === 0) g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    else g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  g.closePath(); g.fill();
}

function drawGiftBox(g, x, y, w, h, boxColor, ribbonColor, tilt = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(tilt);

  // Soft shadow
  g.fillStyle = "rgba(0,0,0,0.28)";
  g.beginPath();
  g.ellipse(0, h / 2 + 2, w * 0.56, 6, 0, 0, TAU);
  g.fill();

  // Box body
  const grad = g.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  grad.addColorStop(0, boxColor);
  grad.addColorStop(1, "rgba(0,0,0,0.26)");
  g.fillStyle = boxColor;
  g.fillRect(-w / 2, -h / 2, w, h);
  g.fillStyle = grad;
  g.fillRect(-w / 2, -h / 2, w, h);

  // Lid overhang
  const lh = Math.max(7, h * 0.22);
  g.fillStyle = boxColor;
  g.fillRect(-w / 2 - 2.5, -h / 2 - 2, w + 5, lh);
  g.fillStyle = "rgba(255,255,255,0.18)";
  g.fillRect(-w / 2 - 2.5, -h / 2 - 2, w + 5, 2.5);

  // Ribbons + bow
  const rw = Math.max(5, w * 0.16);
  g.fillStyle = ribbonColor;
  g.fillRect(-rw / 2, -h / 2 - 2, rw, h + 2);
  g.fillRect(-w / 2 - 2.5, -h * 0.08, w + 5, rw * 0.85);

  g.strokeStyle = ribbonColor;
  g.lineWidth = Math.max(2.5, rw * 0.42);
  for (const s of [-1, 1]) {
    g.beginPath();
    g.ellipse(s * rw * 0.82, -h / 2 - 5, rw * 0.72, rw * 0.4, s * -0.45, 0, TAU);
    g.stroke();
  }
  g.fillStyle = ribbonColor;
  g.beginPath();
  g.arc(0, -h / 2 - 3.5, rw * 0.4, 0, TAU);
  g.fill();

  g.restore();
}

function drawTreeOnCanvas(g, cx, baseY, height, width, bulbList) {
  const trunkW = width * 0.16;
  const trunkH = height * 0.13;
  g.fillStyle = "#4d2c16";
  g.fillRect(cx - trunkW / 2, baseY - trunkH, trunkW, trunkH);

  const tiers = 4;
  const treeTop = baseY - height;
  const foliageH = height - trunkH * 0.75;

  for (let i = 0; i < tiers; i++) {
    const t0 = i / tiers, t1 = (i + 1) / tiers;
    const topY = treeTop + foliageH * (t0 * 0.72);
    const botY = treeTop + foliageH * (0.28 + t1 * 0.72);
    const halfW = width * (0.24 + t1 * 0.30);

    const grad = g.createLinearGradient(cx, topY, cx, botY);
    grad.addColorStop(0, "#1e8246");
    grad.addColorStop(0.65, "#0f592e");
    grad.addColorStop(1, "#08371c");
    g.fillStyle = grad;

    g.beginPath();
    g.moveTo(cx, topY);
    g.quadraticCurveTo(cx - halfW * 0.52, (topY + botY) * 0.55, cx - halfW, botY);
    const scallops = 4 + i;
    for (let s = 0; s < scallops; s++) {
      const sx0 = cx - halfW + (s / scallops) * (halfW * 2);
      const sx1 = cx - halfW + ((s + 1) / scallops) * (halfW * 2);
      g.quadraticCurveTo((sx0 + sx1) / 2, botY + 8, sx1, botY);
    }
    g.quadraticCurveTo(cx + halfW * 0.52, (topY + botY) * 0.55, cx, topY);
    g.closePath();
    g.fill();

    // Snow highlight edge
    g.strokeStyle = "rgba(240, 252, 255, 0.32)";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(cx, topY + 2);
    g.quadraticCurveTo(cx - halfW * 0.45, (topY + botY) * 0.52, cx - halfW * 0.92, botY - 2);
    g.stroke();

    // Gold garland
    g.strokeStyle = "rgba(255, 214, 92, 0.8)";
    g.lineWidth = 2.6;
    g.beginPath();
    const gy0 = topY + (botY - topY) * 0.56;
    const gxSpan = halfW * 0.72;
    g.moveTo(cx - gxSpan, gy0);
    g.quadraticCurveTo(cx, gy0 + 18, cx + gxSpan, gy0 + 5);
    g.stroke();

    // Ornament / fairy light positions
    const count = 3 + i;
    for (let b = 0; b < count; b++) {
      const u = (b + 0.5) / count;
      const bx = cx + (u - 0.5) * halfW * 1.32;
      const by = topY + (botY - topY) * (0.44 + 0.32 * (((b * 37) % 10) / 10));
      bulbList.push({
        x: bx, y: by,
        r: Math.max(4, width * 0.025),
        ci: (b + i) % 4,
        ph: b * 1.4 + i * 2.0 + cx * 0.02,
      });
    }
  }

  // Star topper
  const gr = g.createRadialGradient(cx, treeTop, 2, cx, treeTop, width * 0.2);
  gr.addColorStop(0, "rgba(255,238,140,0.95)");
  gr.addColorStop(1, "rgba(255,200,70,0)");
  g.fillStyle = gr;
  g.beginPath(); g.arc(cx, treeTop, width * 0.2, 0, TAU); g.fill();
  g.fillStyle = "#ffe066";
  star5(g, cx, treeTop, Math.max(12, width * 0.11), Math.max(5.5, width * 0.048));
}

function buildSantaSprite() {
  const c = document.createElement("canvas");
  c.width = 360; c.height = 135;
  const g = c.getContext("2d");

  // --- Sleigh (left side, facing right) ---
  // Golden runners
  g.strokeStyle = "#f5c542";
  g.lineWidth = 4.5;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(24, 108);
  g.lineTo(132, 108);
  g.quadraticCurveTo(154, 108, 156, 92);
  g.quadraticCurveTo(156, 84, 146, 84);
  g.moveTo(46, 108); g.lineTo(54, 92);
  g.moveTo(116, 108); g.lineTo(110, 92);
  g.stroke();

  // Gift sack in back of sleigh
  g.fillStyle = "#8a4b23";
  g.beginPath();
  g.ellipse(52, 68, 22, 20, -0.2, 0, TAU);
  g.fill();
  g.fillStyle = "#208c45"; g.fillRect(36, 48, 14, 14);
  g.fillStyle = "#ffd147"; g.fillRect(42, 48, 3, 14);
  g.fillStyle = "#e63946"; g.fillRect(50, 50, 13, 12);

  // Santa sitting in sleigh
  // Red coat
  g.fillStyle = "#d62839";
  g.beginPath();
  g.ellipse(96, 66, 17, 19, 0.1, 0, TAU);
  g.fill();
  // Head
  g.fillStyle = "#ffd6ba";
  g.beginPath(); g.arc(98, 44, 11, 0, TAU); g.fill();
  // Beard
  g.fillStyle = "#ffffff";
  g.beginPath();
  g.arc(101, 49, 10, -0.1, Math.PI + 0.1);
  g.fill();
  // Santa hat
  g.fillStyle = "#d62839";
  g.beginPath();
  g.moveTo(86, 40);
  g.quadraticCurveTo(96, 18, 108, 34);
  g.lineTo(80, 32);
  g.closePath();
  g.fill();
  g.fillStyle = "#ffffff";
  g.fillRect(86, 36, 23, 5);
  g.beginPath(); g.arc(79, 32, 4.5, 0, TAU); g.fill();
  // Waving arm
  g.strokeStyle = "#d62839"; g.lineWidth = 7;
  g.beginPath(); g.moveTo(92, 58); g.lineTo(76, 42); g.stroke();
  g.fillStyle = "#ffffff"; g.beginPath(); g.arc(76, 42, 4, 0, TAU); g.fill();

  // Sleigh body (rich red + gold trim)
  g.fillStyle = "#c81e2b";
  g.beginPath();
  g.moveTo(26, 70);
  g.quadraticCurveTo(32, 98, 56, 98);
  g.lineTo(128, 98);
  g.quadraticCurveTo(146, 96, 144, 74);
  g.quadraticCurveTo(132, 74, 122, 82);
  g.lineTo(66, 82);
  g.quadraticCurveTo(46, 82, 34, 62);
  g.closePath();
  g.fill();
  g.strokeStyle = "#f5c542"; g.lineWidth = 3; g.stroke();

  // Golden reins to reindeer
  g.strokeStyle = "rgba(245, 197, 66, 0.85)";
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(112, 66);
  g.quadraticCurveTo(175, 76, 224, 60);
  g.stroke();

  // --- Two leaping reindeer ---
  const drawReindeer = (rx, ry, sc, rudolph) => {
    g.save();
    g.translate(rx, ry);
    g.scale(sc, sc);
    g.rotate(-0.14);

    // Legs (leaping stride)
    g.strokeStyle = "#6e3d1e"; g.lineWidth = 5; g.lineCap = "round";
    g.beginPath();
    g.moveTo(-16, 10); g.lineTo(-32, 24);
    g.moveTo(-10, 12); g.lineTo(-20, 28);
    g.moveTo(16, 8); g.lineTo(32, 2);
    g.moveTo(12, 10); g.lineTo(26, 16);
    g.stroke();

    // Body
    g.fillStyle = "#8c5128";
    g.beginPath(); g.ellipse(0, 4, 22, 11, 0, 0, TAU); g.fill();
    // Tail
    g.fillStyle = "#f5dec4";
    g.beginPath(); g.ellipse(-22, 0, 5, 3, -0.4, 0, TAU); g.fill();
    // Neck & head
    g.fillStyle = "#8c5128";
    g.beginPath();
    g.moveTo(14, 2); g.lineTo(24, -14); g.lineTo(32, -10); g.lineTo(22, 8);
    g.closePath(); g.fill();
    g.beginPath(); g.ellipse(30, -12, 10, 6.5, 0.15, 0, TAU); g.fill();

    // Red harness + gold bell
    g.strokeStyle = "#d62839"; g.lineWidth = 3.5;
    g.beginPath(); g.moveTo(14, -4); g.lineTo(20, 9); g.stroke();
    g.fillStyle = "#f5c542"; g.beginPath(); g.arc(20, 11, 3.5, 0, TAU); g.fill();

    // Antlers
    g.strokeStyle = "#5c3317"; g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(24, -18); g.lineTo(18, -34);
    g.moveTo(21, -26); g.lineTo(12, -28);
    g.moveTo(20, -30); g.lineTo(26, -34);
    g.stroke();

    // Rudolph glowing red nose or dark nose
    if (rudolph) {
      const ng = g.createRadialGradient(40, -11, 1, 40, -11, 10);
      ng.addColorStop(0, "rgba(255,60,60,1)");
      ng.addColorStop(1, "rgba(255,60,60,0)");
      g.fillStyle = ng;
      g.beginPath(); g.arc(40, -11, 10, 0, TAU); g.fill();
      g.fillStyle = "#ff2e3b";
      g.beginPath(); g.arc(40, -11, 4, 0, TAU); g.fill();
    } else {
      g.fillStyle = "#2b1608";
      g.beginPath(); g.arc(40, -11, 3, 0, TAU); g.fill();
    }
    g.restore();
  };

  drawReindeer(216, 68, 0.85, false);
  drawReindeer(296, 56, 0.96, true);
  return c;
}

const BULBS = [[255, 60, 60], [70, 220, 110], [255, 200, 70], [255, 245, 220]];
const ORN = ["#d62839", "#f5c542", "#1f9d4d", "#f4f1ea", "#b3202e", "#e0a82e"];

export class ChristmasEffects {
  constructor(canvas) {
    this.c = canvas; this.g = canvas.getContext("2d"); this.W = 1; this.H = 1; this.time = 0;
    this.flakes = []; this.stars = []; this.orns = []; this.parts = []; this.markers = [];
    this.treeBulbs = [];
    this.decorCanvas = document.createElement("canvas");
    this.santaSprite = buildSantaSprite();
    this.santaTrailAcc = 0;
    this.flashA = 0; this.flashX = 0; this.flashY = 0; this.debug = false; this.hands = null;
    this.bulbs = BULBS.map(([r, g, b]) => glowSprite(r, g, b));
  }

  resize(w, h) {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    this.W = w; this.H = h; this.c.width = Math.round(w * dpr); this.c.height = Math.round(h * dpr);
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);

    const n = Math.round(Math.min(90, Math.max(36, (w * h) / 16000)));
    this.flakes = Array.from({ length: n }, () => this._flake(true));
    this.stars = Array.from({ length: 16 }, () => ({ x: rand(0, w), y: rand(0, h), r: rand(4, 9), ph: rand(0, TAU), sp: rand(1.2, 2.6), c: Math.random() < 0.5 ? "#ffe9a6" : "#ffffff" }));
    this.orns = Array.from({ length: 4 }, (_, i) => {
      const left = i % 2 === 0;
      return { x: (left ? rand(0.04, 0.11) : rand(0.89, 0.96)) * w, y: rand(0.14, 0.34) * h, r: rand(15, 24), c: ORN[i % ORN.length], ph: rand(0, TAU), sp: rand(0.5, 0.9) };
    });

    this._renderSideDecor(w, h);
  }

  _renderSideDecor(w, h) {
    this.decorCanvas.width = Math.max(1, Math.round(w));
    this.decorCanvas.height = Math.max(1, Math.round(h));
    const g = this.decorCanvas.getContext("2d");
    g.clearRect(0, 0, w, h);
    this.treeBulbs = [];

    const treeH = Math.min(h * 0.72, Math.max(250, w * 0.42));
    const treeW = treeH * 0.66;
    const baseY = h * 0.99;
    const lx = Math.max(treeW * 0.36, w * 0.10);
    const rx = Math.min(w - treeW * 0.36, w * 0.90);

    // Subtle snowy corner mounds under each tree
    for (const [cx, r] of [[lx, treeW * 0.74], [rx, treeW * 0.72]]) {
      const sg = g.createRadialGradient(cx, h, r * 0.15, cx, h, r);
      sg.addColorStop(0, "rgba(255, 255, 255, 0.78)");
      sg.addColorStop(0.6, "rgba(220, 240, 250, 0.45)");
      sg.addColorStop(1, "rgba(220, 240, 250, 0)");
      g.fillStyle = sg;
      g.beginPath();
      g.ellipse(cx, h, r, r * 0.36, 0, Math.PI, TAU);
      g.fill();
    }

    drawTreeOnCanvas(g, lx, baseY, treeH, treeW, this.treeBulbs);
    drawTreeOnCanvas(g, rx, baseY + 4, treeH * 0.95, treeW * 0.95, this.treeBulbs);

    // Wrapped gifts stacked at the base of the left & right trees
    const s = clamp(w / 840, 0.70, 1.18);
    drawGiftBox(g, lx - 44 * s, baseY - 24 * s, 58 * s, 46 * s, "#d62839", "#ffd147", -0.05);
    drawGiftBox(g, lx + 42 * s, baseY - 20 * s, 54 * s, 42 * s, "#1f8a4c", "#f5c542", 0.05);
    drawGiftBox(g, lx + 2 * s,  baseY - 12 * s, 50 * s, 35 * s, "#e6a825", "#c81e2b", 0.0);

    drawGiftBox(g, rx + 42 * s, baseY - 24 * s, 60 * s, 46 * s, "#c81e2b", "#ffe070", 0.05);
    drawGiftBox(g, rx - 42 * s, baseY - 18 * s, 52 * s, 40 * s, "#1b7843", "#ffd147", -0.05);
    drawGiftBox(g, rx - 2 * s,  baseY - 12 * s, 48 * s, 34 * s, "#2a6fb8", "#fff5d6", 0.02);
  }

  _flake(anywhere) {
    return { x: rand(0, this.W), y: anywhere ? rand(0, this.H) : -10, r: rand(1.2, 4.2), vy: rand(24, 70), ph: rand(0, TAU), sw: rand(0.4, 1.2), a: rand(0.5, 0.95) };
  }

  flash(x, y, a = 0.8) { this.flashX = x; this.flashY = y; this.flashA = Math.max(this.flashA, a); }

  burst(x, y, power = 1) {
    const n = Math.round(70 * power);
    for (let i = 0; i < n && this.parts.length < 360; i++) {
      const a = rand(0, TAU), sp = rand(80, 500) * power, snow = Math.random() < 0.45;
      this.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120, life: 0, max: rand(0.9, 1.9), size: snow ? rand(2, 5) : rand(5, 12), snow, rot: rand(0, TAU), vr: rand(-4, 4), c: Math.random() < 0.5 ? "#ffe08a" : "#ffffff" });
    }
    this.flash(x, y, 0.8);
  }

  sparkleRect(cx, cy, w, h, n = 1) {
    for (let i = 0; i < n && this.parts.length < 360; i++) {
      const side = Math.random() * 4 | 0, u = Math.random() - 0.5, e = rand(-0.08, 0.14);
      const x = side < 2 ? cx + u * w : cx + (side === 2 ? -0.5 - e : 0.5 + e) * w;
      const y = side < 2 ? cy + (side === 0 ? -0.5 - e : 0.5 + e) * h : cy + u * h;
      this.parts.push({ x, y, vx: rand(-20, 20), vy: rand(-40, 10), life: 0, max: rand(0.7, 1.4), size: rand(6, 14), snow: false, rot: rand(0, TAU), vr: rand(-2, 2), c: Math.random() < 0.6 ? "#ffe9a6" : "#ffffff" });
    }
  }

  setMarkers(list) { this.markers = list; }
  setHands(h) { this.hands = h; }

  update(dt) {
    this.time += dt;
    for (const f of this.flakes) {
      f.y += f.vy * dt; f.x += Math.sin(this.time * f.sw + f.ph) * 18 * dt;
      if (f.y > this.H + 10) Object.assign(f, this._flake(false));
    }
    let k = 0;
    for (const p of this.parts) {
      p.life += dt; if (p.life >= p.max) continue;
      p.vx *= 0.985; p.vy += (p.snow ? 90 : 140) * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      this.parts[k++] = p;
    }
    this.parts.length = k;
    this.flashA = Math.max(0, this.flashA - dt * 1.6);
    this._updateSantaTrail(dt);
  }

  _santaPose(t) {
    const cycle = 14; // 11s flight + 3s brief pause
    const pass = Math.floor(t / cycle);
    const local = (t % cycle) / 11;
    if (local > 1) return null;
    const dir = pass % 2 === 0 ? 1 : -1;
    const sc = clamp(this.W / 1100, 0.52, 0.95);
    const sw = 360 * sc, sh = 135 * sc;
    const span = this.W + sw + 80;
    const x = dir > 0 ? (-sw * 0.5 - 40) + local * span : (this.W + sw * 0.5 + 40) - local * span;
    const baseY = this.H * 0.14;
    const wave = Math.sin(local * Math.PI * 3.5);
    const y = baseY + wave * Math.min(28, this.H * 0.045);
    const tilt = Math.cos(local * Math.PI * 3.5) * 0.09 * dir;
    return { x, y, sw, sh, dir, tilt };
  }

  _updateSantaTrail(dt) {
    const s = this._santaPose(this.time);
    if (!s) return;
    this.santaTrailAcc += dt * 10;
    while (this.santaTrailAcc >= 1 && this.parts.length < 360) {
      this.santaTrailAcc--;
      const tailX = s.x - s.dir * s.sw * 0.34;
      this.parts.push({
        x: tailX + rand(-8, 8),
        y: s.y + rand(-6, 12),
        vx: -s.dir * rand(18, 45),
        vy: rand(-12, 18),
        life: 0, max: rand(0.6, 1.15), size: rand(4, 9), snow: false, rot: rand(0, TAU), vr: rand(-3, 3),
        c: Math.random() < 0.7 ? "#ffe47a" : "#ffffff",
      });
    }
  }

  draw() {
    const g = this.g, t = this.time;
    g.clearRect(0, 0, this.W, this.H);

    // Side Christmas trees + gifts (pre-rendered) + twinkling tree bulbs
    g.drawImage(this.decorCanvas, 0, 0, this.W, this.H);
    for (const b of this.treeBulbs) {
      const br = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2.8 + b.ph));
      g.globalCompositeOperation = "lighter"; g.globalAlpha = br * 0.8;
      g.drawImage(this.bulbs[b.ci], b.x - 16, b.y - 16, 32, 32);
      g.globalCompositeOperation = "source-over"; g.globalAlpha = 0.7 + 0.3 * br;
      const [r, gg, bb] = BULBS[b.ci];
      g.fillStyle = `rgb(${r},${gg},${bb})`;
      g.beginPath(); g.arc(b.x, b.y, b.r, 0, TAU); g.fill();
    }
    g.globalAlpha = 1;

    // Flying Santa sleigh
    const santa = this._santaPose(t);
    if (santa) {
      g.save();
      g.translate(santa.x, santa.y);
      g.rotate(santa.tilt);
      g.scale(santa.dir, 1);
      g.drawImage(this.santaSprite, -santa.sw / 2, -santa.sh / 2, santa.sw, santa.sh);
      g.restore();
    }

    this._lights(g, t);
    for (const o of this.orns) this._ornament(g, o, t);
    for (const s of this.stars) {
      const tw = 0.5 + 0.5 * Math.sin(t * s.sp + s.ph);
      g.globalAlpha = 0.15 + 0.75 * tw * tw; g.fillStyle = s.c; star(g, s.x, s.y, s.r * (0.6 + 0.4 * tw), s.ph + t * 0.2);
    }
    g.globalAlpha = 1; g.fillStyle = "#fff";
    for (const f of this.flakes) { g.globalAlpha = f.a; g.beginPath(); g.arc(f.x, f.y, f.r, 0, TAU); g.fill(); }
    for (const p of this.parts) {
      const l = 1 - p.life / p.max; g.globalAlpha = Math.min(1, l * 1.6); g.fillStyle = p.c;
      if (p.snow) { g.beginPath(); g.arc(p.x, p.y, p.size, 0, TAU); g.fill(); } else star(g, p.x, p.y, p.size * (0.4 + 0.6 * l), p.rot);
    }
    g.globalAlpha = 1;
    if (this.flashA > 0.01) {
      const r = Math.max(this.W, this.H) * 0.7, gr = g.createRadialGradient(this.flashX, this.flashY, 0, this.flashX, this.flashY, r);
      gr.addColorStop(0, `rgba(255,244,200,${this.flashA})`); gr.addColorStop(1, "rgba(255,244,200,0)");
      g.globalCompositeOperation = "lighter"; g.fillStyle = gr; g.fillRect(0, 0, this.W, this.H); g.globalCompositeOperation = "source-over";
    }
    for (const m of this.markers) {
      const pulse = 1 + 0.15 * Math.sin(t * 8);
      g.strokeStyle = m.color; g.lineWidth = 3; g.shadowColor = m.color; g.shadowBlur = 12;
      g.beginPath(); g.arc(m.x, m.y, m.r * pulse, 0, TAU); g.stroke();
      g.shadowBlur = 0; g.fillStyle = m.color; g.beginPath(); g.arc(m.x, m.y, 4, 0, TAU); g.fill();
    }
    if (this.debug && this.hands) {
      g.fillStyle = "#00e5ff";
      for (const h of [this.hands.left, this.hands.right]) if (h) for (const p of h.pts) { g.beginPath(); g.arc(p.x, p.y, 3, 0, TAU); g.fill(); }
    }
  }

  _lights(g, t) {
    const swags = Math.max(2, Math.round(this.W / 260)), sw = this.W / swags, sag = 30;
    let n = 0;
    g.lineWidth = 2; g.strokeStyle = "rgba(10,50,30,.9)";
    for (let s = 0; s < swags; s++) {
      const x0 = s * sw;
      g.beginPath(); g.moveTo(x0, 4); g.quadraticCurveTo(x0 + sw / 2, 4 + sag * 2, x0 + sw, 4); g.stroke();
      const count = Math.max(4, Math.round(sw / 46));
      for (let i = 0; i <= count; i++, n++) {
        const u = i / count, x = x0 + u * sw, y = 4 + sag * 2 * 2 * u * (1 - u);
        const ci = n % 4, br = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2.6 + n * 1.7));
        g.globalCompositeOperation = "lighter"; g.globalAlpha = br; g.drawImage(this.bulbs[ci], x - 20, y - 12, 40, 40);
        g.globalCompositeOperation = "source-over"; g.globalAlpha = 0.55 + 0.45 * br;
        const [r, gg, b] = BULBS[ci]; g.fillStyle = `rgb(${r},${gg},${b})`;
        g.beginPath(); g.ellipse(x, y + 8, 4.5, 7, 0, 0, TAU); g.fill();
      }
    }
    g.globalAlpha = 1;
  }

  _ornament(g, o, t) {
    const x = o.x + Math.sin(t * o.sp + o.ph) * 10, y = o.y + Math.cos(t * o.sp * 0.8 + o.ph) * 14;
    g.globalAlpha = 0.92;
    g.fillStyle = "#e6c35c"; g.fillRect(x - 4, y - o.r - 6, 8, 6);
    const gr = g.createRadialGradient(x - o.r * 0.35, y - o.r * 0.35, o.r * 0.1, x, y, o.r);
    gr.addColorStop(0, "#fff"); gr.addColorStop(0.25, o.c); gr.addColorStop(1, "rgba(0,0,0,.55)");
    g.fillStyle = o.c; g.beginPath(); g.arc(x, y, o.r, 0, TAU); g.fill();
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, o.r, 0, TAU); g.fill();
    g.globalAlpha = 1;
  }
}

function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
