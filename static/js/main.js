// Entry point: wires camera, MediaPipe trackers + background segmentation, 3D hats, gift & effects.
import * as THREE from "three";
import { FilesetResolver } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs";
import { CameraController } from "./camera.js";
import { HandTracker } from "./hand-tracking.js";
import { FaceTracker } from "./face-tracking.js";
import { GiftExperience } from "./gift-animation.js";
import { ChristmasEffects } from "./effects.js";
import { HAT_CATALOG, renderHatThumbnails } from "./hats3d.js";

const WASM_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
const $ = (id) => document.getElementById(id);
const el = {
  stage: $("stage"), video: $("video"), gl: $("gl"), fx: $("fx"), ring: $("ring"),
  hint: $("hint"), controls: $("controls"), start: $("start-screen"), loading: $("loading"),
  error: $("error"), hatPicker: $("hat-picker"),
  btnStart: $("btn-start"), btnReplay: $("btn-replay"),
  photoInput: $("photo-input"), photoPreview: $("photo-preview"), photoName: $("photo-name"),
  captionInput: $("caption-input"),
};

// ---- Three.js scene: orthographic camera in stage pixels (y up) so 2D tracking maps 1:1 ----
const renderer = new THREE.WebGLRenderer({ canvas: el.gl, alpha: true, antialias: true, powerPreference: "high-performance" });
renderer.setClearColor(0x000000, 0);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
const scene = new THREE.Scene();
const cam3d = new THREE.OrthographicCamera(0, 1, 1, 0, -1000, 1000);
scene.add(new THREE.AmbientLight(0xffffff, 1.6));
const key = new THREE.DirectionalLight(0xfff1dd, 2.4); key.position.set(0.4, 0.9, 1); scene.add(key);
const fill = new THREE.DirectionalLight(0xbfd8ff, 0.8); fill.position.set(-0.8, -0.2, 0.6); scene.add(fill);

const camera = new CameraController(el.video, el.stage);
const effects = new ChristmasEffects(el.fx);
const hands = new HandTracker(camera);
const face = new FaceTracker(camera, scene);
const gift = new GiftExperience(scene, effects);

function resize() {
  camera.resize();
  const { W, H } = camera;
  renderer.setSize(W, H, false);
  Object.assign(cam3d, { left: 0, right: W, top: H, bottom: 0 }); cam3d.updateProjectionMatrix();
  effects.resize(W, H);
  gift.setView(W, H);
}
window.addEventListener("resize", resize);
resize();

// ---- pre-camera gift photo & caption upload ----
let uploadedImg = null;
el.photoInput.addEventListener("change", () => {
  const file = el.photoInput.files && el.photoInput.files[0];
  if (!file) return;
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    uploadedImg = img;
    el.photoPreview.src = url;
    el.photoName.textContent = file.name;
  };
  img.src = url;
});

// ---- 3D hat selector bar ----
let selectedHatIdx = 0;
const thumbs = renderHatThumbnails();
const hatButtons = HAT_CATALOG.map((hat, idx) => {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "hat-btn" + (idx === 0 ? " active" : "");
  btn.title = `${idx + 1}. ${hat.name}`;
  btn.setAttribute("aria-label", `Select 3D hat ${idx + 1}: ${hat.name}`);
  const img = document.createElement("img");
  img.src = thumbs[hat.id];
  img.alt = hat.name;
  const num = document.createElement("span");
  num.textContent = idx + 1;
  btn.append(img, num);
  btn.addEventListener("click", () => selectHat(idx));
  el.hatPicker.appendChild(btn);
  return btn;
});

function selectHat(idx) {
  selectedHatIdx = (idx + HAT_CATALOG.length) % HAT_CATALOG.length;
  hatButtons.forEach((b, i) => b.classList.toggle("active", i === selectedHatIdx));
  hatButtons[selectedHatIdx].scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  face.setHat(HAT_CATALOG[selectedHatIdx].id);
}

