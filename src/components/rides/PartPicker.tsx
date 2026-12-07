"use client";

import { useEffect, useId, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Spinner } from "@/components/ui/Spinner";
import { inputClasses } from "@/components/ui/TextField";

/**
 * Choose your pickup, drop-off and seats on this journey.
 * Changing a choice updates the page address; the server then recalculates
 * free seats and your share from the database.
 */
export function PartPicker({ names, from, to, seats }: { names: string[]; from: number; to: number; seats: number }) {
  const id = useId();
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [v, setV] = useState({ from, to, seats });
  useEffect(() => setV({ from, to, seats }), [from, to, seats]);

  function go(next: { from: number; to: number; seats: number }) {
    // Keep drop-off after pickup
    const fixed = { ...next, to: next.to <= next.from ? next.from + 1 : next.to };
    setV(fixed);
    startTransition(() => {
      router.replace(`${pathname}?from=${fixed.from}&to=${fixed.to}&seats=${fixed.seats}`, { scroll: false });
    });
  }

  const last = names.length - 1;
  return (
    <div className="grid gap-3" aria-busy={pending || undefined}>
      <div className="grid grid-cols-2 gap-3">
        <div className="grid gap-1.5">
          <label htmlFor={`${id}-from`} className="text-sm font-medium">Pickup</label>
          <select id={`${id}-from`} value={v.from} onChange={(e) => go({ ...v, from: Number(e.target.value) })} className={inputClasses(false)}>
            {names.slice(0, last).map((n, i) => (
              <option key={`${n}-${i}`} value={i}>{n}</option>
            ))}
          </select>
        </div>
        <div className="grid gap-1.5">
          <label htmlFor={`${id}-to`} className="text-sm font-medium">Drop-off</label>
          <select id={`${id}-to`} value={v.to} onChange={(e) => go({ ...v, to: Number(e.target.value) })} className={inputClasses(false)}>
            {names.map((n, i) => (i > v.from ? <option key={`${n}-${i}`} value={i}>{n}</option> : null))}
          </select>
        </div>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
        <div className="grid gap-1.5">
          <label htmlFor={`${id}-seats`} className="text-sm font-medium">Seats</label>
          <select id={`${id}-seats`} value={v.seats} onChange={(e) => go({ ...v, seats: Number(e.target.value) })} className={inputClasses(false)}>
            {[1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>{n} {n === 1 ? "seat" : "seats"}</option>
            ))}
          </select>
        </div>
        <span className="mb-3 inline-flex h-5 w-24 items-center gap-2 text-sm text-gray-500" role="status">
          {pending ? (
            <>
              <Spinner size="sm" /> Updating…
            </>
          ) : null}
        </span>
      </div>
    </div>
  );
}
