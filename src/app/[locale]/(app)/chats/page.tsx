import { getTranslations, setRequestLocale } from "next-intl/server";
import { ChatsList } from "@/components/dm/ChatsList";
import { backend, getViewer } from "@/server/backend";

export async function generateMetadata() {
  const t = await getTranslations("chats");
  return { title: t("title") };
}

/** Your kept connections. Only people you've mutually kept can ever appear here. */
export default async function ChatsPage({ params }: { params: Promise<{ locale: string }> }) {
  setRequestLocale((await params).locale);
  const { user } = await getViewer();
  const threads = await backend().listThreads(user!.id);
  const t = await getTranslations("chats");
  return (
    <main>
      <h1 className="py-5 font-display text-3xl font-black">{t("title")}</h1>
      <ChatsList me={user!.id} initial={threads} />
    </main>
  );
}
