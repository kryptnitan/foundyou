import { NextResponse, type NextRequest } from "next/server";
import { routing } from "@/i18n/routing";
import { supabaseServer } from "@/server/supabase/server";

/** OAuth (Google) return URL. Exchanges the code for a session, then sends the user on. */
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const locale = url.searchParams.get("locale") ?? routing.defaultLocale;
  const prefix = locale === routing.defaultLocale ? "" : `/${locale}`;
  if (code) {
    const sb = await supabaseServer();
    const { error } = await sb.auth.exchangeCodeForSession(code);
    // The app layout sends users without a profile to onboarding (username + 18+ gate).
    if (!error) return NextResponse.redirect(new URL(`${prefix}/match`, url.origin));
  }
  return NextResponse.redirect(new URL(`${prefix}/login`, url.origin));
}
