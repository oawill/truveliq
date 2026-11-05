import type { Classification, CredentialStatus, HarmLevel } from "@truvexa/shared";
import { CLASSIFICATION_LABEL, CREDENTIAL_LABEL, HARM_LABEL } from "@truvexa/shared";
import { CheckCircle2, CircleHelp, CircleSlash, Link2Off, MinusCircle, ShieldAlert, ShieldCheck, ShieldQuestion, TriangleAlert, XCircle, SearchCheck, Shield } from "lucide-react";
import { cn } from "@truvexa/ui";

export const CLASS_STYLE: Record<Classification, { icon: typeof CheckCircle2; cls: string; short: string }> = {
  supported: { icon: CheckCircle2, cls: "border-emerald-400 bg-emerald-50 text-emerald-950", short: "Supported" },
  partially_supported: { icon: MinusCircle, cls: "border-lime-500 bg-lime-50 text-lime-950 border-dashed", short: "Partially supported" },
  unsupported_insufficient: { icon: CircleHelp, cls: "border-amber-400 bg-amber-50 text-amber-950", short: "Unsupported" },
  contradicted: { icon: XCircle, cls: "border-red-500 bg-red-50 text-red-950", short: "Contradicted" },
  misleading: { icon: TriangleAlert, cls: "border-orange-500 bg-orange-50 text-orange-950 border-dashed", short: "Misleading" },
  unable_to_assess: { icon: CircleSlash, cls: "border-slate-400 bg-slate-100 text-slate-900", short: "Unable to assess" },
};

export const CLASS_DEFINITION: Record<Classification, string> = {
  supported: "Reliable human evidence retrieved by Truveliq supports the claim as worded.",
  partially_supported: "Some evidence supports part of the claim, but not all of it or not in the way it is stated.",
  unsupported_insufficient: "We did not find enough reliable evidence to support the claim. This is not proof that it is false.",
  contradicted: "Reliable retrieved evidence points the other way. Only used when such evidence was actually found.",
  misleading: "Technically true elements are framed so the overall impression is wrong or missing key context.",
  unable_to_assess: "The claim is too vague, personal, or outside what we can evaluate with retrieved sources.",
};

export function ClassificationBadge({ value, className, short }: { value: Classification; className?: string; short?: boolean }) {
  const s = CLASS_STYLE[value];
  const Icon = s.icon;
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border-2 px-2.5 py-1 text-xs font-semibold", s.cls, className)}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
      <span className="sr-only">Evidence classification: </span>
      {short ? s.short : CLASSIFICATION_LABEL[value]}
    </span>
  );
}

const HARM_STYLE: Record<HarmLevel, { icon: typeof Shield; cls: string }> = {
  none: { icon: ShieldCheck, cls: "border-emerald-300 bg-white text-emerald-900" },
  low: { icon: Shield, cls: "border-sky-300 bg-white text-sky-900" },
  moderate: { icon: ShieldQuestion, cls: "border-amber-400 bg-amber-50 text-amber-950" },
  high: { icon: ShieldAlert, cls: "border-orange-500 bg-orange-50 text-orange-950" },
  severe: { icon: ShieldAlert, cls: "border-red-600 bg-red-100 text-red-950" },
};
const HARM_ORDER: HarmLevel[] = ["none", "low", "moderate", "high", "severe"];

export function HarmBadge({ value, className }: { value: HarmLevel; className?: string }) {
  const s = HARM_STYLE[value];
  const Icon = s.icon;
  const idx = HARM_ORDER.indexOf(value);
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-lg border-2 px-2.5 py-1 text-xs font-semibold", s.cls, className)}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
      <span>Potential harm: {HARM_LABEL[value]}</span>
      <span className="ml-1 flex gap-0.5" aria-hidden>
        {HARM_ORDER.slice(1).map((_, i) => (
          <span key={i} className={cn("h-2 w-1.5 rounded-sm", i < idx ? "bg-current" : "bg-current opacity-20")} />
        ))}
      </span>
    </span>
  );
}

export const CRED_STYLE: Record<CredentialStatus, { icon: typeof CheckCircle2; cls: string }> = {
  verified: { icon: SearchCheck, cls: "border-emerald-400 bg-emerald-50 text-emerald-950" },
  possible_match: { icon: CircleHelp, cls: "border-sky-400 bg-sky-50 text-sky-950 border-dashed" },
  not_verified: { icon: Link2Off, cls: "border-amber-400 bg-amber-50 text-amber-950" },
  source_unavailable: { icon: CircleSlash, cls: "border-slate-400 bg-slate-100 text-slate-900 border-dashed" },
};

export function CredentialBadge({ value, className }: { value: CredentialStatus; className?: string }) {
  const s = CRED_STYLE[value];
  const Icon = s.icon;
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border-2 px-2.5 py-1 text-xs font-semibold", s.cls, className)}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
      {CREDENTIAL_LABEL[value]}
    </span>
  );
}
