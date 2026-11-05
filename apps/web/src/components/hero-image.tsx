import fs from "node:fs";
import path from "node:path";

const EXTS = ["avif", "webp", "jpg", "jpeg", "png"];

/**
 * Hero image slot. Drop a single file at `apps/web/public/images/hero.(avif|webp|jpg|jpeg|png)`
 * (landscape, subject on the right, about 1600x900) and it is shown behind the hero on wide screens.
 * When no file exists the hero falls back to the gradient and classification legend only.
 */
export function HeroImage() {
  const dir = path.join(process.cwd(), "public", "images");
  const ext = EXTS.find((e) => fs.existsSync(path.join(dir, `hero.${e}`)));
  if (!ext) return null;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 hidden w-3/5 lg:block">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/images/hero.${ext}`} alt="" className="h-full w-full object-cover object-right" />
      <div className="absolute inset-0 bg-gradient-to-r from-[#0B1F3B] via-[#0B1F3B]/60 to-transparent" />
    </div>
  );
}
