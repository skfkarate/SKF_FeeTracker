import type { Student } from "@/lib/api";
import { remindableMonthlyAmount } from "@/lib/fee-status";
import { formatINR } from "@/lib/money";

export const FEE_REMINDER_TEMPLATE_STORAGE_KEY = "skf_feetrack_fee_reminder_template_v1";

export const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const DEFAULT_FEE_REMINDER_TEMPLATE = `Dear *{parent_name}*,

This is a gentle reminder that the karate training fee of *{pending_amount}* for *{student_name}* is pending for {month}.

Kindly clear the pending amount at your earliest convenience.

Thank you for your continued support.

— Team SKF`;

export function readFeeReminderTemplate() {
  if (typeof window === "undefined") return DEFAULT_FEE_REMINDER_TEMPLATE;
  return window.localStorage.getItem(FEE_REMINDER_TEMPLATE_STORAGE_KEY) || DEFAULT_FEE_REMINDER_TEMPLATE;
}

export function writeFeeReminderTemplate(template: string) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(FEE_REMINDER_TEMPLATE_STORAGE_KEY, template);
}

export function phoneValue(student: Student) {
  return String(student.whatsapp || student.phone || "").trim();
}

export function cleanIndianPhone(phone: string) {
  const input = phone.trim();
  if (!/^\+?[0-9][0-9 ()-]*$/.test(input)) return "";
  const compact = input.replace(/[ ()-]/g, "");
  const match = compact.match(/^(?:(?:\+91|91|0091|0))?([6-9]\d{9})$/);
  return match ? `91${match[1]}` : "";
}

export function studentName(student: Student) {
  return student.name || student.id || "Student";
}

export function branchMessageName(branch: string) {
  const normalized = String(branch || "").trim().toLowerCase();
  if (normalized === "herohalli") return "HEROHALLI";
  if (normalized === "mpsc" || normalized.includes("sports")) return "MP SPORTS CLUB";
  return String(branch || "SKF").trim().toUpperCase();
}

type ReminderPeriod = { branch: string; monthIndex: number; year: number; amount?: number };

export function replaceFeeReminderPlaceholders(
  template: string,
  student: Student,
  context: ReminderPeriod,
) {
  const amount = context.amount ?? remindableMonthlyAmount(student, context.monthIndex, context.year);
  return template
    .replace(/{student_name}/g, studentName(student))
    .replace(/{parent_name}/g, student.parentName || "Parent")
    .replace(/{pending_amount}/g, formatINR(amount))
    .replace(/{month_and_year}/g, `${MONTHS[context.monthIndex]} ${context.year}`)
    .replace(/{month}/g, `${MONTHS[context.monthIndex]} ${context.year}`)
    .replace(/{branch}/g, branchMessageName(context.branch))
    .replace(/{skf_id}/g, student.id);
}

export function unresolvedPlaceholders(message: string) {
  return message.match(/{[^}]+}/g) || [];
}

export function feeReminderWhatsAppUrl(
  template: string,
  student: Student,
  context: ReminderPeriod,
) {
  const amount = context.amount ?? remindableMonthlyAmount(student, context.monthIndex, context.year);
  if (!(amount > 0)) return "";
  return manualWhatsAppUrl(phoneValue(student), replaceFeeReminderPlaceholders(template, student, context));
}

export function manualWhatsAppUrl(phone: string, message: string) {
  const recipient = cleanIndianPhone(phone);
  return recipient ? `https://wa.me/${recipient}?text=${encodeURIComponent(message)}` : "";
}
