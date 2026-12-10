import { demoBus } from "@/server/realtime/bus";
import { backend } from "@/server/backend";
import { isDemoMode } from "@/server/env";
import type { ServerEvent } from "@/lib/events";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Demo-mode realtime: Server-Sent Events for the signed-in user's channel. */
export async function GET(req: Request) {
  if (!isDemoMode()) return new Response("Not found", { status: 404 });
  const user = await backend().getSessionUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const channel = `user:${user.id}`;
  const enc = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream({
    start(controller) {
      const send = (e: ServerEvent) => controller.enqueue(enc.encode(`data: ${JSON.stringify(e)}\n\n`));
      const ping = setInterval(() => controller.enqueue(enc.encode(": ping\n\n")), 20_000);
      demoBus().on(channel, send);
      controller.enqueue(enc.encode(": connected\n\n"));
      cleanup = () => {
        clearInterval(ping);
        demoBus().off(channel, send);
      };
      req.signal.addEventListener("abort", () => {
        cleanup();
        try {
          controller.close();
        } catch {}
      });
    },
    cancel() {
      cleanup();
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive" },
  });
}
