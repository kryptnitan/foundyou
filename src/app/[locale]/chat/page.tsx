import { getTranslations, setRequestLocale } from "next-intl/server";
import { ChatRoom } from "@/components/chat/ChatRoom";
import { redirect } from "@/i18n/navigation";
import { modeSchema } from "@/lib/validation";
import { getViewer } from "@/server/backend";

export async function generateMetadata() {
  const t = await getTranslations("nav");
  return { title: t("match") };
}

/** Full-screen chat (no bottom nav). Mode comes from ?mode=, else the user's last mode. */
export default async function ChatPage({
  params, searchParams,
}: { params: Promise<{ locale: string }>; searchParams: Promise<{ mode?: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { user, profile } = await getViewer();
  if (!user) redirect({ href: "/login", locale });
  if (!profile) redirect({ href: "/onboarding/account", locale });
  if (profile!.status !== "active") redirect({ href: "/suspended", locale });
  const parsed = modeSchema.safeParse((await searchParams).mode);
  const mode = parsed.success ? parsed.data : profile!.last_mode;
  return <ChatRoom me={{ id: profile!.id, interests: profile!.interests }} initialMode={mode} />;
}
