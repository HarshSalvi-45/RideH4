"use client";

import { useActionState, useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowDown, ArrowUp, CirclePlus, Map as MapIcon, MapPin, Minus, Pencil, Plus, Trash2 } from "lucide-react";
import { PlacePicker } from "@/components/map/PlacePicker";
import { RouteMap } from "@/components/map/RouteMap";
import { coordsOf, nameKey } from "@/lib/geo/coords";
import { roadRoute } from "@/lib/geo/osrm";
import type { LatLng } from "@/lib/geo/types";
import { useFieldErrors } from "@/components/auth/useFieldErrors";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { FieldError, inputClasses } from "@/components/ui/TextField";
import { PLACES, suggestKm } from "@/lib/places";
import { publishRideAction } from "@/lib/rides/actions";
import {
  MAX_DAYS_AHEAD,
  MAX_DESCRIPTION,
  MAX_RUPEES_PER_KM,
  MAX_SEATS,
  MAX_STOPS,
  SUGGESTED_RUPEES_PER_KM,
  addDays,
  nowInIndia,
  routeOf,
  totalKm,
  validateCost,
  validateRoute,
  validateSchedule,
  type PublishDraft,
} from "@/lib/rides/validation";
import { IDLE } from "@/types";
import type { VehicleCategory } from "@/types/db";
import { cn } from "@/utils/cn";
import { formatClock, formatDay, formatINR } from "@/utils/format";
import { RouteTimeline } from "./RouteTimeline";

const STEPS = ["Route", "Details", "Cost", "Review"] as const;
const DRAFT_KEY = "rideh4-publish-draft";

type Stop = { key: number; name: string };

const pairKey = (a: string, b: string) => `${a.trim().toLowerCase()}|${b.trim().toLowerCase()}`;

/** Which step a field belongs to (to send people back to fix server-side errors). */
function stepOf(field: string): number {
  if (["date", "time", "seats", "vehicle"].includes(field)) return 1;
  if (["costRupees", "description"].includes(field)) return 2;
  return 0;
}

