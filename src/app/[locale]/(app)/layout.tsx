import { setRequestLocale } from "next-intl/server";
import { BottomNav } from "@/components/BottomNav";
import { redirect } from "@/i18n/navigation";
import { backend, getViewer } from "@/server/backend";

/** Signed-in shell: requires an account AND a profile (18+ gate passed). */
export default async function AppLayout({
  children, params,
}: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { user, profile } = await getViewer();
  if (!user) redirect({ href: "/login", locale });
  if (!profile) redirect({ href: "/onboarding/account", locale });
  if (profile!.status !== "active") redirect({ href: "/suspended", locale });
  const threads = await backend().listThreads(user!.id);
  const unread = threads.filter((th) => !th.archived && !th.muted).reduce((n, th) => n + th.unread, 0);
  return (
    <>
      <div className="pt-safe mx-auto min-h-dvh max-w-md px-5 pb-28">{children}</div>
      <BottomNav me={user!.id} unread={unread} />
    </>
  );
}
