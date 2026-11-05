"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Link2 } from "lucide-react";
import { Button } from "@truvexa/ui";
import { validatePlatformUrl } from "@/lib/platforms";

/** Hero URL box: validates platform client-side then routes to /check?url=… */
export function HeroUrlForm({ onDark = false }: { onDark?: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const r = validatePlatformUrl(value);
    if (!r.ok) return setError(r.message);
    setError(null);
    router.push(`/check?url=${encodeURIComponent(r.url)}`);
  }

  return (
    <form onSubmit={onSubmit} noValidate className="mt-8" aria-label="Check a health claim">
      <label htmlFor="hero-url" className="sr-only">Video or post link</label>
      <div className="flex flex-col gap-3 rounded-2xl border border-navy-200 bg-white p-2 shadow-xl focus-within:border-teal-600 focus-within:ring-2 focus-within:ring-teal-600/30 sm:flex-row sm:items-center">
        <div className="flex flex-1 items-center gap-2 px-3">
          <Link2 className="h-5 w-5 shrink-0 text-navy-500" aria-hidden />
          <input
            id="hero-url"
            name="url"
            type="url"
            inputMode="url"
            autoComplete="off"
            value={value}
            onChange={(e) => { setValue(e.target.value); if (error) setError(null); }}
            placeholder="Paste a YouTube, TikTok, Instagram, or Facebook link..."
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "hero-url-error" : undefined}
            className="h-12 w-full bg-transparent text-base text-navy-900 placeholder:text-navy-500 focus:outline-none"
          />
        </div>
        <Button type="submit" size="lg" className="w-full sm:w-auto">
          Check Claim <ArrowRight className="h-4 w-4" aria-hidden />
        </Button>
      </div>
      {error && <p id="hero-url-error" role="alert" className={onDark ? "mt-2 inline-block rounded-lg bg-white px-3 py-1.5 text-sm font-medium text-red-700" : "mt-2 text-sm font-medium text-red-700"}>{error}</p>}
    </form>
  );
}
