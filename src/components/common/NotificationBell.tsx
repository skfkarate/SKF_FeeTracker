import Link from "next/link";
import { Bell } from "lucide-react";

export default function NotificationBell({ proofBranch = "Overall" }: { proofBranch?: string }) {
  return <Link className="shell-icon-button" aria-label="Notifications" href={proofBranch === "Overall" ? "/notifications" : `/notifications?branch=${encodeURIComponent(proofBranch)}`}>
    <Bell size={20} aria-hidden="true" />
  </Link>;
}
