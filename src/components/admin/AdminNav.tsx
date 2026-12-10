"use client";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

export function AdminNav() {
  const t = useTranslations("admin");
  const path = usePathname();
  const items = [
    { href: "/admin", label: t("overview"), active: path === "/admin" },
    { href: "/admin/users", label: t("users"), active: path.startsWith("/admin/users") },
    { href: "/admin/settings", label: t("settings"), active: path.startsWith("/admin/settings") },
  ];
  return (
    <nav className="flex gap-1">
      {items.map((i) => (
        <Link
          key={i.href} href={i.href} aria-current={i.active ? "page" : undefined}
          className={cn("rounded-full px-3 py-1.5 text-sm font-bold transition", i.active ? "bg-coral text-white" : "text-cocoa hover:bg-sand/60")}
        >
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
