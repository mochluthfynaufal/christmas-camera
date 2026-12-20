// Merry Christmas background using the user's festive backdrop image + fast, smooth MediaPipe person segmentation.
import { ImageSegmenter } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs";

const SEG_MODEL = "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite";
const BG_IMAGE_URL = "/static/assets/christmas-bg.jpg";

export class ChristmasBackground {
  constructor(canvas, camera) {
    this.c = canvas;
    this.g = canvas.getContext("2d", { alpha: false });
    this.camera = camera;
    this.W = 1;
    this.H = 1;

    this.segmenter = null;
    this.personLabelIdx = 0;
    this.hasMask = false;
    this.lastVideoTime = -1;
    this.lastDrawTime = -1;
    this.dirty = true;

    this.bgImg = new Image();
    this.bgLoaded = false;
    this.bgImg.onload = () => {
      this.bgLoaded = true;
      this._renderStaticScene();
      this.dirty = true;
    };
    this.bgImg.src = BG_IMAGE_URL;

    this.sceneBuf = document.createElement("canvas");
    this.personBuf = document.createElement("canvas");
    this.personCtx = this.personBuf.getContext("2d");
    this.personScale = 1;
    this.maskBuf = document.createElement("canvas");
    this.maskCtx = this.maskBuf.getContext("2d");
    this.maskImg = null;
    this.emaMask = null;
    this.smoothMask = null;
  }

  async init(vision) {
    const make = (delegate) => ImageSegmenter.createFromOptions(vision, {
      baseOptions: { modelAssetPath: SEG_MODEL, delegate },
      runningMode: "VIDEO",
      outputCategoryMask: false,
      outputConfidenceMasks: true,
    });
    try {
      this.segmenter = await make("GPU");
    } catch (e) {
      try { this.segmenter = await make("CPU"); } catch (err) { this.segmenter = null; }
    }
    if (this.segmenter && typeof this.segmenter.getLabels === "function") {
      const labels = this.segmenter.getLabels() || [];
      const pIdx = labels.findIndex((l) => /person|foreground|selfie/i.test(l));
      if (pIdx >= 0) this.personLabelIdx = pIdx;
    }
  }

  resize(w, h) {
    this.W = w;
    this.H = h;
    this.c.width = w;
    this.c.height = h;
    this.sceneBuf.width = w;
    this.sceneBuf.height = h;
    // Cap person composite buffer at <= 960px wide so compositing stays super fast on Retina screens
    this.personScale = Math.min(1, 960 / Math.max(w, 1));
    this.personBuf.width = Math.max(1, Math.round(w * this.personScale));
    this.personBuf.height = Math.max(1, Math.round(h * this.personScale));
    this._renderStaticScene();
    this.dirty = true;
  }

  _renderStaticScene() {
    const w = this.W, h = this.H;
    const g = this.sceneBuf.getContext("2d");
    g.clearRect(0, 0, w, h);

    if (!this.bgLoaded) {
      g.fillStyle = "#fcf6eb";
      g.fillRect(0, 0, w, h);
      return;
    }

    const iw = this.bgImg.naturalWidth || this.bgImg.width;
    const ih = this.bgImg.naturalHeight || this.bgImg.height;
    const sc = Math.max(w / iw, h / ih);
    const dw = iw * sc, dh = ih * sc;
    const ox = (w - dw) / 2, oy = (h - dh) / 2;
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "medium";
    g.drawImage(this.bgImg, ox, oy, dw, dh);
  }

