"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpDown, CircleDot, MapPin, Search, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { FieldError, inputClasses } from "@/components/ui/TextField";
import { PLACES } from "@/lib/places";
import { searchHref, validateSearch, type SearchQuery } from "@/lib/rides/search";
import { addDays, MAX_DAYS_AHEAD, nowInIndia } from "@/lib/rides/validation";
import { cn } from "@/utils/cn";

/**
 * Search panel for /find. Search fields and filters live in one form,
 * so every filter works together with the search. Results are loaded by the server
 * from the page address, which also makes searches easy to share and go back to.
 */
export function SearchForm({ initial, serverErrors }: { initial: SearchQuery; serverErrors: Record<string, string> }) {
  const id = useId();
  const router = useRouter();
  const [q, setQ] = useState<SearchQuery>(initial);
  const [errors, setErrors] = useState<Record<string, string>>(serverErrors);
  const [today, setToday] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const filtersOpen = Boolean(initial.vehicle || initial.after || initial.before || initial.seats > 1);

  useEffect(() => setToday(nowInIndia().date), []);
  // New results arrived (address changed): sync the form and stop the spinner
  useEffect(() => {
    setQ(initial);
    setErrors(serverErrors);
    setBusy(false);
  }, [initial, serverErrors]);

  const set = <K extends keyof SearchQuery>(k: K, v: SearchQuery[K]) => setQ((p) => ({ ...p, [k]: v }));

  function submit(e: FormEvent) {
    e.preventDefault();
    const found = validateSearch(q, nowInIndia().date);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    router.push(searchHref(q));
  }

  function clearAll() {
    setErrors({});
    setBusy(true);
    router.push("/find");
  }

  const field = (key: "from" | "to", label: string, icon: "from" | "to") => (
    <div className="grid gap-1.5">
      <label htmlFor={`${id}-${key}`} className="text-sm font-medium">{label}</label>
      <div className="relative">
        {icon === "from" ? (
          <CircleDot aria-hidden="true" className="pointer-events-none absolute top-3.5 left-3 size-5 text-blue-500" strokeWidth={1.75} />
        ) : (
          <MapPin aria-hidden="true" className="pointer-events-none absolute top-3.5 left-3 size-5 text-blue-500" strokeWidth={1.75} />
        )}
        <input
          id={`${id}-${key}`}
          name={key}
          list={`${id}-places`}
          value={q[key]}
          onChange={(e) => set(key, e.target.value)}
          placeholder="Any place"
          autoComplete="off"
          aria-invalid={errors[key] ? true : undefined}
          aria-describedby={errors[key] ? `${id}-${key}-err` : undefined}
          className={inputClasses(Boolean(errors[key]), "pl-10")}
        />
      </div>
      <FieldError id={`${id}-${key}-err`} message={errors[key]} />
    </div>
  );

  return (
    <form onSubmit={submit} noValidate role="search" aria-label="Find a ride" className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
      <datalist id={`${id}-places`}>
        {PLACES.map((p) => (
          <option key={p.id} value={p.name} />
        ))}
      </datalist>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_minmax(0,0.75fr)_minmax(0,0.6fr)] lg:items-start">
        {field("from", "Pickup", "from")}
        <button
          type="button"
          onClick={() => setQ((p) => ({ ...p, from: p.to, to: p.from }))}
          aria-label="Swap pickup and drop-off"
          className="grid size-11 place-self-center rounded-md border border-gray-200 bg-white text-gray-500 hover:bg-gray-50 hover:text-navy-900 max-lg:-my-1 lg:mt-7"
        >
          <ArrowUpDown aria-hidden="true" className="m-auto size-5 lg:rotate-90" strokeWidth={1.75} />
        </button>
        {field("to", "Drop-off", "to")}
        <div className="grid grid-cols-2 gap-3 lg:contents">
          <div className="grid gap-1.5">
            <label htmlFor={`${id}-date`} className="text-sm font-medium">
              Date <span className="font-normal text-gray-500">(any)</span>
            </label>
            <input id={`${id}-date`} name="date" type="date" value={q.date} min={today} max={today ? addDays(today, MAX_DAYS_AHEAD) : undefined}
              onChange={(e) => set("date", e.target.value)} aria-invalid={errors.date ? true : undefined}
              aria-describedby={errors.date ? `${id}-date-err` : undefined} className={inputClasses(Boolean(errors.date))} />
            <FieldError id={`${id}-date-err`} message={errors.date} />
          </div>
          <div className="grid gap-1.5">
            <label htmlFor={`${id}-time`} className="text-sm font-medium">
              Preferred time
            </label>
            <input id={`${id}-time`} name="time" type="time" value={q.time} onChange={(e) => set("time", e.target.value)}
              aria-invalid={errors.time ? true : undefined} aria-describedby={`${id}-time-hint${errors.time ? ` ${id}-time-err` : ""}`}
              className={inputClasses(Boolean(errors.time))} />
            <p id={`${id}-time-hint`} className="sr-only">Closest departure times are shown first.</p>
            <FieldError id={`${id}-time-err`} message={errors.time} />
          </div>
        </div>
      </div>

      <details className="group mt-4 rounded-md border border-gray-200" open={filtersOpen}>
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 text-sm font-semibold text-navy-900 [&::-webkit-details-marker]:hidden">
          <SlidersHorizontal aria-hidden="true" className="size-4 text-gray-500" />
          Filters
          {filtersOpen ? <span className="rounded-full bg-blue-50 px-2 text-xs text-blue-600">On</span> : null}
          <span className="ml-auto text-xs font-normal text-gray-500 group-open:hidden">Vehicle, seats, departure time</span>
        </summary>
        <div className="grid gap-4 border-t border-gray-200 p-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="grid gap-1.5">
            <span id={`${id}-veh`} className="text-sm font-medium">Vehicle</span>
            <div role="radiogroup" aria-labelledby={`${id}-veh`} className="grid grid-cols-3 gap-1.5">
              {(["", "car", "suv"] as const).map((v) => (
                <button key={v || "any"} type="button" role="radio" aria-checked={q.vehicle === v} onClick={() => set("vehicle", v)}
                  className={cn("min-h-11 rounded-md border text-sm", q.vehicle === v ? "border-blue-600 bg-blue-50 font-semibold" : "border-gray-200 hover:bg-gray-50")}>
                  {v === "" ? "Any" : v === "car" ? "Car" : "SUV"}
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-1.5">
            <label htmlFor={`${id}-seats`} className="text-sm font-medium">Seats needed</label>
            <select id={`${id}-seats`} name="seats" value={Number.isFinite(q.seats) ? q.seats : 1} onChange={(e) => set("seats", Number(e.target.value))}
              className={inputClasses(Boolean(errors.seats))}>
              {[1, 2, 3, 4].map((n) => (
                <option key={n} value={n}>{n} {n === 1 ? "seat" : "seats"}</option>
              ))}
            </select>
            <FieldError id={`${id}-seats-err`} message={errors.seats} />
          </div>
          <div className="grid gap-1.5">
            <label htmlFor={`${id}-after`} className="text-sm font-medium">Leaving after</label>
            <input id={`${id}-after`} name="after" type="time" value={q.after} onChange={(e) => set("after", e.target.value)}
              aria-invalid={errors.after ? true : undefined} className={inputClasses(Boolean(errors.after))} />
            <FieldError id={`${id}-after-err`} message={errors.after} />
          </div>
          <div className="grid gap-1.5">
            <label htmlFor={`${id}-before`} className="text-sm font-medium">Leaving before</label>
            <input id={`${id}-before`} name="before" type="time" value={q.before} onChange={(e) => set("before", e.target.value)}
              aria-invalid={errors.before ? true : undefined} aria-describedby={errors.before ? `${id}-before-err` : undefined}
              className={inputClasses(Boolean(errors.before))} />
            <FieldError id={`${id}-before-err`} message={errors.before} />
          </div>
        </div>
      </details>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" loading={busy} icon={<Search aria-hidden="true" className="size-5" />}>
          {busy ? "Searching…" : "Search"}
        </Button>
        <Button type="button" variant="ghost" onClick={clearAll} disabled={busy}>
          Clear all
        </Button>
      </div>
    </form>
  );
}
