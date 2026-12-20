// MediaPipe HandLandmarker: left/right assignment, smoothing, palm & menadah (palm-up) geometry.
import { HandLandmarker } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs";
import { OneEuro, clamp } from "./smoothing.js";

const MODEL_URL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
export const FINGERTIPS = [4, 8, 12, 16, 20];
const PALM_IDS = [0, 5, 9, 13, 17];
const KNUCKLE_IDS = [5, 9, 13, 17];
const FINGER_JOINTS = [[5, 6, 8], [9, 10, 12], [13, 14, 16], [17, 18, 20]];

const mean = (pts, ids) => ({
  x: ids.reduce((s, i) => s + pts[i].x, 0) / ids.length,
  y: ids.reduce((s, i) => s + pts[i].y, 0) / ids.length,
});
const dist3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));

class LandmarkFilter {
  constructor() {
    this.fx = Array.from({ length: 21 }, () => new OneEuro(1.4, 0.04));
    this.fy = Array.from({ length: 21 }, () => new OneEuro(1.4, 0.04));
    this.lastT = -9;
  }
  apply(pts, t) {
    if (t - this.lastT > 0.25) { this.fx.forEach((f) => f.reset()); this.fy.forEach((f) => f.reset()); }
    this.lastT = t;
    return pts.map((p, i) => ({ x: this.fx[i].filter(p.x, t), y: this.fy[i].filter(p.y, t), z: p.z }));
  }
}

/** Smallest distance (px) from any fingertip or the palm centre to (cx, cy). */
export function closestApproach(hand, cx, cy) {
  const probes = FINGERTIPS.map((i) => hand.pts[i]).concat([hand.palm]);
  return Math.min(...probes.map((p) => Math.hypot(p.x - cx, p.y - cy)));
}

export class HandTracker {
  constructor(camera) {
    this.camera = camera;
    this.landmarker = null;
    this.lastVideoTime = -1;
    this.result = { left: null, right: null };
    this.filters = { left: new LandmarkFilter(), right: new LandmarkFilter() };
    this.prev = { left: null, right: null };       // last palm + time per side
    // MediaPipe assumes a mirrored (selfie) image. We feed the raw frame, so labels
    // are normally swapped. Self-calibrates from two-hand frames; press H to force-swap.
    this.invert = true; this.votes = 0; this.manual = false;
  }

