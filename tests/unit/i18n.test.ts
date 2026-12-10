import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { locales } from "@/i18n/routing";
import { INTERESTS } from "@/lib/constants";

type Tree = { [k: string]: string | Tree };
const load = (l: string): Tree => JSON.parse(readFileSync(path.join(__dirname, "../../messages", `${l}.json`), "utf8"));
const keys = (t: Tree, p = ""): string[] =>
  Object.entries(t).flatMap(([k, v]) => (typeof v === "string" ? [`${p}${k}`] : keys(v, `${p}${k}.`))).sort();
const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(",");
const flat = (t: Tree, p = ""): Record<string, string> =>
  Object.fromEntries(Object.entries(t).flatMap(([k, v]) => (typeof v === "string" ? [[`${p}${k}`, v]] : Object.entries(flat(v, `${p}${k}.`)))));

describe("translations", () => {
  const en = load("en");
  it.each(locales.filter((l) => l !== "en"))("%s has exactly the same keys as English", (l) => {
    expect(keys(load(l))).toEqual(keys(en));
  });
  it.each(locales.filter((l) => l !== "en"))("%s keeps the same {placeholders}", (l) => {
    const a = flat(en);
    const b = flat(load(l));
    for (const k of Object.keys(a)) expect([k, placeholders(b[k])]).toEqual([k, placeholders(a[k])]);
  });
  it("every interest has a label", () => {
    const labels = (en.interests as Tree) ?? {};
    for (const i of INTERESTS) expect(labels[i]).toBeTypeOf("string");
  });
});