  /** Run segmentation on alternating video frames so ML work stays evenly spread across frames. */
  segment(video, nowMs) {
    if (!this.segmenter || video.readyState < 2 || video.currentTime === this.lastVideoTime) return;
    this.lastVideoTime = video.currentTime;

    const res = this.segmenter.segmentForVideo(video, nowMs);
    try {
      const masks = res.confidenceMasks;
      if (!masks || !masks.length) return;
      const mask = masks[Math.min(this.personLabelIdx, masks.length - 1)];
      const mw = mask.width, mh = mask.height, n = mw * mh;
      const data = mask.getAsFloat32Array();
      if (this.maskBuf.width !== mw || this.maskBuf.height !== mh) {
        this.maskBuf.width = mw;
        this.maskBuf.height = mh;
        this.maskImg = this.maskCtx.createImageData(mw, mh);
        this.emaMask = new Float32Array(data);
        this.smoothMask = new Float32Array(n);
      } else {
        const ema = this.emaMask;
        for (let i = 0; i < n; i++) {
          ema[i] = ema[i] * 0.25 + data[i] * 0.75;
        }
      }

      // Fast interior 3x3 smoothing + tight threshold (0.58..0.84) directly on small mask
      const ema = this.emaMask, px = this.maskImg.data;
      const inv9 = 1 / 9;
      for (let y = 1; y < mh - 1; y++) {
        const row = y * mw, up = row - mw, dn = row + mw;
        for (let x = 1; x < mw - 1; x++) {
          const i = row + x;
          const v11 = ema[i], v01 = ema[up + x], v21 = ema[dn + x], v10 = ema[i - 1], v12 = ema[i + 1];
          const avg = (ema[up + x - 1] + v01 + ema[up + x + 1] + v10 + v11 + v12 + ema[dn + x - 1] + v21 + ema[dn + x + 1]) * inv9;
          let minN = v11;
          if (v01 < minN) minN = v01;
          if (v21 < minN) minN = v21;
          if (v10 < minN) minN = v10;
          if (v12 < minN) minN = v12;
          const val = avg * 0.62 + minN * 0.38;

          let t = (val - 0.58) * 3.846; // / 0.26
          if (t < 0) t = 0; else if (t > 1) t = 1;
          const a = t * t * (3 - 2 * t);
          const o = i << 2;
          px[o] = 255; px[o + 1] = 255; px[o + 2] = 255; px[o + 3] = (a * 255) | 0;
        }
      }
      this.maskCtx.putImageData(this.maskImg, 0, 0);
      this.hasMask = true;
      this.dirty = true;
    } finally {
      res.close();
    }
  }

  draw(dt, video, cameraActive) {
    if (!cameraActive) return;
    const vidTime = video.readyState >= 2 ? video.currentTime : -1;
    if (!this.dirty && vidTime === this.lastDrawTime) return;
    this.dirty = false;
    this.lastDrawTime = vidTime;

    const g = this.g, w = this.W, h = this.H;
    g.drawImage(this.sceneBuf, 0, 0);

    if (this.hasMask && video.readyState >= 2) {
      const pw = this.personBuf.width, ph = this.personBuf.height;
      const vw = video.videoWidth || 960, vh = video.videoHeight || 540;
      const sc = Math.max(pw / vw, ph / vh);
      const dw = vw * sc, dh = vh * sc;
      const ox = (pw - dw) / 2, oy = (ph - dh) / 2;

      const pg = this.personCtx;
      pg.globalCompositeOperation = "source-over";
      pg.clearRect(0, 0, pw, ph);
      pg.imageSmoothingEnabled = true;
      pg.imageSmoothingQuality = "medium";
      pg.save();
      pg.translate(pw, 0);
      pg.scale(-1, 1);
      pg.drawImage(video, ox, oy, dw, dh);
      pg.globalCompositeOperation = "destination-in";
      // Bilinear upscaling from the smoothed 256x144 mask gives natural soft edges without expensive ctx.filter blur
      pg.drawImage(this.maskBuf, ox, oy, dw, dh);
      pg.restore();

      g.drawImage(this.personBuf, 0, 0, w, h);
    } else if (!this.segmenter) {
      g.clearRect(0, 0, w, h);
    }
  }

  hide() {
    this.hasMask = false;
    this.lastVideoTime = -1;
    this.lastDrawTime = -1;
    this.dirty = true;
    this.g.clearRect(0, 0, this.W, this.H);
  }
}
