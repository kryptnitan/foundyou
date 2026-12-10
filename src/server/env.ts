import "server-only";

/** Demo mode = no Supabase configured. Never allowed in production. */
export function isDemoMode() {
  const demo = !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (demo && process.env.NODE_ENV === "production" && process.env.FOUNDYOU_ALLOW_DEMO !== "1") {
    throw new Error("Supabase env vars are missing. Set them, or FOUNDYOU_ALLOW_DEMO=1 for a throwaway demo.");
  }
  return demo;
}

export function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env var ${name}`);
  return v;
}
