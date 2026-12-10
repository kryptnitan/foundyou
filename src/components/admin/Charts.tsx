"use client";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { cn } from "@/lib/cn";

/**
 * Small, dependency-free charts for the admin dashboard.
 * Per the dataviz rules: one series per chart (no legend needed), thin bars with rounded data ends
 * on the baseline, recessive axis, hover tooltip on every bar, and a table view for every chart.
 */

export function DailyBars({
  title, points, color = "bg-chart-main", unitLabel,
}: { title: string; points: { day: string; n: number }[]; color?: string; unitLabel: string }) {
  const t = useTranslations("admin");
  const format = useFormatter();
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const max = Math.max(1, ...points.map((p) => p.n));
  const total = points.reduce((a, p) => a + p.n, 0);
  const label = (d: string) => format.dateTime(new Date(`${d}T12:00:00`), { day: "numeric", month: "short" });
  const h = hover !== null ? points[hover] : null;

  return (
    <figure className="rounded-card bg-surface p-4 shadow-soft">
      <figcaption className="flex items-baseline justify-between gap-2">
        <span className="font-display font-black">{title}</span>
        <button type="button" onClick={() => setTable((v) => !v)} className="text-xs font-semibold text-cocoa underline-offset-2 hover:underline">
          {table ? t("chartView") : t("tableView")}
        </button>
      </figcaption>
      <p className="mt-0.5 text-sm text-cocoa">
        {t("last30")} · <span className="font-bold tabular-nums text-espresso">{total.toLocaleString()}</span>
      </p>

      {table ? (
        <div className="mt-3 max-h-52 overflow-y-auto text-sm">
          <table className="w-full">
            <thead><tr className="text-start text-cocoa"><th className="text-start font-semibold">{t("date")}</th><th className="text-end font-semibold">{t("count")}</th></tr></thead>
            <tbody>
              {[...points].reverse().map((p) => (
                <tr key={p.day} className="border-t border-sand"><td className="py-1">{label(p.day)}</td><td className="py-1 text-end tabular-nums">{p.n}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative mt-3" onMouseLeave={() => setHover(null)}>
          <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center gap-2 text-[11px] text-cocoa">
            <span className="tabular-nums">{max}</span>
            <span className="h-px flex-1 border-t border-dashed border-sand" />
          </div>
          <div className="flex h-36 items-end gap-[2px] pt-4" role="img" aria-label={`${title}: ${total}`}>
            {points.map((p, i) => (
              <div
                key={p.day}
                className="group relative flex h-full flex-1 items-end"
                onMouseEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                tabIndex={0}
                aria-label={`${label(p.day)}: ${p.n} ${unitLabel}`}
              >
                <div
                  className={cn("w-full rounded-t-[4px] transition-opacity", color, hover !== null && hover !== i && "opacity-40")}
                  style={{ height: p.n ? `${Math.max(3, (p.n / max) * 100)}%` : "2px", opacity: p.n ? undefined : 0.25 }}
                />
              </div>
            ))}
          </div>
          <div className="mt-1 flex justify-between border-t border-sand pt-1 text-[11px] text-cocoa">
            <span>{label(points[0]?.day ?? "")}</span>
            <span>{label(points[Math.floor(points.length / 2)]?.day ?? "")}</span>
            <span>{label(points[points.length - 1]?.day ?? "")}</span>
          </div>
          {h && hover !== null && (
            <div
              className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full rounded-xl bg-espresso px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap text-cream shadow-lift"
              style={{ left: `${((hover + 0.5) / points.length) * 100}%` }}
            >
              {label(h.day)} · <span className="tabular-nums">{h.n}</span> {unitLabel}
            </div>
          )}
        </div>
      )}
    </figure>
  );
}

/** Labeled horizontal bars. The label + number carry identity; color is a supporting cue. */
export function BarList({
  title, rows, total, empty, colorFor,
}: {
  title: string;
  rows: { key: string; label: React.ReactNode; n: number }[];
  total?: number;
  empty: string;
  colorFor?: (key: string) => string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  const sum = total ?? rows.reduce((a, r) => a + r.n, 0);
  return (
    <section className="rounded-card bg-surface p-4 shadow-soft">
      <h3 className="font-display font-black">{title}</h3>
      {rows.length === 0 || sum === 0 ? (
        <p className="mt-3 text-sm text-cocoa">{empty}</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-2.5">
          {rows.map((r) => (
            <li key={r.key} title={`${r.n}`}>
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="min-w-0 truncate font-semibold">{r.label}</span>
                <span className="shrink-0 tabular-nums text-cocoa">
                  <span className="font-bold text-espresso">{r.n.toLocaleString()}</span>
                  {sum > 0 && <span className="ms-1.5 text-xs">{Math.round((r.n / sum) * 100)}%</span>}
                </span>
              </div>
              <div className="mt-1 h-2 rounded-full bg-chart-track">
                <div
                  className={cn("h-2 rounded-full", colorFor?.(r.key) ?? "bg-chart-main")}
                  style={{ width: `${r.n ? Math.max(2, (r.n / max) * 100) : 0}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function StatTile({
  label, value, sub, hint, tone = "default",
}: { label: string; value: React.ReactNode; sub?: React.ReactNode; hint?: string; tone?: "default" | "good" | "warn" }) {
  return (
    <div className="rounded-card bg-surface p-4 shadow-soft" title={hint}>
      <p className="text-sm font-semibold text-cocoa">{label}</p>
      <p className={cn("mt-1 font-display text-3xl font-black tabular-nums", tone === "good" && "text-mint-ink", tone === "warn" && "text-brick-ink")}>
        {value}
      </p>
      {sub && <p className="mt-0.5 text-sm text-cocoa">{sub}</p>}
    </div>
  );
}
