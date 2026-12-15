// Per-account icons: the Drive logo with the account's profile picture stamped bottom-right,
// plus a small badge for the taskbar button overlay. Pure pixel work: no hidden window needed.
// Bitmaps are BGRA (Windows byte order, which is all we build for).
const { nativeImage } = require("electron");
const path = require("path");

const SIZE = 256;
const COLORS = [
  [232, 115, 26], // BGR: blue, green, red, orange, purple, teal
  [56, 128, 24],
  [37, 48, 217],
  [0, 116, 227],
  [230, 52, 147],
  [131, 123, 0],
];
const colorFor = (text) =>
  COLORS[[...text].reduce((h, ch) => h + ch.charCodeAt(0), 0) % COLORS.length];

// Paints a circle (picture or solid color) with an optional white ring, anti-aliased at the edges.
function paintCircle(buf, size, { cx, cy, r, ring, picture, color }) {
  const pic = picture
    ?.resize({ width: 2 * r, height: 2 * r, quality: "best" })
    .toBitmap();
  for (let y = Math.floor(cy - r - ring); y < cy + r + ring; y++) {
    for (let x = Math.floor(cx - r - ring); x < cx + r + ring; x++) {
      if (x < 0 || y < 0 || x >= size || y >= size) continue;
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      const outer = Math.min(1, Math.max(0, r + ring - d + 0.5)); // ring + circle coverage
      const inner = Math.min(1, Math.max(0, r - d + 0.5)); // circle coverage
      const a = (ring ? outer : inner) * 255;
      if (a === 0) continue;

      let src = [255, 255, 255]; // white ring
      if (inner > 0) {
        const j = ((y - (cy - r)) * 2 * r + (x - (cx - r))) * 4;
        const pa = pic ? pic[j + 3] / 255 : 1; // transparent picture areas show white
        const fill = pic
          ? [0, 1, 2].map((k) => pic[j + k] * pa + 255 * (1 - pa))
          : color;
        src = ring ? fill.map((f) => f * inner + 255 * (1 - inner)) : fill;
      }

      // "Source over" blend onto what's already there.
      const i = (y * size + x) * 4;
      const da = buf[i + 3] * (1 - a / 255);
      const outA = a + da;
      for (let k = 0; k < 3; k++) {
        buf[i + k] = (src[k] * a + buf[i + k] * da) / outA;
      }
      buf[i + 3] = outA;
    }
  }
}

// avatarBytes: image Buffer (PNG/JPEG) or null; name: picks the fallback color.
function renderAccountIcons(avatarBytes, name) {
  let picture = avatarBytes ? nativeImage.createFromBuffer(avatarBytes) : null;
  if (picture?.isEmpty()) picture = null; // undecodable format: use the color
  const opts = { picture, color: colorFor(name) };

  const logo = nativeImage
    .createFromPath(path.join(__dirname, "../build/icon.png"))
    .resize({ width: SIZE, height: SIZE, quality: "best" })
    .toBitmap();
  paintCircle(logo, SIZE, { ...opts, cx: 190, cy: 190, r: 58, ring: 7 });

  const badge = Buffer.alloc(32 * 32 * 4);
  paintCircle(badge, 32, { ...opts, cx: 16, cy: 16, r: 16, ring: 0 });

  return {
    icon: nativeImage.createFromBitmap(logo, { width: SIZE, height: SIZE }),
    badge: nativeImage.createFromBitmap(badge, { width: 32, height: 32 }),
  };
}

module.exports = { renderAccountIcons };
