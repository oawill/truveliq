import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const EXTS = ["avif", "webp", "jpg", "jpeg", "png"];

/**
 * Hero image slot. Drop a single file at `apps/web/public/images/hero.(avif|webp|jpg|jpeg|png)`
 * (portrait works best, subject centred; the supplied crop is 736x1012) and it is shown behind the hero on wide screens, faded at the edges.
 * When no file exists the hero falls back to the gradient and classification legend only.
 */
export async function HeroImage() {
  const dir = path.join(process.cwd(), "public", "images");
  const ext = EXTS.find((e) => fs.existsSync(path.join(dir, `hero.${e}`)));
  if (!ext) return null;
  // Use the real aspect ratio so any dropped-in photo (portrait or landscape) is shown uncropped.
  let ratio = 184 / 253;
  try {
    const m = await sharp(path.join(dir, `hero.${ext}`)).metadata();
    if (m.width && m.height) ratio = m.width / m.height;
  } catch {}
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-y-0 hidden lg:block"
      style={{
        aspectRatio: String(ratio),
        // Sit left of the classification legend (max-w-sm = 24rem) so the face is never covered.
        right: "calc(max((100% - 80rem) / 2, 0px) + 1.5rem + 20rem)",
        WebkitMaskImage: "linear-gradient(to right, transparent 0%, #000 22%, #000 78%, transparent 100%), linear-gradient(to bottom, #000 80%, transparent 100%)",
        WebkitMaskComposite: "source-in",
        maskImage: "linear-gradient(to right, transparent 0%, #000 22%, #000 78%, transparent 100%), linear-gradient(to bottom, #000 80%, transparent 100%)",
        maskComposite: "intersect",
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/images/hero.${ext}`} alt="" className="h-full w-full object-cover object-top" />
    </div>
  );
}
