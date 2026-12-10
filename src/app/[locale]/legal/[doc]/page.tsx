import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { Wordmark } from "@/components/Logo";
import { LEGAL } from "@/content/legal";
import { Link } from "@/i18n/navigation";

export async function generateMetadata({ params }: { params: Promise<{ doc: string }> }) {
  const { doc } = await params;
  const d = LEGAL[doc as keyof typeof LEGAL];
  return { title: d ? d().title : "FoundYou" };
}

export default async function LegalPage({ params }: { params: Promise<{ locale: string; doc: string }> }) {
  const { locale, doc } = await params;
  setRequestLocale(locale);
  const make = LEGAL[doc as keyof typeof LEGAL];
  if (!make) notFound();
  const d = make();
  return (
    <main className="mx-auto max-w-2xl px-5 py-6" dir="ltr" lang="en">
      <Link href="/" aria-label="FoundYou"><Wordmark size="sm" /></Link>
      <h1 className="mt-6 font-display text-3xl font-black">{d.title}</h1>
      <p className="mt-1 text-sm text-cocoa">Last updated {d.updated}</p>
      {d.sections.map((s) => (
        <section key={s.h} className="mt-6">
          <h2 className="font-display text-xl font-black">{s.h}</h2>
          {s.p.map((p, i) => <p key={i} className="mt-2 leading-relaxed text-espresso">{p}</p>)}
        </section>
      ))}
      <nav className="mt-10 flex gap-4 border-t border-sand pt-4 text-sm font-semibold text-cocoa">
        <Link href="/legal/terms">Terms</Link>
        <Link href="/legal/privacy">Privacy</Link>
        <Link href="/legal/guidelines">Community Guidelines</Link>
      </nav>
    </main>
  );
}
