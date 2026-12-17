"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import PageShell from "@/components/ui/PageShell";
import NotificationBell from "@/components/common/NotificationBell";
import { useFeeTrackAuth } from "@/lib/client-auth";
import { DESTINATION_TILES, visibleTiles } from "@/lib/navigation";

const sections = [
  {
    title: "Sporting development",
    keys: ["performance", "recognition", "rankings", "practice"],
  },
  { title: "Communication", keys: ["messages", "birthdays"] },
  {
    title: "Administration",
    keys: ["certificates", "management", "timetable", "shop", "media", "insights", "activity"],
  },
];

export default function AcademyPage() {
  const { user, role, checking } = useFeeTrackAuth();
  if (checking || !user) return null;
  const tools = visibleTiles(DESTINATION_TILES, role);
  return (
    <PageShell hud={{ title: "Academy", bell: <NotificationBell /> }}>
      <header className="workspace-head">
        <h1 className="ws-title">Academy</h1>
      </header>
      <div className="academy-sections">
        {sections.map(({ title, keys }) => {
          const links = keys.flatMap((key) =>
            tools.filter((tile) => tile.key === key),
          );
          return (
            links.length > 0 && (
              <section key={title}>
                <h2 className="surface-title">{title}</h2>
                <div className="surface-card">
                  {links.map(({ href, icon: Icon, label, description }) => (
                    <Link key={href} href={href} className="list-row">
                      <Icon size={20} aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="list-row-title block">{label}</span>
                        <span className="list-row-sub block">
                          {description}
                        </span>
                      </span>
                      <ChevronRight size={16} aria-hidden="true" />
                    </Link>
                  ))}
                </div>
              </section>
            )
          );
        })}
      </div>
      <Link href="/account" className="list-row mt-[24px]">
        Account &amp; notification settings
        <ChevronRight size={16} />
      </Link>
    </PageShell>
  );
}
