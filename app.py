"""Interactive Christmas Camera - Flask server.

Real-time face/hand tracking, 3D hats, and festive effects run in the browser
(MediaPipe Tasks Vision + Three.js). Flask serves the app and prepares the default
reveal photo (square crop + resize) with Pillow so deploys on Vercel stay tiny.
"""
import io
import os

from flask import Flask, Response, abort, jsonify, render_template
from PIL import Image, ImageDraw, ImageOps

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
ASSET_DIR = os.path.join(BASE_DIR, "static", "assets")
PHOTO_NAMES = ("reveal-photo.jpg", "reveal-photo.jpeg", "reveal-photo.png")
CAPTION = os.environ.get("CHRISTMAS_CAPTION", "Merry Christmas!")

app = Flask(
    __name__,
    static_folder=os.path.join(BASE_DIR, "static"),
    template_folder=os.path.join(BASE_DIR, "templates"),
)
app.config["TEMPLATES_AUTO_RELOAD"] = True
app.config["SEND_FILE_MAX_AGE_DEFAULT"] = 0


def find_photo():
    for name in PHOTO_NAMES:
        path = os.path.join(ASSET_DIR, name)
        if os.path.isfile(path):
            return path
    return None


def make_placeholder(path, size=900):
    """Simple festive placeholder used only if no reveal-photo asset is present."""
    img = Image.new("RGB", (size, size), (20, 72, 46))
    draw = ImageDraw.Draw(img)
    cx = size // 2
    for w, y0 in ((190, 250), (250, 380), (310, 520)):
        draw.polygon([(cx, y0 - 170), (cx - w, y0 + 60), (cx + w, y0 + 60)], fill=(36, 130, 62))
    draw.rectangle((cx - 28, 580, cx + 28, 650), fill=(110, 60, 30))
    draw.text((cx - 75, 760), "Merry Christmas", fill=(255, 250, 240))
    img.save(path, format="JPEG", quality=92)


def ensure_photo():
    path = find_photo()
    if path is None:
        try:
            os.makedirs(ASSET_DIR, exist_ok=True)
            path = os.path.join(ASSET_DIR, PHOTO_NAMES[0])
            make_placeholder(path)
        except OSError:
            path = os.path.join("/tmp", PHOTO_NAMES[0])
            if not os.path.isfile(path):
                make_placeholder(path)
    return path


@app.route("/favicon.ico")
def favicon():
    return ("", 204)


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/config")
def config():
    path = ensure_photo()
    return jsonify(photo_url=f"/photo?v={int(os.path.getmtime(path))}", caption=CAPTION)


@app.route("/photo")
def photo():
    """Serve the reveal photo center-cropped to a square and resized."""
    try:
        with Image.open(ensure_photo()) as im:
            im = ImageOps.exif_transpose(im).convert("RGB")
            w, h = im.size
            s = min(w, h)
            left, top = (w - s) // 2, (h - s) // 2
            im = im.crop((left, top, left + s, top + s))
            im = im.resize((900, 900), Image.Resampling.LANCZOS)
            buf = io.BytesIO()
            im.save(buf, format="JPEG", quality=92)
    except OSError:
        abort(404)

    resp = Response(buf.getvalue(), mimetype="image/jpeg")
    resp.headers["Cache-Control"] = "no-cache"
    return resp


if __name__ == "__main__":
    ensure_photo()
    ssl = "adhoc" if os.environ.get("HTTPS") == "1" else None
    app.run(
        host=os.environ.get("HOST", "127.0.0.1"),
        port=int(os.environ.get("PORT", 5000)),
        debug=False,
        ssl_context=ssl,
    )
