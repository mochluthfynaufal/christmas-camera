// 12 procedural 3D Christmas hats built with Three.js, inspired by the user's reference sheet.
// Every hat shares a unified head-brim coordinate frame:
//   - Brim sits around y = 0, radius ~0.52 (scaled by faceWidth * 1.24 in FaceTracker)
//   - Pivot sits at z = -0.18 inside the head so yaw/pitch rotation wraps naturally.
import * as THREE from "three";

export const HAT_CATALOG = [
  { id: "trees-lights",   name: "Trees & Lights" },
  { id: "jingle-elf",     name: "Jingle Elf" },
  { id: "classic-bold",   name: "Classic Bold" },
  { id: "classic-cozy",   name: "Classic Santa" },
  { id: "frost-santa",    name: "Frosty Santa" },
  { id: "tall-elf",       name: "Tall Elf" },
  { id: "reindeer-santa", name: "Reindeer Santa" },
  { id: "antler-beanie",  name: "Antler Beanie" },
  { id: "holly-snow",     name: "Holly & Snow" },
  { id: "striped-plush",  name: "Striped Plush" },
  { id: "polka-pastel",   name: "Pastel Dots" },
  { id: "ho-ho-ho",       name: "HO-HO-HO" },
];

const matPhong = (color, shininess = 24, emissive = 0x000000, extra = {}) =>
  new THREE.MeshPhongMaterial({ color, shininess, emissive, ...extra });

const matSoft = (color, roughness = 0.92, emissive = 0x161616) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.02, emissive });

/** Creates a curved tapering cone along a 3D spline. */
function makeCone(points, baseRadius, tipRadius, colorOrMat, { ovalZ = 0.88, power = 0.85, radialSegs = 20, tubularSegs = 24 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const pos = [], uvs = [], idx = [];
  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    const p = curve.getPointAt(t);
    const r = baseRadius * Math.pow(1 - t, power) + tipRadius;
    const n = frames.normals[i], b = frames.binormals[i];
    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const a = u * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      pos.push(
        p.x + (n.x * c + b.x * s) * r,
        p.y + (n.y * c + b.y * s) * r,
        p.z + (n.z * c + b.z * s) * r * ovalZ,
      );
      uvs.push(u, t);
    }
  }
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * (radialSegs + 1) + j;
      const b = a + radialSegs + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = typeof colorOrMat === "number"
    ? matPhong(colorOrMat, 18, 0x260408, { side: THREE.DoubleSide })
    : colorOrMat;
  return { mesh: new THREE.Mesh(geo, mat), tip: curve.getPointAt(1), curve };
}

/** Smooth torus brim lying horizontally around the head. */
function makeBrim(radius = 0.50, tube = 0.11, color = 0xffffff, zScale = 0.86) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 12, 32), matSoft(color, 0.95, 0x262626));
  m.rotation.x = Math.PI / 2;
  m.scale.set(1, zScale, 1);
  return m;
}

/** Cloud-like multi-puff fluffy brim. */
function makeFluffyBrim(radius = 0.50, count = 16, puffR = 0.125, color = 0xffffff, zScale = 0.86) {
  const g = new THREE.Group();
  const m = matSoft(color, 1.0, 0x282828);
  const sphere = new THREE.SphereGeometry(puffR, 10, 8);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const p = new THREE.Mesh(sphere, m);
    const jitter = 1 + (i % 2 ? 0.06 : -0.05);
    p.position.set(Math.cos(a) * radius * jitter, (i % 2 ? 0.015 : -0.015), Math.sin(a) * radius * zScale * jitter);
    p.scale.set(1.05, 0.92, 1.05);
    g.add(p);
  }
  return g;
}

/** Fluffy pom-pom ball. */
function makePom(pos, r = 0.13, color = 0xffffff) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 16), matSoft(color, 1.0, 0x282828));
  m.position.copy(pos);
  return m;
}

