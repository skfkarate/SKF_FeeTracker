import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Internal design preview | SKF FeeTrack",
  robots: { index: false, follow: false },
};

export default function DesignPreviewLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div data-design-preview="internal">
      <div
        role="note"
        className="border-b border-[color:var(--color-hairline)] bg-[color:var(--color-well)] px-[16px] py-[6px] text-center text-xs font-semibold uppercase tracking-wider text-[color:var(--color-text-dim)]"
      >
        Internal design preview · sample data
      </div>
      {children}
    </div>
  );
}
