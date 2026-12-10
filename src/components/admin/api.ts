"use client";
async function call<T>(action: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/admin/${action}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}),
  });
  if (!res.ok) throw new Error(String(res.status));
  return (await res.json()) as T;
}
export const adminApi = { call };
