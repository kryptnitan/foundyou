import { setRequestLocale } from "next-intl/server";
import { Overview } from "@/components/admin/Overview";
import { backend } from "@/server/backend";
import { CHAT_STALE_MS, matchStore } from "@/server/match";

export const dynamic = "force-dynamic";

export default async function AdminHome({ params }: { params: Promise<{ locale: string }> }) {
  setRequestLocale((await params).locale);
  const now = Date.now();
  const [overview, live, actions] = await Promise.all([
    backend().adminOverview("Africa/Lagos"),
    (await matchStore()).liveStats(now, CHAT_STALE_MS),
    backend().adminRecentActions(30),
  ]);
  return <Overview initial={overview} initialLive={{ ...live, at: now }} initialActions={actions} />;
}