/** Jagged elf collar brim with pointed triangular tips. */
function makeElfBrim(radius = 0.50, points = 8, color = 0x238b3c, tipBallColor = null) {
  const g = new THREE.Group();
  const greenMat = matPhong(color, 22, 0x06240c, { side: THREE.DoubleSide });
  const band = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.96, radius * 1.03, 0.16, 36, 1, true), greenMat);
  band.position.y = 0.06;
  band.scale.set(1, 1, 0.86);
  g.add(band);

  const rim = makeBrim(radius, 0.045, color, 0.86);
  rim.material = greenMat;
  g.add(rim);

  const spikeGeo = new THREE.ConeGeometry(0.11, 0.24, 5);
  const ballGeo = new THREE.SphereGeometry(0.042, 12, 10);
  const ballMat = tipBallColor !== null ? matPhong(tipBallColor, 95, 0x423000) : null;

  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2 + 0.2;
    const x = Math.cos(a) * radius * 0.98;
    const z = Math.sin(a) * radius * 0.86 * 0.98;
    const sp = new THREE.Mesh(spikeGeo, greenMat);
    sp.position.set(x, 0.19, z);
    sp.rotation.z = -Math.cos(a) * 0.28;
    sp.rotation.x = Math.sin(a) * 0.28;
    g.add(sp);
    if (ballMat) {
      const b = new THREE.Mesh(ballGeo, ballMat);
      b.position.set(x * 1.06, 0.30, z * 1.06);
      g.add(b);
    }
  }
  return g;
}

/** 3D branched reindeer antler pair. */
function makeAntler(side = 1) {
  const antler = new THREE.Group();
  const brown = matPhong(0x7c461f, 20, 0x1a0c04);
  const cyl = (r1, r2, h) => new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, 10), brown);

  const stem = cyl(0.032, 0.045, 0.56);
  stem.position.set(0.06 * side, 0.26, 0);
  stem.rotation.z = -0.34 * side;
  antler.add(stem);

  const tipCap = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), brown);
  tipCap.position.set(0.15 * side, 0.52, 0);
  antler.add(tipCap);

  const b1 = cyl(0.022, 0.030, 0.24);
  b1.position.set(-0.02 * side, 0.26, 0.02);
  b1.rotation.z = 0.52 * side;
  antler.add(b1);
  const b1Cap = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), brown);
  b1Cap.position.set(-0.08 * side, 0.36, 0.02);
  antler.add(b1Cap);

  const b2 = cyl(0.020, 0.028, 0.24);
  b2.position.set(0.20 * side, 0.34, 0);
  b2.rotation.z = -0.82 * side;
  antler.add(b2);
  const b2Cap = new THREE.Mesh(new THREE.SphereGeometry(0.020, 10, 8), brown);
  b2Cap.position.set(0.29 * side, 0.41, 0);
  antler.add(b2Cap);

  return antler;
}

/** 3D 5-pointed star mesh. */
function makeStarMesh(rOuter = 0.11, depth = 0.04, color = 0xffe46b) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? rOuter : rOuter * 0.45;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2 });
  geo.center();
  return new THREE.Mesh(geo, matPhong(color, 90, 0x3b2c00));
}

function makePineTree(scale = 1) {
  const g = new THREE.Group();
  const green = matPhong(0x137a3a, 24, 0x03220d);
  for (let i = 0; i < 2; i++) {
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.11 - i * 0.025, 0.16, 8), green);
    c.position.y = i * 0.09;
    g.add(c);
  }
  g.scale.setScalar(scale);
  return g;
}

function makeHoHoHoTexture() {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 512;
  const g = c.getContext("2d");
  g.fillStyle = "#d61e2b";
  g.fillRect(0, 0, 512, 512);
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = "900 72px 'Nunito', system-ui, sans-serif";
  g.lineWidth = 10;
  g.strokeStyle = "#1a0608";
  g.fillStyle = "#ffffff";
  const lines = ["HO-", "HO-", "HO"];
  lines.forEach((txt, idx) => {
    const x = 132; // faces front of cone (uv.x ~ 0.25)
    const y = 340 - idx * 92;
    g.strokeText(txt, x, y);
    g.fillText(txt, x, y);
  });
  return new THREE.CanvasTexture(c);
}

function makeStripedTexture() {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#c81928";
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = "#196d34";
  g.fillRect(0, 72, 256, 48);
  g.fillRect(0, 172, 256, 38);
  g.fillStyle = "rgba(255,215,100,0.35)";
  g.fillRect(0, 70, 256, 4);
  g.fillRect(0, 120, 256, 4);
  return new THREE.CanvasTexture(c);
}

