import { NextResponse } from "next/server";
import { notFound } from "next/navigation";
import { ZodError } from "zod";
import * as admin from "@/server/admin/service";
import { getViewer } from "@/server/backend";
import { ApiError } from "@/server/chat/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const actions = {
  overview: admin.overview,
  live: admin.live,
  users: admin.users,
  setStatus: admin.setStatus,
  actions: admin.actions,
  flags: admin.flags,
  setFlag: admin.setFlag,
} as const;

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
  const { profile } = await getViewer();
  // Non-admins get a plain 404: the admin API doesn't advertise itself.
  if (!profile || profile.role !== "admin" || profile.status !== "active") notFound();
  const { action } = await params;
  const fn = actions[action as keyof typeof actions];
  if (!fn) notFound();
  if (req.method === "POST" && !sameOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  let body: unknown = {};
  if (req.method === "POST") {
    try {
      const text = await req.text();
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
    console.error("[admin]", action, e instanceof Error ? e.message : "error");
    return NextResponse.json({ error: "generic" }, { status: 500 });
  }
}

export const GET = handle;
export const POST = handle;
