import { Notice, PageShell } from "./states";
import { Logo } from "./logo";

export type LegalSection = { id?: string; title: string; body: React.ReactNode };

export function LegalPage({ title, updated, sections }: { title: string; updated: string; sections: LegalSection[] }) {
  return (
    <PageShell title={title} width="max-w-3xl">
      <div className="mb-6"><Logo /></div>
      <Notice tone="warn" className="mb-8"><strong>Draft — pending legal review.</strong> This text is a good-faith draft and may change before launch. Last updated {updated}.</Notice>
      <div className="space-y-8">
        {sections.map((s) => (
          <section key={s.title} id={s.id} className="scroll-mt-24">
            <h2 className="text-xl font-bold text-navy-900">{s.title}</h2>
            <div className="mt-2 space-y-3 text-sm leading-relaxed text-navy-800">{s.body}</div>
          </section>
        ))}
      </div>
    </PageShell>
  );
}
