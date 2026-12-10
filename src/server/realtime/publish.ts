import "server-only";
import type { ServerEvent } from "@/lib/events";
import { isDemoMode } from "../env";
import { demoBus } from "./bus";

/**
 * Push an event to users' private channels. Only the server publishes;
 * clients can only listen to their own channel (see realtime RLS migration).
 */
export async function publish(userIds: string[], event: ServerEvent) {
  if (isDemoMode()) {
    for (const id of userIds) demoBus().emit(`user:${id}`, event);
    return;
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const res = await fetch(`${url}/realtime/v1/api/broadcast`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: key, Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      messages: userIds.map((id) => ({ topic: `user:${id}`, event: event.type, payload: event, private: true })),
    }),
  });
  if (!res.ok) console.error("[realtime] broadcast failed", res.status);
}
