import type { Ticket } from "./types";

/**
 * Matching rules — mirrored 1:1 in match.lua. Change both together
 * (the contract tests run the same cases against both).
 */

export function overlap(a: string[], b: string[]) {
  let n = 0;
  for (const x of a) if (b.includes(x)) n++;
  return n;
}

/** Dating: both people's gender/age preferences must accept each other. Empty seeking = anyone. */
export function datingCompatible(a: Ticket, b: Ticket) {
  const aWantsB = a.seeking.length === 0 || a.seeking.includes(b.gender);
  const bWantsA = b.seeking.length === 0 || b.seeking.includes(a.gender);
  const ages = b.age >= a.ageMin && b.age <= a.ageMax && a.age >= b.ageMin && a.age <= b.ageMax;
  return aWantsB && bWantsA && ages;
}

/** Shared languages count double: being able to talk matters more than shared hobbies. */
export function affinity(a: Ticket, b: Ticket) {
  return overlap(a.interests, b.interests) + 2 * overlap(a.languages, b.languages);
}

/** Before the relax window, only match people with something in common (unless neither listed anything). */
export function eligible(me: Ticket, other: Ticket, now: number, relaxAfterMs: number) {
  if (me.mode === "dating" && !datingCompatible(me, other)) return false;
  const relaxed = now - me.joinedAt >= relaxAfterMs || now - other.joinedAt >= relaxAfterMs;
  if (relaxed) return true;
  const blank = (t: Ticket) => t.interests.length === 0 && t.languages.length === 0;
  if (blank(me) || blank(other)) return true;
  return affinity(me, other) > 0;
}

export const pairKey = (x: string, y: string) => (x < y ? `${x}|${y}` : `${y}|${x}`);
