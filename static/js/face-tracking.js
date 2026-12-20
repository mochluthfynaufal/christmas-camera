// MediaPipe FaceLandmarker + selectable 3D Three.js Christmas hats fitted snugly on the head.
import * as THREE from "three";
import { FaceLandmarker } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs";
import { OneEuro, clamp, damp, dampAngle, easeOutBack } from "./smoothing.js";
import { HAT_CATALOG, buildHat3D } from "./hats3d.js";

const MODEL_URL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const HAT_WIDTH = 1.28;   // hat brim width relative to face width
const HAT_LIFT = -0.025;  // sit snugly down on the hairline/forehead top
const HAT_Z = -150;       // behind the hand/gift plane so raised hands never clip behind the hat

export class FaceTracker {
  constructor(camera, scene) {
    this.camera = camera; this.landmarker = null; this.lastVideoTime = -1; this.frames = 0;
    this.hat = new THREE.Group();

    // Invisible depth-only head occluder: hides the back half of the hat behind the user's real head
    // so the hat looks worn & tucked back on the crown rather than floating in front of the face.
    const occluder = new THREE.Mesh(
      new THREE.SphereGeometry(1, 24, 18),
      new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true }),
    );
    occluder.scale.set(0.38, 0.50, 0.42);
    occluder.position.set(0, -0.32, -0.36);
    occluder.renderOrder = 1;
    this.hat.add(occluder);

    // Shift & tilt the 3D hat back onto the crown of the head.
    this.pivot = new THREE.Group();
    this.pivot.position.set(0, -0.02, -0.34);
    this.pivot.rotation.x = -0.16;
    this.hat.add(this.pivot);
    this.hat.visible = false;
    scene.add(this.hat);

    this.models = new Map();
    this.currentHatId = HAT_CATALOG[0].id;
    this.switchPop = 1;

    this.filters = Array.from({ length: 8 }, () => new OneEuro(1.6, 0.05));
    this.target = null; this.lastSeen = -9; this.detected = false; this.appearT = 0; this.hasPose = false;
    this.cur = { x: 0, y: 0, w: 100, roll: 0, yaw: 0, pitch: 0 };

    this.setHat(this.currentHatId, false);
  }

  async init(vision) {
    const make = (delegate) => FaceLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: MODEL_URL, delegate },
      runningMode: "VIDEO", numFaces: 1,
      minFaceDetectionConfidence: 0.6, minFacePresenceConfidence: 0.6, minTrackingConfidence: 0.6,
    });
    try { this.landmarker = await make("GPU"); } catch (e) { this.landmarker = await make("CPU"); }
  }

  setHat(hatId, animate = true) {
    const item = HAT_CATALOG.find((h) => h.id === hatId) || HAT_CATALOG[0];
    this.currentHatId = item.id;
    if (animate) this.switchPop = 0.25;

    let model = this.models.get(item.id);
    if (!model) {
      model = buildHat3D(item.id);
      model.traverse((obj) => {
        if (obj.isMesh) obj.renderOrder = 2;
      });
      this.models.set(item.id, model);
    }
    this.pivot.clear();
    this.pivot.add(model);
  }

  /** Run face landmark detection when scheduled on this video frame. */
  detect(video, nowMs) {
    if (!this.landmarker || video.readyState < 2 || video.currentTime === this.lastVideoTime) return;
    this.lastVideoTime = video.currentTime;
    const res = this.landmarker.detectForVideo(video, nowMs);
    const lm = res.faceLandmarks && res.faceLandmarks[0];
    if (lm) this._measure(lm, nowMs / 1000);
  }

  _measure(lm, t) {
    const f = this.filters, P = (i) => this.camera.toScreen(lm[i].x, lm[i].y);
    let a = P(234), b = P(454);                    // cheeks / temples
    if (a.x > b.x) [a, b] = [b, a];                // a = screen-left, b = screen-right
    const top = P(10), nose = P(1);
    a = { x: f[0].filter(a.x, t), y: f[1].filter(a.y, t) }; b = { x: f[2].filter(b.x, t), y: f[3].filter(b.y, t) };
    const tp = { x: f[4].filter(top.x, t), y: f[5].filter(top.y, t) }, ns = { x: f[6].filter(nose.x, t), y: f[7].filter(nose.y, t) };

    const w = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const rx = (b.x - a.x) / w, ry = (b.y - a.y) / w;          // head "right" in screen space (y down)
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const dx = ns.x - mid.x, dy = ns.y - mid.y;
    this.target = {
      x: tp.x + ry * HAT_LIFT * w,                              // up vector in screen space = (ry, -rx)
      y: tp.y - rx * HAT_LIFT * w,
      w,
      roll: Math.atan2(-ry, rx),
      yaw: clamp(((dx * rx + dy * ry) / w) * 2.4, -0.9, 0.9),
      pitch: clamp(((dx * -ry + dy * rx) / w - 0.06) * 2.0, -0.5, 0.5),
    };
    this.lastSeen = t; this.detected = true;
  }

  update(dt, nowSec, H) {
    if (nowSec - this.lastSeen > 0.6) this.detected = false;
    this.appearT = clamp(this.appearT + (this.detected ? dt / 0.7 : -dt / 0.25), 0, 1);
    this.switchPop = clamp(this.switchPop + dt / 0.28, 0, 1);
    this.hat.visible = this.appearT > 0.001 && !!this.target;
    if (!this.hat.visible) { this.hasPose = false; return; }

    const g = this.target, c = this.cur;
    if (!this.hasPose) { Object.assign(c, g); this.hasPose = true; }
    else {
      const k = 26;
      c.x = damp(c.x, g.x, k, dt); c.y = damp(c.y, g.y, k, dt); c.w = damp(c.w, g.w, 18, dt);
      c.roll = dampAngle(c.roll, g.roll, k, dt); c.yaw = damp(c.yaw, g.yaw, 16, dt); c.pitch = damp(c.pitch, g.pitch, 16, dt);
    }
    const pop = easeOutBack(this.appearT) * (0.75 + 0.25 * easeOutBack(this.switchPop));
    this.hat.position.set(c.x, H - c.y, HAT_Z);
    this.hat.scale.setScalar(Math.max(c.w * HAT_WIDTH * pop, 0.001));
    this.hat.rotation.set(c.pitch, c.yaw, c.roll, "ZYX");
  }

  hide() { this.detected = false; this.appearT = 0; this.hat.visible = false; this.hasPose = false; }
}
