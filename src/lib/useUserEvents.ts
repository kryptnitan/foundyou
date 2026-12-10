"use client";
import { useEffect, useRef } from "react";
import type { ServerEvent } from "./events";

/**
 * Subscribes to the signed-in user's private channel.
 * Supabase Realtime in production, Server-Sent Events in demo mode.
 * Reconnects automatically; `onReconnect` lets the caller refetch state it may have missed.
 */
export function useUserEvents(userId: string, onEvent: (e: ServerEvent) => void, onReconnect?: () => void) {
  const handler = useRef(onEvent);
  const reconnect = useRef(onReconnect);
  handler.current = onEvent;
  reconnect.current = onReconnect;

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!url || !key) {
      const es = new EventSource("/api/events");
      let opened = false;
      es.onopen = () => {
        if (opened) reconnect.current?.();
        opened = true;
      };
      es.onmessage = (m) => handler.current(JSON.parse(m.data) as ServerEvent);
      return () => es.close();
    }

    let cleanup = () => {};
    let joinedBefore = false;
    let cancelled = false;
    (async () => {
      // Loaded lazily so the chat screen stays light on slow networks.
      const { createBrowserClient } = await import("@supabase/ssr");
      const sb = createBrowserClient(url, key);
      await sb.realtime.setAuth();
      if (cancelled) return;
      const channel = sb
        .channel(`user:${userId}`, { config: { private: true } })
        .on("broadcast", { event: "*" }, ({ payload }) => handler.current(payload as ServerEvent))
        .subscribe((status) => {
          if (status === "SUBSCRIBED") {
            if (joinedBefore) reconnect.current?.();
            joinedBefore = true;
          }
        });
      cleanup = () => void sb.removeChannel(channel);
    })();
    return () => {
      cancelled = true;
      cleanup();
    };
  }, [userId]);
}
