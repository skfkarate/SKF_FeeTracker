import { cx } from "@/lib/cx";
import type {
  StudentRowStatus,
  StudentRowStatusTone,
} from "@/lib/student-row-status";

const TONE_CLASS: Record<StudentRowStatusTone, string> = {
  paid: "text-[color:var(--status-paid-text)]",
  pending: "text-[color:var(--status-pending-text)]",
  neutral: "text-[color:var(--color-text-dim)]",
};

export default function FeeRowStatus({ status }: { status: StudentRowStatus }) {
  return (
    <span className="flex w-[56px] justify-center text-center" aria-hidden="true">
      <span
        className={cx(
          "text-xs font-semibold uppercase leading-[14px] tracking-[0.08em]",
          TONE_CLASS[status.tone],
        )}
      >
        {status.word}
      </span>
    </span>
  );
}
