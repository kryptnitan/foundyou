"use client";
import { useTranslations } from "next-intl";
import { useRef } from "react";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { useUserEvents } from "@/lib/useUserEvents";
import { cn } from "@/lib/cn";

const items = [
  { href: "/match", key: "match", icon: MatchIcon },
  { href: "/chats", key: "chats", icon: ChatsIcon },
  { href: "/profile", key: "profile", icon: ProfileIcon },
] as const;

export function BottomNav({ me, unread }: { me: string; unread: number }) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const router = useRouter();
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Keep the unread badge fresh: new DMs, reads, new connections.
  useUserEvents(me, (e) => {
    if (e.type === "account") return router.replace("/suspended");
    const relevant =
      (e.type === "dm_message" && e.msg.senderId !== me) || (e.type === "dm_read" && e.by === me) ||
      e.type === "kept" || e.type === "dm_removed";
    if (!relevant) return;
    if (pending.current) clearTimeout(pending.current);
    pending.current = setTimeout(() => router.refresh(), 400);
  });
  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-sand bg-surface/95 backdrop-blur">
      <ul className="mx-auto flex max-w-md justify-around px-2 pt-1.5">
        {items.map(({ href, key, icon: Icon }) => {
          const active = pathname.startsWith(href);
          return (
            <li key={key}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-w-20 flex-col items-center gap-0.5 rounded-2xl px-4 py-1.5 text-xs font-bold transition",
                  active ? "text-coral-ink" : "text-cocoa hover:text-espresso",
                )}
              >
                <span className={cn("relative rounded-full px-4 py-1 transition", active && "bg-coral/15")}>
                  <Icon active={active} />
                  {key === "chats" && unread > 0 && (
                    <span className="absolute -top-1 end-1 min-w-5 rounded-full border-2 border-surface bg-coral px-1 text-center text-[10px] font-black leading-4 text-white">
                      {unread > 99 ? "99+" : unread}
                    </span>
                  )}
                </span>
                {t(key)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function MatchIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill={active ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z" />
    </svg>
  );
}
function ChatsIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill={active ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 5.5h16v10H9l-5 4v-14z" />
    </svg>
  );
}
function ProfileIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill={active ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="12" cy="8.5" r="4" />
      <path d="M4.5 20c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5" strokeLinecap="round" />
    </svg>
  );
}
