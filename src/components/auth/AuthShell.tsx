import type { ReactNode } from "react";
import { CircleCheck } from "lucide-react";
import { MiniRoute } from "@/components/journeys/MiniRoute";
import { Container } from "@/components/layout/Container";
import { TAGLINE } from "@/lib/constants";

/**
 * Login / registration layout (design 11.2): a centred card,
 * with a navy panel beside it on desktop.
 */
export function AuthShell({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <Container className="py-8 lg:py-14">
      <div className="mx-auto grid max-w-[1000px] overflow-hidden rounded-xl border border-gray-200 bg-white shadow-md lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)]">
        <aside className="hidden flex-col justify-between gap-10 bg-navy-900 p-10 text-white lg:flex">
          <div>
            <p className="font-display text-3xl font-bold leading-tight">{TAGLINE}</p>
            <p className="mt-3 text-gray-300">One account to find rides and publish your own.</p>
          </div>
          <div className="rounded-lg bg-navy-800 p-5">
            <MiniRoute stops={["Pune", "Satara", "Karad", "Sangli"]} fromIndex={0} toIndex={1} onDark />
            <p className="mt-3 text-sm text-gray-300">Share any part of a journey, and pay only for your stretch.</p>
          </div>
          <ul className="grid gap-2 text-sm text-gray-300">
            {["Passwords are handled by Supabase Auth and never stored in plain text", "Your phone and email stay private", "Demonstration prototype with fictional data"].map((t) => (
              <li key={t} className="flex gap-2">
                <CircleCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-blue-200" />
                {t}
              </li>
            ))}
          </ul>
        </aside>
        <div className="p-5 sm:p-10">
          <h1 className="text-2xl font-bold lg:text-3xl">{title}</h1>
          {description ? <p className="mt-2 text-gray-500">{description}</p> : null}
          <div className="mt-6">{children}</div>
        </div>
      </div>
    </Container>
  );
}