export function buildHat3D(hatId) {
  const hat = new THREE.Group();

  switch (hatId) {
    case "trees-lights": {
      // #1: Red Santa hat with 2 front pine trees + glowing colored lights around the brim
      const { mesh, tip } = makeCone([[0, 0, 0], [0.02, 0.48, -0.02], [0.22, 0.80, -0.05], [0.56, 0.68, -0.06], [0.70, 0.44, -0.05]], 0.48, 0.03, 0xdd2230);
      hat.add(mesh);
      hat.add(makeBrim(0.50, 0.11, 0xffffff));
      hat.add(makePom(tip.clone().add(new THREE.Vector3(0.03, -0.05, 0)), 0.12));

      // Front mini pine trees
      for (const tx of [-0.15, 0.13]) {
        const tree = makePineTree(1.0);
        tree.position.set(tx, 0.24, 0.36);
        tree.rotation.x = -0.25;
        hat.add(tree);
      }
      // Gold star speckles
      const starMat = matPhong(0xffd74a, 90, 0x553b00);
      for (const [sx, sy, sz] of [[0, 0.48, 0.29], [-0.22, 0.40, 0.26], [0.22, 0.42, 0.26]]) {
        const sp = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), starMat);
        sp.position.set(sx, sy, sz);
        hat.add(sp);
      }
      // Fairy light bulbs around the front brim
      const bulbColors = [0xff3344, 0x33e066, 0xffd038, 0x45d8ff];
      const wire = new THREE.Mesh(new THREE.TorusGeometry(0.59, 0.012, 8, 42), matPhong(0x1b1b1b, 10));
      wire.rotation.x = Math.PI / 2;
      wire.scale.set(1, 0.86, 1);
      hat.add(wire);
      for (let i = 0; i < 8; i++) {
        const a = Math.PI * 0.12 + (i / 7) * Math.PI * 0.76;
        const c = bulbColors[i % bulbColors.length];
        const bulb = new THREE.Mesh(
          new THREE.SphereGeometry(0.042, 12, 10),
          new THREE.MeshPhongMaterial({ color: c, emissive: c, emissiveIntensity: 0.75, shininess: 100 }),
        );
        bulb.scale.set(0.85, 1.25, 0.85);
        bulb.position.set(Math.cos(a) * 0.59, -0.02, Math.sin(a) * 0.59 * 0.86);
        hat.add(bulb);
      }
      break;
    }

    case "jingle-elf": {
      // #2: Low cozy red elf crown with jagged green cuff + gold balls + jingle bell tip
      const { mesh, tip } = makeCone([[0, 0.02, 0], [0.05, 0.36, -0.02], [0.34, 0.44, -0.04], [0.68, 0.22, -0.04], [0.84, 0.06, -0.02]], 0.46, 0.03, 0xd81f2e);
      hat.add(mesh);
      hat.add(makeElfBrim(0.50, 9, 0x268a38, 0xf6c93b));
      const bell = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 16), matPhong(0xf8ca34, 110, 0x453200));
      bell.position.copy(tip).add(new THREE.Vector3(0.04, -0.04, 0));
      hat.add(bell);
      break;
    }

    case "classic-bold": {
      // #3: Chunky classic Santa hat tilting playfully left
      const { mesh, tip } = makeCone([[0, 0, 0], [-0.04, 0.46, -0.02], [-0.22, 0.76, -0.06], [-0.52, 0.62, -0.06], [-0.62, 0.28, -0.02]], 0.48, 0.035, 0xde1f2c);
      hat.add(mesh);
      hat.add(makeBrim(0.51, 0.135, 0xffffff));
      hat.add(makePom(tip.clone().add(new THREE.Vector3(0, -0.06, 0)), 0.125));
      break;
    }

    case "classic-cozy": {
      // #4: Classic hand-styled crimson Santa hat with fluffy brim
      const { mesh, tip } = makeCone([[0, 0, 0], [-0.03, 0.48, -0.03], [-0.26, 0.80, -0.07], [-0.56, 0.56, -0.06], [-0.66, 0.18, -0.02]], 0.48, 0.03, 0xcf1b28);
      hat.add(mesh);
      hat.add(makeFluffyBrim(0.50, 22, 0.125, 0xfafafa));
      hat.add(makePom(tip.clone().add(new THREE.Vector3(0, -0.06, 0)), 0.135));
      break;
    }

    case "frost-santa": {
      // #5: Soft pastel-coral Santa hat with extra-cloudlike snow brim
      const { mesh, tip } = makeCone([[0, 0, 0], [0.02, 0.45, -0.02], [0.22, 0.78, -0.05], [0.50, 0.56, -0.05], [0.64, 0.18, -0.02]], 0.48, 0.035, 0xe84a56);
      hat.add(mesh);
      hat.add(makeFluffyBrim(0.50, 24, 0.135, 0xfff8f8));
      hat.add(makePom(tip.clone().add(new THREE.Vector3(0.02, -0.06, 0)), 0.14, 0xfff8f8));
      break;
    }

    case "tall-elf": {
      // #6: Tall perky red elf hat with high upturned green cuff & green pom
      const { mesh, tip } = makeCone([[0, 0.04, 0], [0, 0.62, -0.02], [0.06, 1.06, -0.03], [0.28, 1.24, -0.02], [0.52, 1.04, 0.02]], 0.47, 0.03, 0xde1d2b);
      hat.add(mesh);
      hat.add(makeElfBrim(0.50, 7, 0x1d883f, null));
      hat.add(makePom(tip.clone().add(new THREE.Vector3(0.02, -0.04, 0)), 0.115, 0x229346));
      break;
    }

    case "reindeer-santa": {
      // #7: Santa hat with big 3D antlers & dangling red/green Christmas baubles
      const { mesh, tip } = makeCone([[0, 0, 0], [-0.02, 0.44, -0.02], [-0.14, 0.68, -0.05], [-0.36, 0.58, -0.04]], 0.46, 0.03, 0xd8202c);
      hat.add(mesh);
      hat.add(makeFluffyBrim(0.50, 22, 0.115, 0xfff6e5));
      hat.add(makePom(tip.clone().add(new THREE.Vector3(-0.02, -0.02, 0)), 0.10, 0xfff6e5));

      for (const side of [-1, 1]) {
        const ant = makeAntler(side);
        ant.position.set(0.42 * side, 0.08, -0.04);
        hat.add(ant);
        const orbColor = side < 0 ? 0x28a44a : 0xe02838;
        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 14), matPhong(orbColor, 100, 0x181818));
        orb.position.set(0.69 * side, 0.14, 0.02);
        hat.add(orb);
      }
      break;
    }

    case "antler-beanie": {
      // #8: Cozy red knitted dome beanie with ribbed cream cuff, top pom & antlers
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.48, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.54),
        matPhong(0xd61e2b, 16, 0x280406, { side: THREE.DoubleSide }),
      );
      dome.scale.set(1, 0.95, 0.88);
      hat.add(dome);
      hat.add(makeBrim(0.49, 0.12, 0xfff1dc));
      // Vertical knit ribs on front cuff
      const ribMat = matPhong(0xd6bfa2, 10);
      for (let i = -5; i <= 5; i++) {
        const a = Math.PI / 2 + i * 0.18;
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.16, 0.02), ribMat);
        rib.position.set(Math.cos(a) * 0.57, 0.0, Math.sin(a) * 0.57 * 0.86);
        rib.rotation.y = -a + Math.PI / 2;
        hat.add(rib);
      }
      // Front snowflake medallions
      for (const sx of [-0.18, 0, 0.18]) {
        const sf = makeStarMesh(0.048, 0.015, 0xfff5e6);
        sf.position.set(sx, 0.24, 0.37);
        hat.add(sf);
      }
      hat.add(makePom(new THREE.Vector3(0, 0.52, -0.02), 0.14, 0xfff4e6));
      for (const side of [-1, 1]) {
        const ant = makeAntler(side);
        ant.position.set(0.38 * side, 0.22, -0.03);
        hat.add(ant);
      }
      break;
    }

    case "holly-snow": {
      // #9: Deep crimson Santa hat with blush-white brim & 3D holly sprig
      const { mesh, tip } = makeCone([[0, 0, 0], [-0.02, 0.45, -0.02], [-0.18, 0.78, -0.04], [-0.46, 0.84, -0.04], [-0.60, 0.74, -0.03]], 0.48, 0.04, 0xb81224);
      hat.add(mesh);
      hat.add(makeFluffyBrim(0.50, 20, 0.12, 0xffecee));
      hat.add(makePom(tip.clone().add(new THREE.Vector3(-0.04, 0.02, 0)), 0.135, 0xffecee));

      // Holly leaves + berries on right brim
      const holly = new THREE.Group();
      holly.position.set(0.34, 0.14, 0.32);
      const leafMat = matPhong(0x1f853c, 35, 0x05240d);
      for (const ang of [0.4, -0.65]) {
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), leafMat);
        leaf.scale.set(1.5, 0.22, 0.65);
        leaf.rotation.z = ang;
        leaf.position.set(Math.cos(ang) * 0.06, Math.sin(ang) * 0.06, 0);
        holly.add(leaf);
      }
      const berryMat = matPhong(0xe61c2e, 95, 0x330408);
      for (const [bx, by, bz] of [[0, 0.02, 0.04], [0.05, -0.02, 0.04], [-0.04, -0.03, 0.04]]) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), berryMat);
        b.position.set(bx, by, bz);
        holly.add(b);
      }
      hat.add(holly);
      break;
    }

    case "striped-plush": {
      // #10: Red & forest-green striped plush Santa hat
      const tex = makeStripedTexture();
      tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.MeshPhongMaterial({ map: tex, shininess: 20, side: THREE.DoubleSide });
      const { mesh, tip } = makeCone([[0, 0, 0], [-0.04, 0.48, -0.02], [-0.26, 0.84, -0.05], [-0.56, 0.56, -0.05], [-0.66, 0.12, -0.02]], 0.49, 0.035, mat);
      hat.add(mesh);
      hat.add(makeFluffyBrim(0.51, 22, 0.13, 0xfafafa));
      hat.add(makePom(tip.clone().add(new THREE.Vector3(0, -0.05, 0)), 0.135));
      break;
    }

    case "polka-pastel": {
      // #11: Rosy-coral Santa hat with raised white polka dots & plush brim
      const { mesh, tip } = makeCone([[0, 0, 0], [0.02, 0.46, -0.02], [0.22, 0.78, -0.05], [0.46, 0.54, -0.05], [0.58, 0.16, -0.02]], 0.48, 0.035, 0xe85a68);
      hat.add(mesh);
      hat.add(makeFluffyBrim(0.50, 22, 0.145, 0xfff5f6));
      hat.add(makePom(tip.clone().add(new THREE.Vector3(0.02, -0.05, 0)), 0.15, 0xfff5f6));

      const dotMat = matSoft(0xffffff, 0.8, 0x333333);
      for (const [dx, dy, dz] of [[-0.22, 0.25, 0.31], [0.0, 0.34, 0.34], [0.22, 0.28, 0.30], [-0.10, 0.54, 0.22], [0.18, 0.58, 0.20], [0.36, 0.44, 0.15]]) {
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), dotMat);
        dot.position.set(dx, dy, dz);
        hat.add(dot);
      }
      break;
    }

    case "ho-ho-ho": {
      // #12: Tall red Santa hat with HO-HO-HO lettering, sparkle stars & star pom-pom
      const tex = makeHoHoHoTexture();
      tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.MeshPhongMaterial({ map: tex, shininess: 22, side: THREE.DoubleSide });
      const { mesh, tip } = makeCone([[0, 0, 0], [0, 0.60, -0.02], [0.08, 1.02, -0.04], [0.34, 1.12, -0.04], [0.54, 0.82, -0.02]], 0.47, 0.035, mat);
      hat.add(mesh);
      hat.add(makeBrim(0.50, 0.105, 0xffffff));

      const starPom = makeStarMesh(0.14, 0.05, 0xffffff);
      starPom.position.copy(tip).add(new THREE.Vector3(0.03, -0.05, 0.02));
      hat.add(starPom);

      for (const [sx, sy, sz] of [[-0.36, 0.56, 0.18], [0.34, 0.44, 0.18], [0, 1.08, 0.08]]) {
        const st = makeStarMesh(0.05, 0.015, 0xffe46b);
        st.position.set(sx, sy, sz);
        hat.add(st);
      }
      break;
    }
  }

  return hat;
}

