import type { ReactNode } from "react";
import { CircleCheck, CircleX, Info, TriangleAlert } from "lucide-react";
import { cn } from "@/utils/cn";

export type Tone = "success" | "warning" | "error" | "info";

const tones: Record<Tone, { box: string; icon: string; Icon: typeof Info }> = {
  success: { box: "bg-success-50 border-success-600", icon: "text-success-600", Icon: CircleCheck },
  warning: { box: "bg-warning-50 border-warning-600", icon: "text-warning-600", Icon: TriangleAlert },
  error: { box: "bg-error-50 border-error-600", icon: "text-error-600", Icon: CircleX },
  info: { box: "bg-info-50 border-info-600", icon: "text-info-600", Icon: Info },
};

/** Inline message with a status colour, icon and text (design system 7.8). */
export function Alert({
  tone = "info",
  title,
  children,
  action,
  className,
}: {
  tone?: Tone;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const t = tones[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn("flex gap-3 rounded-md border-l-4 px-4 py-3.5 text-[15px] text-navy-900", t.box, className)}
    >
      <t.Icon aria-hidden="true" className={cn("mt-0.5 size-5 shrink-0", t.icon)} strokeWidth={1.75} />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        {children ? <div className="mt-0.5 text-gray-700">{children}</div> : null}
        {action ? <div className="mt-3">{action}</div> : null}
      </div>
    </div>
  );
}
