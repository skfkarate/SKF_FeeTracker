import type { EventCollectionItem, Student } from "@/lib/api";
import { POSTER_EVENTS } from "@/lib/reminder-calendar";
import { formatINR } from "@/lib/money";

export type TimelineKind = "event" | "birthday" | "poster";

export type TimelineItem = {
  id: string;
  kind: TimelineKind;
  title: string;
  date: Date;
  dateKey: string;
  category: string;
  meta: string;
  detail: string;
  status: string;
  href?: string;
  branch?: "MPSC" | "Herohalli";
  /** Age the student turns on this birthday, when the birth year is valid. */
  turning?: number;
  studentId?: string;
};

export function dateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function startOfToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "numeric", day: "numeric",
  }).formatToParts(now);
  const get = (key: string) => Number(parts.find((part) => part.type === key)?.value);
  return new Date(get("year"), get("month") - 1, get("day"));
}

export function daysUntil(date: Date) {
  return Math.round((date.getTime() - startOfToday().getTime()) / 86_400_000);
}

export function makeDate(year: number, month: number, day: number) {
  const date = new Date(year, month, day);
  if (date.getFullYear() !== year || date.getMonth() !== month || date.getDate() !== day) return null;
  return date;
}

export function parseEventDate(value?: string | null) {
  if (!value) return null;
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return Number.isFinite(date.getTime()) ? date : null;
}

export function formatDate(date: Date) {
  return date.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

export function formatMonth(date: Date) {
  return date.toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });
}

export function eventTypeLabel(value?: string | null) {
  const text = String(value || "event").replace(/[-_]+/g, " ").trim();
  return text
    .split(" ")
    .filter(Boolean)
    .map((word) => `${word.charAt(0).toUpperCase()}${word.slice(1)}`)
    .join(" ") || "Event";
}

export function branchLabel(value?: string | null) {
  const branch = String(value || "").trim();
  const normalized = branch.toLowerCase();
  if (!branch || ["overall", "all", "all branch", "all branches", "both"].includes(normalized)) return "All Branch";
  if (["m p sports club", "mp sports club", "mpsc"].includes(normalized)) return "MPSC";
  return branch;
}

export function studentName(student: Student) {
  return String(student.name || student.id || "SKF Athlete").trim();
}

export function buildEventItems(events: EventCollectionItem[]): TimelineItem[] {
  return events
    .flatMap((item): TimelineItem[] => {
      const date = parseEventDate(item.event.date);
      if (!date) return [];
      const resultsText = item.event.isResultsPublished
        ? "Results published"
        : item.event.results?.length
          ? `${item.event.results.length} result entries saved`
          : "Results pending";

      return [{
        id: `event:${item.event.id}`,
        kind: "event" as const,
        title: item.event.name,
        date,
        dateKey: dateKey(date),
        category: eventTypeLabel(item.event.type),
        meta: `${branchLabel(item.event.hostingBranch)} • ${item.event.status || "upcoming"}`,
        detail: `${item.event.participants.length} assigned • ${resultsText} • Pending ${formatINR(item.collection.pending)}`,
        status: item.event.isPublished ? "Published" : "Draft",
        href: "/events",
      }];
    });
}

export function buildPosterItems(year: number): TimelineItem[] {
  return POSTER_EVENTS
    .flatMap((event): TimelineItem[] => {
      const date = makeDate(year, event.month, event.day);
      if (!date) return [];
      return [{
        id: `poster:${event.id}:${year}`,
        kind: "poster" as const,
        title: event.name,
        date,
        dateKey: dateKey(date),
        category: event.category,
        meta: event.category,
        detail: event.notes,
        status: daysUntil(date) === 0 ? "Today" : daysUntil(date) === 1 ? "Tomorrow" : "Scheduled",
      }];
    });
}

export function buildBirthdayItems(year: number, branch: "MPSC" | "Herohalli", students: Student[]): TimelineItem[] {
  return students
    .filter((student) => String(student.status || "").toLowerCase() !== "discontinued")
    .flatMap((student): TimelineItem[] => {
      if (!student.dateOfBirth) return [];
      const birthDate = parseEventDate(student.dateOfBirth);
      if (!birthDate) return [];
      const date = makeDate(year, birthDate.getMonth(), birthDate.getDate());
      if (!date) return [];
      const turning = year - birthDate.getFullYear();

      return [{
        id: `birthday:${branch}:${student.id}:${year}`,
        kind: "birthday" as const,
        title: studentName(student),
        date,
        dateKey: dateKey(date),
        category: "Birthday",
        meta: `${branch} • ${student.id}`,
        detail: "",
        status: daysUntil(date) === 0 ? "Today" : daysUntil(date) === 1 ? "Tomorrow" : "Scheduled",
        href: `/students/${branch}`,
        branch,
        studentId: student.id,
        turning: turning > 0 && turning < 100 ? turning : undefined,
      }];
    });
}
