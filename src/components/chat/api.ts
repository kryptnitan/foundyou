"use client";
import type { ChatState } from "@/server/chat/service";
import type { ChatMsg } from "@/server/match/types";

export class ChatApiError extends Error {
  constructor(public status: number, public code: string) {
    super(code);
  }
}

async function call<T>(action: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/chat/${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new ChatApiError(res.status, json.error ?? "generic");
  return json as T;
}

export const chatApi = {
  find: (mode: string) => call<ChatState>("find", { mode }),
  cancel: (mode: string) => call("cancel", { mode }),
  heartbeat: () => call<ChatState>("heartbeat"),
  state: () => call<ChatState>("state"),
  send: (b: { sessionId: string; clientId: string; body?: string; replyTo?: string; icebreaker?: number }) =>
    call<{ msg: ChatMsg }>("send", b),
  typing: (sessionId: string) => call("typing", { sessionId }),
  react: (sessionId: string, msgId: string, emoji: string | null) => call("react", { sessionId, msgId, emoji }),
  seen: (sessionId: string, msgId: string) => call("seen", { sessionId, msgId }),
  leave: (sessionId: string, reason: "skipped" | "left") => call("leave", { sessionId, reason }),
  keep: (sessionId: string) =>
    call<{ status: "pending"; keepers: string[] } | { status: "kept"; threadId: string }>("keep", { sessionId }),
  /** Fire-and-forget that survives the page closing. */
  beacon: (action: string, body: unknown) => navigator.sendBeacon(`/api/chat/${action}`, JSON.stringify(body)),
};