/** Renders clean 3D thumbnail data-URLs for every hat in HAT_CATALOG for the picker bar. */
export function renderHatThumbnails() {
  const size = 128;
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setSize(size, size);
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xffffff, 1.65));
  const key = new THREE.DirectionalLight(0xfff4e2, 2.2);
  key.position.set(1.2, 2.0, 2.4);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xc2dcff, 0.8);
  fill.position.set(-1.5, 0.4, 1.5);
  scene.add(fill);

  const cam = new THREE.OrthographicCamera(-1.05, 1.05, 1.25, -0.85, -10, 10);
  const thumbs = {};

  for (const item of HAT_CATALOG) {
    const model = buildHat3D(item.id);
    // Frame bounding box cleanly inside the thumbnail
    const box = new THREE.Box3().setFromObject(model);
    const center = new THREE.Vector3(), sz = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(sz);
    const maxDim = Math.max(sz.x, sz.y, 1);
    const sc = 1.62 / maxDim;
    model.scale.setScalar(sc);
    model.position.set(-center.x * sc, 0.2 - center.y * sc, -center.z * sc);
    model.rotation.set(0.18, -0.25, 0);

    scene.add(model);
    renderer.render(scene, cam);
    thumbs[item.id] = renderer.domElement.toDataURL("image/png");
    scene.remove(model);
  }

  renderer.dispose();
  if (typeof renderer.forceContextLoss === "function") renderer.forceContextLoss();
  return thumbs;
}
