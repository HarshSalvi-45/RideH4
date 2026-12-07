"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpDown, CalendarDays, CircleDot, MapPin, Search, TriangleAlert, Users } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { PLACES } from "@/lib/places";
import { TIMEZONE } from "@/lib/constants";

/** Today's date in India as YYYY-MM-DD. */
function todayInIndia(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE }).format(new Date());
}

const field =
  "h-12 w-full rounded-md border border-gray-200 bg-white pl-10 pr-3 text-base text-navy-900 " +
  "focus:border-blue-500 focus:ring-[3px] focus:ring-blue-500/25 focus:outline-none";

/**
 * Hero search panel (design 11.1). Sends the search to /find as URL parameters.
 * Stacks on mobile, becomes a single row on desktop.
 */
export function HeroSearch() {
  const router = useRouter();
  const id = useId();
  const [from, setFrom] = useState("Pune");
  const [to, setTo] = useState("");
  const [date, setDate] = useState("");
  const [seats, setSeats] = useState(1);
  const [minDate, setMinDate] = useState<string | undefined>(undefined);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Set after mount so server and browser render the same HTML
  useEffect(() => setMinDate(todayInIndia()), []);

  function swap() {
    setFrom(to);
    setTo(from);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!from || !to) return setError("Choose both a pickup and a drop-off.");
    if (from === to) return setError("Pickup and drop-off must be different places.");
    if (date && minDate && date < minDate) return setError("Choose today or a future date.");
    setError("");
    setBusy(true);
    const params = new URLSearchParams({ from, to });
    if (seats > 1) params.set("seats", String(seats));
    if (date) params.set("date", date);
    router.push(`/find?${params.toString()}`);
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-label="Search for a ride"
      className="rounded-xl bg-white p-4 text-navy-900 shadow-lg sm:p-5"
    >
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,0.55fr)_auto] lg:items-end">
        <div className="grid gap-1.5">
          <label htmlFor={`${id}-from`} className="text-sm font-medium">
            Pickup
          </label>
          <div className="relative">
            <CircleDot aria-hidden="true" className="pointer-events-none absolute top-3.5 left-3 size-5 text-blue-500" strokeWidth={1.75} />
            <select id={`${id}-from`} className={field} value={from} onChange={(e) => setFrom(e.target.value)}>
              <option value="">Choose pickup</option>
              {PLACES.map((p) => (
                <option key={p.id} value={p.name}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={swap}
          aria-label="Swap pickup and drop-off"
          className="grid size-11 place-self-end rounded-md border border-gray-200 bg-white text-gray-500 hover:bg-gray-50 hover:text-navy-900 max-lg:-my-1 max-lg:place-self-center lg:mb-0.5"
        >
          <ArrowUpDown aria-hidden="true" className="m-auto size-5 lg:rotate-90" strokeWidth={1.75} />
        </button>

        <div className="grid gap-1.5">
          <label htmlFor={`${id}-to`} className="text-sm font-medium">
            Drop-off
          </label>
          <div className="relative">
            <MapPin aria-hidden="true" className="pointer-events-none absolute top-3.5 left-3 size-5 text-blue-500" strokeWidth={1.75} />
            <select id={`${id}-to`} className={field} value={to} onChange={(e) => setTo(e.target.value)}>
              <option value="">Choose drop-off</option>
              {PLACES.map((p) => (
                <option key={p.id} value={p.name}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-3 lg:contents">
          <div className="grid gap-1.5">
            <label htmlFor={`${id}-date`} className="text-sm font-medium">
              Date <span className="font-normal text-gray-500">(optional)</span>
            </label>
            <div className="relative">
              <CalendarDays aria-hidden="true" className="pointer-events-none absolute top-3.5 left-3 size-5 text-gray-500" strokeWidth={1.75} />
              <input
                id={`${id}-date`}
                type="date"
                className={field}
                value={date}
                min={minDate}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
          </div>
          <div className="grid gap-1.5">
            <label htmlFor={`${id}-seats`} className="text-sm font-medium">
              Seats
            </label>
            <div className="relative">
              <Users aria-hidden="true" className="pointer-events-none absolute top-3.5 left-3 size-5 text-gray-500" strokeWidth={1.75} />
              <select id={`${id}-seats`} className={field} value={seats} onChange={(e) => setSeats(Number(e.target.value))}>
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <Button type="submit" size="lg" loading={busy} icon={<Search aria-hidden="true" className="size-5" />} className="w-full lg:w-auto">
          Find a ride
        </Button>
      </div>

      {error ? (
        <p role="alert" className="mt-3 flex items-center gap-2 text-sm text-error-600">
          <TriangleAlert aria-hidden="true" className="size-4 shrink-0" />
          {error}
        </p>
      ) : null}
    </form>
  );
}