  async init(vision) {
    const make = (delegate) => HandLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: MODEL_URL, delegate },
      runningMode: "VIDEO", numHands: 2,
      minHandDetectionConfidence: 0.6, minHandPresenceConfidence: 0.6, minTrackingConfidence: 0.6,
    });
    try { this.landmarker = await make("GPU"); } catch (e) { this.landmarker = await make("CPU"); }
  }

  toggleHandedness() { this.invert = !this.invert; this.manual = true; }

  detect(video, nowMs) {
    if (!this.landmarker || video.readyState < 2 || video.currentTime === this.lastVideoTime) return this.result;
    this.lastVideoTime = video.currentTime;
    const res = this.landmarker.detectForVideo(video, nowMs);
    const t = nowMs / 1000;

    const raw = (res.landmarks || []).map((lm, i) => {
      const pts = lm.map((p) => ({ ...this.camera.toScreen(p.x, p.y), z: p.z }));
      const label = res.handednesses && res.handednesses[i] && res.handednesses[i][0] ? res.handednesses[i][0].categoryName : "Left";
      return { label, lm, pts, palm: mean(pts, PALM_IDS) };
    });

    const { left, right } = this._assign(raw, t);
    this.result = {
      left: left ? this._derive(this.filters.left.apply(left.pts, t), left.lm, "left") : null,
      right: right ? this._derive(this.filters.right.apply(right.pts, t), right.lm, "right") : null,
    };
    for (const side of ["left", "right"]) {
      const h = this.result[side];
      if (h) this.prev[side] = { x: h.palm.x, y: h.palm.y, t };
    }
    return this.result;
  }

  _assign(raw, t) {
    const W = this.camera.W;
    if (raw.length >= 2) {
      const [a, b] = raw;
      if (a.label !== b.label) {
        const L = a.label === "Left" ? a : b, R = L === a ? b : a;
        if (!this.manual && Math.abs(L.palm.x - R.palm.x) > W * 0.2) {
          this.votes = clamp(this.votes + (L.palm.x > R.palm.x ? 1 : -1), -40, 40);
          if (this.votes > 3) this.invert = true; else if (this.votes < -3) this.invert = false;
        }
        return this.invert ? { left: R, right: L } : { left: L, right: R };
      }
      // Same label twice: fall back to screen position (mirrored view: user's left is on screen-left).
      return a.palm.x < b.palm.x ? { left: a, right: b } : { left: b, right: a };
    }
    if (raw.length === 1) {
      const h = raw[0];
      let isLeft = (h.label === "Left") !== this.invert;
      // Continuity: if the palm sits right where the other side's hand just was, keep that identity.
      const other = this.prev[isLeft ? "right" : "left"], mine = this.prev[isLeft ? "left" : "right"];
      const near = (p) => p && t - p.t < 0.35 && Math.hypot(p.x - h.palm.x, p.y - h.palm.y) < W * 0.12;
      if (near(other) && !near(mine)) isLeft = !isLeft;
      return isLeft ? { left: h, right: null } : { left: null, right: h };
    }
    return { left: null, right: null };
  }

  _derive(pts, lm, side) {
    const palm = mean(pts, PALM_IDS), knuckles = mean(pts, KNUCKLE_IDS), wrist = pts[0];
    let ux = knuckles.x - wrist.x, uy = knuckles.y - wrist.y;
    const l = Math.hypot(ux, uy) || 1; ux /= l; uy /= l;
    const length = Math.hypot(pts[9].x - wrist.x, pts[9].y - wrist.y);
    const width = Math.hypot(pts[5].x - pts[17].x, pts[5].y - pts[17].y) * 1.3;
    const size = Math.max(length, width, 20);     // robust to foreshortening

    // Bentuk "meminta" (open/cupped palm facing up/forward to ask for/receive a gift):
    // 1. At least 3 fingers extended/cupped (not a fist or 1-finger point).
    let openFingers = 0;
    for (const [mcp, pip, tip] of FINGER_JOINTS) {
      const dTip = dist3(lm[tip], lm[0]), dPip = dist3(lm[pip], lm[0]), dMcp = dist3(lm[mcp], lm[0]);
      if (dTip > dPip * 0.90 && dTip > dMcp * 1.00) openFingers++;
    }
    // 2. Palm normal in mirrored screen space (pts.x, pts.y, lm.z * W) must point UP (-y)
    //    (side="left" => ny < 0 means palm faces up; side="right" => ny > 0 means palm faces up).
    const W = this.camera.W || 1280;
    const v1x = pts[5].x - pts[0].x,  v1y = pts[5].y - pts[0].y,  v1z = (lm[5].z - lm[0].z) * W;
    const v2x = pts[17].x - pts[0].x, v2y = pts[17].y - pts[0].y, v2z = (lm[17].z - lm[0].z) * W;
    const nx = v1y * v2z - v1z * v2y;
    const ny = v1z * v2x - v1x * v2z;
    const nz = v1x * v2y - v1y * v2x;
    const nLen = Math.hypot(nx, ny, nz) || 1;
    const palmUp = (side === "left" ? -ny : ny) / nLen;

    const tipsY = (pts[8].y + pts[12].y + pts[16].y + pts[20].y) / 4;
    const isMeminta = openFingers >= 3 && palmUp > 0.14 && tipsY <= wrist.y + size * 0.58;

    return {
      pts, palm, up: { x: ux, y: uy },
      size,
      angle: Math.atan2(ux, -uy),            // clockwise from screen-up
      tip: pts[8],
      isMeminta,
      isMenadah: isMeminta,
    };
  }
}
