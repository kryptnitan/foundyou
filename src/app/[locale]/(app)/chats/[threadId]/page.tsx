import { setRequestLocale } from "next-intl/server";
import { DmRoom } from "@/components/dm/DmRoom";
import { redirect } from "@/i18n/navigation";
import { backend, getViewer } from "@/server/backend";
import { CHAT_STALE_MS, matchStore } from "@/server/match";

/** A DM with a kept connection. Membership is enforced by RLS (or the demo backend's same rule). */
export default async function DmPage({ params }: { params: Promise<{ locale: string; threadId: string }> }) {
  const { locale, threadId } = await params;
  setRequestLocale(locale);
  const { user, profile } = await getViewer();
  const uuid = /^[0-9a-f-]{36}$/i.test(threadId);
  const thread = uuid ? await backend().getThread(user!.id, threadId) : null;
  if (!thread) redirect({ href: "/chats", locale });
  const messages = await backend().listMessages(user!.id, threadId, null, 50);
  const seen = thread!.partner.hide_online ? null : await (await matchStore()).lastSeen(thread!.partner.id);
  return (
    <DmRoom
      me={user!.id}
      myInterests={profile!.interests}
      initial={{
        thread: thread!, messages, hasMore: messages.length === 50,
        presence: seen === null ? null : { online: Date.now() - seen < CHAT_STALE_MS, lastSeen: seen },
      }}
    />
  );
}
