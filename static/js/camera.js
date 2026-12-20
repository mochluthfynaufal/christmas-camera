// Webcam access + mapping from normalized video coordinates to stage pixels.
export class CameraController {
  constructor(video, stage) {
    this.video = video; this.stage = stage; this.stream = null; this.active = false;
    this.W = stage.clientWidth; this.H = stage.clientHeight;
  }

  resize() { this.W = this.stage.clientWidth; this.H = this.stage.clientHeight; }

  async start() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error("This browser cannot access the camera. Open the app on localhost or over HTTPS.");
    }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 960 }, height: { ideal: 540 }, frameRate: { ideal: 30, max: 30 } },
        audio: false,
      });
    } catch (err) {
      const denied = err && (err.name === "NotAllowedError" || err.name === "SecurityError");
      throw new Error(denied
        ? "Camera permission was blocked. Allow camera access in the address bar, then try again."
        : "No usable camera found. Connect a webcam and try again.");
    }
    this.video.srcObject = this.stream;
    if (this.video.readyState < 1) await new Promise((r) => { this.video.onloadedmetadata = () => r(); });
    await this.video.play();
    this.active = true;
    this.video.classList.add("live");
  }

  stop() {
    if (this.stream) this.stream.getTracks().forEach((t) => t.stop());
    this.stream = null; this.video.srcObject = null; this.active = false;
    this.video.classList.remove("live");
  }

  /** Normalized video point -> stage pixel (object-fit: cover + mirrored display). */
  toScreen(nx, ny) {
    const vw = this.video.videoWidth || 1280, vh = this.video.videoHeight || 720;
    const s = Math.max(this.W / vw, this.H / vh);
    const dw = vw * s, dh = vh * s;
    const ox = (this.W - dw) / 2, oy = (this.H - dh) / 2;
    return { x: this.W - (ox + nx * dw), y: oy + ny * dh };
  }
}