export function PublishForm() {
  const id = useId();
  const [state, action, pending] = useActionState(publishRideAction, IDLE);
  const { errors, setErrors, setField } = useFieldErrors(state);
  const topRef = useRef<HTMLDivElement>(null);
  const nextKey = useRef(1);

  const [step, setStep] = useState(0);
  const [origin, setOrigin] = useState("Pune");
  const [destination, setDestination] = useState("");
  const [stops, setStops] = useState<Stop[]>([]);
  const [kmTyped, setKmTyped] = useState<Record<string, string>>({});
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [vehicle, setVehicle] = useState<VehicleCategory>("car");
  const [seats, setSeats] = useState(3);
  const [costRupees, setCostRupees] = useState("");
  const [description, setDescription] = useState("");
  const [now, setNow] = useState<{ date: string; time: string } | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [picked, setPicked] = useState<Record<string, LatLng>>({});
  const [roadKm, setRoadKm] = useState<Record<string, number>>({});
  const [picking, setPicking] = useState<{ field: string; label: string; set: (v: string) => void; current: string } | null>(null);

  // Route, distances and the draft the server receives
  const route = routeOf({ origin, destination, stops: stops.map((s) => s.name) });
  const segmentKm = route.slice(0, -1).map((from, i) => {
    const to = route[i + 1] ?? "";
    const typed = kmTyped[pairKey(from, to)];
    if (typed !== undefined) return typed;
    const road = roadKm[pairKey(from, to)];
    if (road) return String(road);
    const s = suggestKm(from, to);
    return s ? String(s) : "";
  });
  const routeCoords = route.map((name) => coordsOf(name, picked));
  const coordsSig = JSON.stringify(routeCoords);
  const draft: PublishDraft = {
    origin,
    destination,
    stops: stops.map((s) => s.name),
    segmentKm,
    date,
    time,
    vehicle,
    seats,
    costRupees,
    description,
    coords: Object.fromEntries(route.map((n) => [nameKey(n), picked[nameKey(n)]]).filter(([, c]) => c)),
  };
  const routeKm = totalKm(segmentKm);
  const kmOk = Number.isFinite(routeKm) && routeKm > 0;
  const suggestedCost = kmOk ? Math.round(routeKm * SUGGESTED_RUPEES_PER_KM) : 0;
  const cumulative = useMemo(() => {
    let sum = 0;
    return [0, ...segmentKm.map((k) => (sum += Number(k) || 0))];
  }, [segmentKm]);

  // Restore a draft kept in this browser tab; set today's date in India
  useEffect(() => {
    setNow(nowInIndia());
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY);
      if (raw) {
        const d = JSON.parse(raw);
        if (typeof d.origin === "string") setOrigin(d.origin);
        if (typeof d.destination === "string") setDestination(d.destination);
        if (Array.isArray(d.stops)) setStops(d.stops.slice(0, MAX_STOPS).map((name: string) => ({ key: nextKey.current++, name: String(name) })));
        if (d.kmTyped && typeof d.kmTyped === "object") setKmTyped(d.kmTyped);
        if (typeof d.date === "string") setDate(d.date);
        if (typeof d.time === "string") setTime(d.time);
        if (d.vehicle === "car" || d.vehicle === "suv") setVehicle(d.vehicle);
        if (Number.isInteger(d.seats)) setSeats(Math.min(MAX_SEATS, Math.max(1, d.seats)));
        if (typeof d.costRupees === "string") setCostRupees(d.costRupees);
        if (typeof d.description === "string") setDescription(d.description);
        if (d.picked && typeof d.picked === "object") setPicked(d.picked);
      }
    } catch {
      /* storage unavailable: start fresh */
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      sessionStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({ origin, destination, stops: stops.map((s) => s.name), kmTyped, date, time, vehicle, seats, costRupees, description, picked }),
      );
    } catch {
      /* ignore */
    }
  }, [loaded, origin, destination, stops, kmTyped, date, time, vehicle, seats, costRupees, description, picked]);

  // Road distances from OpenStreetMap when every place on the route has a location
  useEffect(() => {
    const pts = JSON.parse(coordsSig) as (LatLng | null)[];
    if (pts.length < 2 || pts.some((p) => !p)) return;
    let stale = false;
    const t = setTimeout(() => {
      roadRoute(pts as LatLng[]).then((r) => {
        if (stale || !r || r.legsKm.length !== pts.length - 1) return;
        setRoadKm((m) => {
          const next = { ...m };
          r.legsKm.forEach((km, i) => {
            if (km > 0) next[pairKey(route[i] ?? "", route[i + 1] ?? "")] = Math.max(1, Math.round(km));
          });
          return next;
        });
      });
    }, 400);
    return () => {
      stale = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coordsSig]);

  // Server said something is wrong: go to the first step with an error
  useEffect(() => {
    if (state.status === "error" && state.fieldErrors) {
      const steps = Object.keys(state.fieldErrors).map(stepOf);
      if (steps.length) setStep(Math.min(...steps));
    }
  }, [state]);

  function goTo(n: number) {
    setStep(n);
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function next() {
    const found =
      step === 0 ? validateRoute(draft) : step === 1 ? validateSchedule(draft, now ?? nowInIndia()) : validateCost(draft, routeKm);
    setErrors(found);
    if (Object.keys(found).length) return;
    if (step === 1 && !costRupees && suggestedCost) setCostRupees(String(suggestedCost));
    goTo(step + 1);
  }

  function addStop() {
    if (stops.length >= MAX_STOPS) return;
    setStops((s) => [...s, { key: nextKey.current++, name: "" }]);
  }
  function moveStop(i: number, dir: -1 | 1) {
    setStops((s) => {
      const j = i + dir;
      if (j < 0 || j >= s.length) return s;
      const copy = [...s];
      [copy[i], copy[j]] = [copy[j] as Stop, copy[i] as Stop];
      return copy;
    });
  }
  function removeStop(i: number) {
    setStops((s) => s.filter((_, k) => k !== i));
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    if (step !== 3) {
      e.preventDefault();
      next();
      return;
    }
    try {
      sessionStorage.removeItem(DRAFT_KEY);
    } catch {
      /* ignore */
    }
  }

  const placeInput = (
    value: string,
    onChange: (v: string) => void,
    label: string,
    field: string,
    icon: "start" | "stop" | "end",
  ) => (
    <div className="grid gap-1.5">
      <label htmlFor={`${id}-${field}`} className="text-sm font-medium">
        {label}
      </label>
      <div className="relative">
        <span className="pointer-events-none absolute top-3.5 left-3 text-blue-500" aria-hidden="true">
          {icon === "end" ? (
            <MapPin className="size-5" strokeWidth={1.75} />
          ) : (
            <span className={cn("mt-1 ml-1 block size-3 rounded-full border-2 border-blue-500", icon === "start" && "bg-blue-500")} />
          )}
        </span>
        <input
          id={`${id}-${field}`}
          list={`${id}-places`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => value && setField(field, validateRoute(draft)[field])}
          placeholder="Choose or type a place"
          autoComplete="off"
          aria-invalid={errors[field] ? true : undefined}
          aria-describedby={errors[field] ? `${id}-${field}-err` : undefined}
          className={inputClasses(Boolean(errors[field]), "pl-10 pr-12")}
        />
        <button
          type="button"
          onClick={() => setPicking({ field, label, set: onChange, current: value })}
          aria-label={`Choose ${label.toLowerCase()} on the map`}
          title="Choose on map"
          className="absolute top-0 right-0 grid size-12 place-items-center rounded-r-md text-blue-600 hover:bg-blue-50"
        >
          <MapIcon aria-hidden="true" className="size-5" />
        </button>
      </div>
      <FieldError id={`${id}-${field}-err`} message={errors[field]} />
    </div>
  );

  const today = now?.date;

  return (
    <form action={action} onSubmit={onSubmit} noValidate>
      <input type="hidden" name="draft" value={JSON.stringify(draft)} />
      <datalist id={`${id}-places`}>
        {PLACES.map((p) => (
          <option key={p.id} value={p.name} />
        ))}
      </datalist>

      <div ref={topRef} className="scroll-mt-24" />
      {/* Progress */}
      <nav aria-label="Publish steps" className="mb-6">
        <p className="text-sm font-semibold text-blue-600">
          Step {step + 1} of {STEPS.length}: {STEPS[step]}
        </p>
        <ol className="mt-2 grid grid-cols-4 gap-2">
          {STEPS.map((s, i) => (
            <li key={s}>
              <span className={cn("block h-1.5 rounded-full", i <= step ? "bg-blue-600" : "bg-gray-200")} aria-hidden="true" />
              <span className={cn("mt-1.5 hidden text-xs sm:block", i === step ? "font-semibold text-navy-900" : "text-gray-500")}>
                {s}
              </span>
            </li>
          ))}
        </ol>
      </nav>

      {state.status === "error" && state.message ? <Alert tone="error" title={state.message} className="mb-5" /> : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-start">
        <div className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
          {/* STEP 1: ROUTE */}
          {step === 0 ? (
            <fieldset className="grid gap-5">
              <legend className="sr-only">Route</legend>
              <div>
                <h2 className="font-sans text-lg font-semibold">Where are you going?</h2>
                <p className="mt-1 text-sm text-gray-500">
                  Choose places from the list or type your own. Add stops on the way so passengers can join part of the route.
                </p>
              </div>

              {placeInput(origin, setOrigin, "Starting location", "origin", "start")}

              <div className="grid gap-3 border-l-2 border-dashed border-gray-300 pl-4">
                {stops.map((s, i) => (
                  <div key={s.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
                    {placeInput(
                      s.name,
                      (v) => setStops((all) => all.map((x, k) => (k === i ? { ...x, name: v } : x))),
                      `Stop ${i + 1}`,
                      `stop-${i}`,
                      "stop",
                    )}
                    <div className={cn("flex gap-1", errors[`stop-${i}`] && "mb-6")}>
                      <button type="button" onClick={() => moveStop(i, -1)} disabled={i === 0} aria-label={`Move stop ${i + 1} up`} className="grid size-11 place-items-center rounded-md border border-gray-200 text-gray-700 hover:bg-gray-50 disabled:opacity-40">
                        <ArrowUp aria-hidden="true" className="size-4" />
                      </button>
                      <button type="button" onClick={() => moveStop(i, 1)} disabled={i === stops.length - 1} aria-label={`Move stop ${i + 1} down`} className="grid size-11 place-items-center rounded-md border border-gray-200 text-gray-700 hover:bg-gray-50 disabled:opacity-40">
                        <ArrowDown aria-hidden="true" className="size-4" />
                      </button>
                      <button type="button" onClick={() => removeStop(i)} aria-label={`Remove stop ${i + 1}`} className="grid size-11 place-items-center rounded-md border border-gray-200 text-error-600 hover:bg-error-50">
                        <Trash2 aria-hidden="true" className="size-4" />
                      </button>
                    </div>
                  </div>
                ))}
                <div>
                  <Button type="button" variant="ghost" size="sm" onClick={addStop} disabled={stops.length >= MAX_STOPS} icon={<CirclePlus aria-hidden="true" className="size-4" />}>
                    {stops.length >= MAX_STOPS ? `Maximum ${MAX_STOPS} stops` : "Add a stop on the way"}
                  </Button>
                </div>
              </div>

              {placeInput(destination, setDestination, "Final destination", "destination", "end")}

              {/* Distances */}
              <div className="rounded-md bg-gray-50 p-4">
                <h3 className="font-sans text-[15px] font-semibold">Distances</h3>
                <p className="mt-0.5 text-[13px] text-gray-500">
                  Filled in from OpenStreetMap road routes when every place has a location (otherwise a rough estimate). Change them if you know better.
                </p>
                <div className="mt-3 grid gap-3">
                  {route.slice(0, -1).map((from, i) => {
                    const to = route[i + 1] ?? "";
                    const key = pairKey(from, to);
                    const suggested = suggestKm(from, to);
                    const field = `km-${i}`;
                    return (
                      <div key={`${key}-${i}`} className="grid grid-cols-[minmax(0,1fr)_120px] items-center gap-3">
                        <label htmlFor={`${id}-${field}`} className="min-w-0 text-sm">
                          <span className="font-medium">{from || "Start"}</span> → <span className="font-medium">{to || "Destination"}</span>
                          {kmTyped[key] === undefined && roadKm[key] ? (
                            <span className="ml-1.5 text-xs text-gray-500">road distance</span>
                          ) : suggested && kmTyped[key] === undefined ? (
                            <span className="ml-1.5 text-xs text-gray-500">estimate</span>
                          ) : null}
                        </label>
                        <div className="relative">
                          <input
                            id={`${id}-${field}`}
                            inputMode="decimal"
                            value={segmentKm[i] ?? ""}
                            onChange={(e) => setKmTyped((m) => ({ ...m, [key]: e.target.value }))}
                            aria-invalid={errors[field] ? true : undefined}
                            aria-describedby={errors[field] ? `${id}-${field}-err` : undefined}
                            className={inputClasses(Boolean(errors[field]), "h-11 pr-10 text-right")}
                          />
                          <span className="pointer-events-none absolute top-3 right-3 text-sm text-gray-500">km</span>
                        </div>
                        <div className="col-span-2 -mt-2 empty:hidden">
                          <FieldError id={`${id}-${field}-err`} message={errors[field]} />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <p className="mt-3 border-t border-gray-200 pt-3 text-sm">
                  Total: <span className="font-semibold tabular-nums">{kmOk ? `${routeKm.toLocaleString("en-IN")} km` : "–"}</span>
                </p>
                <FieldError id={`${id}-route-err`} message={errors.route} />
              </div>

              {routeCoords.some(Boolean) ? (
                <RouteMap
                  points={route
                    .map((name, i) => {
                      const c = routeCoords[i];
                      return name ? (c ? { name, ...c } : null) : undefined;
                    })
                    .filter((p) => p !== undefined)}
                  label="Map preview of your route"
                />
              ) : null}
            </fieldset>
          ) : null}

          {/* STEP 2: DETAILS */}
          {step === 1 ? (
            <fieldset className="grid gap-5">
              <legend className="sr-only">Details</legend>
              <h2 className="font-sans text-lg font-semibold">When are you leaving?</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <label htmlFor={`${id}-date`} className="text-sm font-medium">Departure date</label>
                  <input
                    id={`${id}-date`}
                    type="date"
                    value={date}
                    min={today}
                    max={today ? addDays(today, MAX_DAYS_AHEAD) : undefined}
                    onChange={(e) => setDate(e.target.value)}
                    aria-invalid={errors.date ? true : undefined}
                    aria-describedby={errors.date ? `${id}-date-err` : undefined}
                    className={inputClasses(Boolean(errors.date))}
                  />
                  <FieldError id={`${id}-date-err`} message={errors.date} />
                </div>
                <div className="grid gap-1.5">
                  <label htmlFor={`${id}-time`} className="text-sm font-medium">Departure time</label>
                  <input
                    id={`${id}-time`}
                    type="time"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    aria-invalid={errors.time ? true : undefined}
                    aria-describedby={errors.time ? `${id}-time-err` : undefined}
                    className={inputClasses(Boolean(errors.time))}
                  />
                  <FieldError id={`${id}-time-err`} message={errors.time} />
                </div>
              </div>

              <div className="grid gap-1.5">
                <span id={`${id}-vehicle-label`} className="text-sm font-medium">Vehicle category</span>
                <div role="radiogroup" aria-labelledby={`${id}-vehicle-label`} className="grid grid-cols-2 gap-2 sm:max-w-sm">
                  {(["car", "suv"] as const).map((v) => (
                    <button
                      key={v}
                      type="button"
                      role="radio"
                      aria-checked={vehicle === v}
                      onClick={() => setVehicle(v)}
                      className={cn(
                        "min-h-12 rounded-md border px-4 text-left",
                        vehicle === v ? "border-blue-600 bg-blue-50 font-semibold ring-1 ring-blue-600" : "border-gray-200 bg-white hover:bg-gray-50",
                      )}
                    >
                      {v === "car" ? "Car" : "SUV"}
                      <span className="block text-xs font-normal text-gray-500">{v === "car" ? "Up to 4 passengers" : "Up to 6 passengers"}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-1.5">
                <span id={`${id}-seats-label`} className="text-sm font-medium">Passenger seats you're offering</span>
                <div className="flex items-center gap-3">
                  <div role="group" aria-labelledby={`${id}-seats-label`} className="inline-grid grid-cols-[44px_56px_44px] overflow-hidden rounded-md border border-gray-200 bg-white">
                    <button type="button" aria-label="Fewer seats" onClick={() => setSeats((s) => Math.max(1, s - 1))} disabled={seats <= 1} className="grid place-items-center hover:bg-gray-50 disabled:opacity-40">
                      <Minus aria-hidden="true" className="size-4" />
                    </button>
                    <output aria-live="polite" className="grid place-items-center border-x border-gray-200 text-lg font-semibold">{seats}</output>
                    <button type="button" aria-label="More seats" onClick={() => setSeats((s) => Math.min(MAX_SEATS, s + 1))} disabled={seats >= MAX_SEATS} className="grid place-items-center hover:bg-gray-50 disabled:opacity-40">
                      <Plus aria-hidden="true" className="size-4" />
                    </button>
                  </div>
                  <span className="text-sm text-gray-500">1 to {MAX_SEATS}, not counting you</span>
                </div>
                <FieldError id={`${id}-seats-err`} message={errors.seats} />
              </div>
            </fieldset>
          ) : null}

          {/* STEP 3: COST */}
          {step === 2 ? (
            <fieldset className="grid gap-5">
              <legend className="sr-only">Cost</legend>
              <div>
                <h2 className="font-sans text-lg font-semibold">What will the trip cost?</h2>
                <p className="mt-1 text-sm text-gray-500">
                  Your estimate of fuel and tolls for the whole route. Everyone in the car shares it by distance, you included.
                </p>
              </div>
              <div className="grid gap-1.5 sm:max-w-xs">
                <label htmlFor={`${id}-cost`} className="text-sm font-medium">Estimated total cost</label>
                <div className="flex">
                  <span className="inline-flex items-center rounded-l-md border border-r-0 border-gray-200 bg-gray-50 px-3 text-gray-700">₹</span>
                  <input
                    id={`${id}-cost`}
                    inputMode="decimal"
                    value={costRupees}
                    onChange={(e) => setCostRupees(e.target.value)}
                    onBlur={() => setField("costRupees", validateCost(draft, routeKm).costRupees)}
                    aria-invalid={errors.costRupees ? true : undefined}
                    aria-describedby={`${id}-cost-hint${errors.costRupees ? ` ${id}-cost-err` : ""}`}
                    className={inputClasses(Boolean(errors.costRupees), "rounded-l-none")}
                  />
                </div>
                <p id={`${id}-cost-hint`} className="text-[13px] text-gray-500">
                  Suggested {formatINR(suggestedCost * 100)} (₹{SUGGESTED_RUPEES_PER_KM}/km). Maximum ₹{MAX_RUPEES_PER_KM}/km.
                </p>
                <FieldError id={`${id}-cost-err`} message={errors.costRupees} />
                {suggestedCost && costRupees !== String(suggestedCost) ? (
                  <div>
                    <Button type="button" variant="ghost" size="sm" onClick={() => setCostRupees(String(suggestedCost))}>
                      Use suggested {formatINR(suggestedCost * 100)}
                    </Button>
                  </div>
                ) : null}
              </div>

              <div className="grid gap-1.5">
                <label htmlFor={`${id}-desc`} className="text-sm font-medium">
                  Description <span className="font-normal text-gray-500">(optional)</span>
                </label>
                <textarea
                  id={`${id}-desc`}
                  value={description}
                  maxLength={MAX_DESCRIPTION + 50}
                  rows={4}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Pickup point, luggage space, music, anything passengers should know."
                  aria-invalid={errors.description ? true : undefined}
                  className={inputClasses(Boolean(errors.description), "h-auto py-3")}
                />
                <p className={cn("text-right text-[13px]", description.length > MAX_DESCRIPTION ? "text-error-600" : "text-gray-500")}>
                  {description.length} / {MAX_DESCRIPTION}
                </p>
                <FieldError id={`${id}-desc-err`} message={errors.description} />
              </div>
            </fieldset>
          ) : null}

          {/* STEP 4: REVIEW */}
          {step === 3 ? (
            <div className="grid gap-5">
              <div>
                <h2 className="font-sans text-lg font-semibold">Check and publish</h2>
                <p className="mt-1 text-sm text-gray-500">Once published, members can find your journey and ask to join.</p>
              </div>
              <ReviewBlock title="Route" onEdit={() => goTo(0)}>
                <RouteTimeline points={route.map((name, i) => ({ name, km: cumulative[i] ?? 0 }))} />
                <p className="mt-2 text-sm text-gray-700">Total {routeKm.toLocaleString("en-IN")} km</p>
              </ReviewBlock>
              <ReviewBlock title="Details" onEdit={() => goTo(1)}>
                <p>
                  {date ? formatDay(date) : ""} at {time ? formatClock(time) : ""} · {vehicle === "car" ? "Car" : "SUV"} · {seats}{" "}
                  {seats === 1 ? "passenger seat" : "passenger seats"}
                </p>
              </ReviewBlock>
              <ReviewBlock title="Cost" onEdit={() => goTo(2)}>
                <p className="font-display text-2xl font-bold tabular-nums">{formatINR(Math.round(Number(costRupees) * 100))}</p>
                <p className="text-sm text-gray-700">
                  {kmOk ? `${formatINR(Math.round((Number(costRupees) / routeKm) * 100))} per km` : ""} · shared by distance among everyone in
                  the car. Example: one passenger for the whole route pays{" "}
                  <span className="font-semibold">{formatINR(Math.floor((Math.round(Number(costRupees) * 100)) / 2))}</span>.
                </p>
                {description.trim() ? <p className="mt-3 rounded-md bg-gray-50 p-3 text-sm text-gray-700">{description.trim()}</p> : null}
              </ReviewBlock>
              <p className="text-[13px] text-gray-500">RideH4 is a demonstration. Costs are simulated and no money changes hands.</p>
            </div>
          ) : null}

          {/* Navigation */}
          <div className="sticky bottom-0 -mx-4 mt-6 flex gap-3 border-t border-gray-200 bg-white px-4 py-3 sm:static sm:mx-0 sm:border-0 sm:px-0 sm:py-0">
            {step > 0 ? (
              <Button type="button" variant="secondary" size="lg" onClick={() => goTo(step - 1)} disabled={pending} className="flex-1 sm:flex-none">
                Back
              </Button>
            ) : null}
            {step < 3 ? (
              // Separate keys: React must not reuse this button as the submit button, or the click
              // on "Next: Review" would also submit the form and publish without the review step.
              <Button key="next" type="button" size="lg" onClick={next} className="flex-1 sm:flex-none">
                Next: {STEPS[step + 1]}
              </Button>
            ) : (
              <Button key="publish" type="submit" size="lg" loading={pending} className="flex-1 sm:flex-none">
                {pending ? "Publishing…" : "Publish journey"}
              </Button>
            )}
          </div>
        </div>

        {/* Live summary (desktop) */}
        <aside className="hidden rounded-lg bg-navy-900 p-6 text-white lg:sticky lg:top-24 lg:block" aria-label="Summary">
          <p className="text-sm font-semibold text-blue-200">Your journey</p>
          <p className="mt-2 font-display text-xl font-bold break-words">
            {route[0] || "Start"} → {route[route.length - 1] || "Destination"}
          </p>
          {stops.length ? <p className="mt-1 text-sm text-gray-300">via {stops.map((s) => s.name || "…").join(", ")}</p> : null}
          <dl className="mt-5 grid grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-gray-300">Distance</dt>
              <dd className="font-semibold">{kmOk ? `${routeKm.toLocaleString("en-IN")} km` : "–"}</dd>
            </div>
            <div>
              <dt className="text-gray-300">Seats</dt>
              <dd className="font-semibold">{seats}</dd>
            </div>
            <div>
              <dt className="text-gray-300">When</dt>
              <dd className="font-semibold">{date ? `${formatDay(date)}${time ? `, ${formatClock(time)}` : ""}` : "–"}</dd>
            </div>
            <div>
              <dt className="text-gray-300">Trip cost</dt>
              <dd className="font-semibold">{costRupees && !Number.isNaN(Number(costRupees)) ? formatINR(Math.round(Number(costRupees) * 100)) : "–"}</dd>
            </div>
          </dl>
        </aside>
      </div>
      {picking ? (
        <PlacePicker
          title={`Choose ${picking.label.toLowerCase()} on the map`}
          initial={coordsOf(picking.current, picked)}
          onClose={() => setPicking(null)}
          onChoose={(name, at) => {
            setPicked((m) => ({ ...m, [nameKey(name)]: at }));
            picking.set(name);
            setField(picking.field, undefined);
          }}
        />
      ) : null}
    </form>
  );
}

function ReviewBlock({ title, onEdit, children }: { title: string; onEdit: () => void; children: ReactNode }) {
  return (
    <section className="rounded-md border border-gray-200 p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="font-sans text-[15px] font-semibold">{title}</h3>
        <button type="button" onClick={onEdit} className="inline-flex min-h-11 items-center gap-1.5 px-2 text-sm font-semibold text-blue-600 hover:text-blue-700">
          <Pencil aria-hidden="true" className="size-4" /> Edit
        </button>
      </div>
      {children}
    </section>
  );
}
