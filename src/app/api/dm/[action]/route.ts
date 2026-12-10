import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { getViewer } from "@/server/backend";
import * as dm from "@/server/dm/service";
import { ApiError } from "@/server/chat/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const actions = {
  list: dm.list,
  open: dm.open,
  send: dm.send,
  typing: dm.typing,
  react: dm.react,
  read: dm.read,
  settings: dm.settings,
  remove: dm.remove,
  unread: dm.unread,
} as const;

/** Block cross-site requests (sendBeacon uses text/plain, which skips CORS preflight). */
function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.get("host");
  } catch {
    return false;
  }
}

async function handle(req: Request, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params;
  const fn = actions[action as keyof typeof actions];
  if (!fn) return NextResponse.json({ error: "notFound" }, { status: 404 });
  if (req.method === "POST" && !sameOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const { profile } = await getViewer();
  if (!profile) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (profile.status !== "active") return NextResponse.json({ error: "suspended" }, { status: 403 });

  let body: unknown = {};
  if (req.method === "POST") {
    const text = await req.text();
    try {
      body = text ? JSON.parse(text) : {};
    } catch {
      return NextResponse.json({ error: "badRequest" }, { status: 400 });
    }
  }
  try {
    return NextResponse.json(await fn(profile, body));
  } catch (e) {
    if (e instanceof ApiError) return NextResponse.json({ error: e.code }, { status: e.status });
    if (e instanceof ZodError) return NextResponse.json({ error: "badRequest" }, { status: 400 });
    console.error("[dm]", action, e instanceof Error ? e.message : "error");
    return NextResponse.json({ error: "generic" }, { status: 500 });
  }
}

export const GET = handle;
export const POST = handle;
