import type { DmMessage } from "@/server/backend/types";
import type { ChatMsg } from "@/server/match/types";

/** Everything the server pushes to a user's private channel "user:<id>". */
export type ServerEvent =
  // random chat
  | { type: "matched"; sessionId: string }
  | { type: "message"; sessionId: string; msg: ChatMsg }
  | { type: "typing"; sessionId: string }
  | { type: "reaction"; sessionId: string; msgId: string; userId: string; emoji: string | null }
  | { type: "seen"; sessionId: string; msgId: string }
  /** retained = someone tapped Keep, so the chat is held for 10 minutes and can still be kept */
  | { type: "ended"; sessionId: string; reason: EndReason; retained: boolean }
  | { type: "keep"; sessionId: string; by: string }
  | { type: "kept"; sessionId: string; threadId: string }
  // DMs
  | { type: "dm_message"; threadId: string; msg: DmMessage }
  | { type: "dm_typing"; threadId: string }
  | { type: "dm_reaction"; threadId: string; msgId: string; userId: string; emoji: string | null }
  | { type: "dm_read"; threadId: string; at: number; by: string }
  | { type: "dm_removed"; threadId: string }
  // account
  | { type: "account"; status: "suspended" | "banned" };

export type EndReason = "skipped" | "left" | "disconnected";
