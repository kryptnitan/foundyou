import "server-only";
import { EventEmitter } from "node:events";

declare global {
  var __fyBus: EventEmitter | undefined;
}

/** In-process pub/sub for demo mode (single server). Production uses Supabase Realtime. */
export function demoBus() {
  if (!globalThis.__fyBus) {
    globalThis.__fyBus = new EventEmitter();
    globalThis.__fyBus.setMaxListeners(0);
  }
  return globalThis.__fyBus;
}
