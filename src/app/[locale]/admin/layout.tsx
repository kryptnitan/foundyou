import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AdminNav } from "@/components/admin/AdminNav";
import { Wordmark } from "@/components/Logo";
import { Link } from "@/i18n/navigation";
import { getViewer } from "@/server/backend";

export const metadata = { title: "Admin", robots: { index: false, follow: false } };

/** Admin area. Anyone who isn't an active admin gets a plain 404. */
export default async function AdminLayout({
  children, params,
}: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  setRequestLocale((await params).locale);
  const { profile } = await getViewer();
  if (!profile || profile.role !== "admin" || profile.status !== "active") notFound();
  const t = await getTranslations("admin");
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 border-b border-sand bg-surface/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <Link href="/admin" className="flex items-center gap-2">
            <Wordmark size="sm" />
            <span className="rounded-full bg-espresso px-2 py-0.5 text-xs font-black uppercase tracking-wide text-cream">{t("title")}</span>
          </Link>
          <AdminNav />
          <Link href="/match" className="ms-auto text-sm font-semibold text-cocoa hover:text-espresso">← {t("backToApp")}</Link>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
