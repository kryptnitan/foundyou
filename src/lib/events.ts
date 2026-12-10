import type { ChatMsg } from "@/server/match/types";

/** Everything the server pushes to a user's private channel "user:<id>". */
export type ServerEvent =
  | { type: "matched"; sessionId: string }
  | { type: "message"; sessionId: string; msg: ChatMsg }
  | { type: "typing"; sessionId: string }
  | { type: "reaction"; sessionId: string; msgId: string; userId: string; emoji: string | null }
  | { type: "seen"; sessionId: string; msgId: string }
  | { type: "ended"; sessionId: string; reason: EndReason };

export type EndReason = "skipped" | "left" | "disconnected";
