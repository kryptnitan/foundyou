import type { DmMessage } from "@/server/backend/types";

/** "ib:<mode>:<n>" → { mode, n } */
export function parseIcebreaker(body: string | null) {
  const m = body?.match(/^ib:(friends|dating|talk):(\d+)$/);
  return m ? { mode: m[1] as "friends" | "dating" | "talk", n: Number(m[2]) } : null;
}

export function isKeptMarker(m: Pick<DmMessage, "kind" | "body">) {
  return m.kind === "system" && m.body === "kept";
}
