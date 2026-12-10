"use client";
import type { DmMessage, ThreadDetail, ThreadSummary } from "@/server/backend/types";
import { ChatApiError } from "@/components/chat/api";

async function call<T>(action: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/dm/${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new ChatApiError(res.status, json.error ?? "generic");
  return json as T;
}

export type Presence = { online: boolean; lastSeen: number } | null;

export const dmApi = {
  list: (q?: string) => call<{ threads: ThreadSummary[] }>("list", { q }),
  open: (threadId: string, before?: number | null) =>
    call<{ thread: ThreadDetail; messages: DmMessage[]; hasMore: boolean; presence: Presence }>("open", { threadId, before }),
  send: (threadId: string, clientId: string, body: string, replyTo: string | null) =>
    call<{ msg: DmMessage }>("send", { threadId, clientId, body, replyTo }),
  typing: (threadId: string) => call("typing", { threadId }),
  react: (threadId: string, msgId: string, emoji: string | null) => call("react", { threadId, msgId, emoji }),
  read: (threadId: string) => call<{ at: number | null }>("read", { threadId }),
  settings: (threadId: string, flags: { pinned?: boolean; archived?: boolean; muted?: boolean }) =>
    call("settings", { threadId, ...flags }),
  remove: (threadId: string) => call("remove", { threadId }),
};