// ---- startup ----
let modelsReady = false;
async function loadModels() {
  if (!modelsReady) {
    const vision = await FilesetResolver.forVisionTasks(WASM_URL);
    await Promise.all([hands.init(vision), face.init(vision)]);
    modelsReady = true;
  }
  const caption = (el.captionInput.value || "").trim() || "Merry Christmas!";
  await gift.setCustomPhoto(uploadedImg, caption);
}

async function startCamera() {
  gift.unlockAudio();
  el.error.classList.add("hidden");
  el.btnStart.disabled = true; el.loading.classList.remove("hidden");
  try {
    await loadModels();
    await camera.start();
    gift.startBgm(0.25);
    el.start.classList.add("hidden");
    el.controls.classList.remove("hidden");
    el.hatPicker.classList.remove("hidden");
    resize();
  } catch (err) {
    console.error(err);
    el.error.textContent = err.message || "Something went wrong while starting.";
    el.error.classList.remove("hidden");
    el.start.classList.remove("hidden");
  } finally {
    el.btnStart.disabled = false; el.loading.classList.add("hidden");
  }
}

el.btnStart.addEventListener("click", startCamera);
el.btnReplay.addEventListener("click", () => { gift.unlockAudio(); gift.reset(); });
window.addEventListener("pointerdown", () => gift.unlockAudio(), { once: true });
window.addEventListener("keydown", (e) => {
  if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
  if (e.key === "h" || e.key === "H") hands.toggleHandedness();   // fallback if left/right ever feel swapped
  if (e.key === "ArrowLeft") selectHat(selectedHatIdx - 1);
  if (e.key === "ArrowRight") selectHat(selectedHatIdx + 1);
});

// ---- HUD hint & progress ring ----
function updateHud(h) {
  let text = "";
  if (!camera.active) text = "";
  else if (gift.phase === "idle") {
    if (!gift.holderSide) {
      text = (h.left || h.right)
        ? "Open your palm facing up (pose meminta) to receive a gift"
        : "Hold out your hand, palm up (pose meminta), to receive a gift";
    } else if (gift.opener && !gift.armed && gift.prox < 0.85) {
      text = "Move your other hand away slightly, then touch the gift";
    } else {
      text = "Bring your other hand close to pop open the gift!";
    }
  } else if (gift.phase === "sequence" && !gift.canReplay) {
    text = "Opening your gift…";
  }
  el.hint.textContent = text;
  el.hint.classList.toggle("hidden", !text);

  const showRing = gift.ringProgress > 0.02 && gift.phase === "idle";
  if (showRing) {
    const { x, y, size } = gift.screen, d = size * 1.7;
    Object.assign(el.ring.style, { display: "block", left: `${x}px`, top: `${y}px`, width: `${d}px`, height: `${d}px` });
    el.ring.style.setProperty("--p", gift.ringProgress.toFixed(3));
  } else el.ring.style.display = "none";
  el.btnReplay.classList.toggle("hidden", !gift.canReplay);
}

// ---- main loop ----
let last = performance.now();
let lastVidTime = -1;
let vidFrame = 0;
function frame(nowMs) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (nowMs - last) / 1000); last = nowMs;
  let h = { left: null, right: null };
  if (camera.active) {
    const t = performance.now();
    const isNewFrame = el.video.readyState >= 2 && el.video.currentTime !== lastVidTime;
    if (isNewFrame) {
      lastVidTime = el.video.currentTime;
      vidFrame++;
      h = hands.detect(el.video, t);
      if (vidFrame % 2 === 0) face.detect(el.video, t);
    } else {
      h = hands.result;
    }
  }
  face.update(dt, nowMs / 1000, camera.H);
  gift.update(dt, h);

  effects.setHands(h);
  effects.setMarkers([]);
  effects.update(dt); effects.draw();
  renderer.render(scene, cam3d);
  updateHud(h);
}
requestAnimationFrame(frame);
