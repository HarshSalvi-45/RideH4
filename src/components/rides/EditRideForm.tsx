"use client";

import { useActionState, useEffect, useId, useState, type FormEvent } from "react";
import { Minus, Plus } from "lucide-react";
import { useFieldErrors } from "@/components/auth/useFieldErrors";
import { Alert } from "@/components/ui/Alert";
import { Button, ButtonLink } from "@/components/ui/Button";
import { FieldError, inputClasses } from "@/components/ui/TextField";
import { updateRideAction } from "@/lib/rides/actions";
import {
  MAX_DAYS_AHEAD,
  MAX_DESCRIPTION,
  MAX_RUPEES_PER_KM,
  MAX_SEATS,
  addDays,
  nowInIndia,
  validateCost,
  validateSchedule,
} from "@/lib/rides/validation";
import { IDLE } from "@/types";
import type { VehicleCategory } from "@/types/db";
import { cn } from "@/utils/cn";

type Props = {
  rideId: string;
  routeKm: number;
  minSeats: number;
  hasPassengers: boolean;
  initial: { date: string; time: string; vehicle: VehicleCategory; seats: number; costRupees: string; description: string };
};

export function EditRideForm({ rideId, routeKm, minSeats, hasPassengers, initial }: Props) {
  const id = useId();
  const [state, action, pending] = useActionState(updateRideAction, IDLE);
  const { errors, setErrors, setField } = useFieldErrors(state);
  const [v, setV] = useState(initial);
  const [today, setToday] = useState<string | undefined>(undefined);
  useEffect(() => setToday(nowInIndia().date), []);

  const set = <K extends keyof typeof v>(k: K, value: (typeof v)[K]) => setV((p) => ({ ...p, [k]: value }));
  const maxCost = hasPassengers ? Number(initial.costRupees) : Math.floor(routeKm * MAX_RUPEES_PER_KM);

  function check() {
    const found = { ...validateSchedule(v, nowInIndia(), minSeats), ...validateCost(v, routeKm) };
    if (!found.costRupees && hasPassengers && Number(v.costRupees) > Number(initial.costRupees)) {
      found.costRupees = "The trip cost can't go up once passengers have been accepted.";
    }
    return found;
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    const found = check();
    if (Object.keys(found).length) {
      e.preventDefault();
      setErrors(found);
    }
  }

  return (
    <form action={action} onSubmit={onSubmit} noValidate className="grid gap-5">
      <input type="hidden" name="rideId" value={rideId} />
      <input type="hidden" name="routeKm" value={routeKm} />
      <input type="hidden" name="minSeats" value={minSeats} />
      <input type="hidden" name="seats" value={v.seats} />
      <input type="hidden" name="vehicle" value={v.vehicle} />
      {state.status === "error" && state.message ? <Alert tone="error" title={state.message} /> : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <label htmlFor={`${id}-date`} className="text-sm font-medium">Departure date</label>
          <input id={`${id}-date`} name="date" type="date" value={v.date} min={today} max={today ? addDays(today, MAX_DAYS_AHEAD) : undefined}
            onChange={(e) => set("date", e.target.value)} aria-invalid={errors.date ? true : undefined}
            aria-describedby={errors.date ? `${id}-date-err` : undefined} className={inputClasses(Boolean(errors.date))} />
          <FieldError id={`${id}-date-err`} message={errors.date} />
        </div>
        <div className="grid gap-1.5">
          <label htmlFor={`${id}-time`} className="text-sm font-medium">Departure time</label>
          <input id={`${id}-time`} name="time" type="time" value={v.time} onChange={(e) => set("time", e.target.value)}
            aria-invalid={errors.time ? true : undefined} aria-describedby={errors.time ? `${id}-time-err` : undefined}
            className={inputClasses(Boolean(errors.time))} />
          <FieldError id={`${id}-time-err`} message={errors.time} />
        </div>
      </div>

      <div className="grid gap-1.5">
        <span id={`${id}-vehicle-label`} className="text-sm font-medium">Vehicle category</span>
        <div role="radiogroup" aria-labelledby={`${id}-vehicle-label`} className="grid grid-cols-2 gap-2 sm:max-w-sm">
          {(["car", "suv"] as const).map((x) => (
            <button key={x} type="button" role="radio" aria-checked={v.vehicle === x} onClick={() => set("vehicle", x)}
              className={cn("min-h-12 rounded-md border px-4 text-left", v.vehicle === x ? "border-blue-600 bg-blue-50 font-semibold ring-1 ring-blue-600" : "border-gray-200 bg-white hover:bg-gray-50")}>
              {x === "car" ? "Car" : "SUV"}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-1.5">
        <span id={`${id}-seats-label`} className="text-sm font-medium">Passenger seats</span>
        <div className="flex flex-wrap items-center gap-3">
          <div role="group" aria-labelledby={`${id}-seats-label`} className="inline-grid grid-cols-[44px_56px_44px] overflow-hidden rounded-md border border-gray-200 bg-white">
            <button type="button" aria-label="Fewer seats" onClick={() => set("seats", Math.max(Math.max(1, minSeats), v.seats - 1))} disabled={v.seats <= Math.max(1, minSeats)} className="grid place-items-center hover:bg-gray-50 disabled:opacity-40">
              <Minus aria-hidden="true" className="size-4" />
            </button>
            <output aria-live="polite" className="grid place-items-center border-x border-gray-200 text-lg font-semibold">{v.seats}</output>
            <button type="button" aria-label="More seats" onClick={() => set("seats", Math.min(MAX_SEATS, v.seats + 1))} disabled={v.seats >= MAX_SEATS} className="grid place-items-center hover:bg-gray-50 disabled:opacity-40">
              <Plus aria-hidden="true" className="size-4" />
            </button>
          </div>
          {minSeats > 0 ? <span className="text-sm text-gray-500">{minSeats} already booked on part of the route</span> : null}
        </div>
        <FieldError id={`${id}-seats-err`} message={errors.seats} />
      </div>

      <div className="grid gap-1.5 sm:max-w-xs">
        <label htmlFor={`${id}-cost`} className="text-sm font-medium">Estimated total cost</label>
        <div className="flex">
          <span className="inline-flex items-center rounded-l-md border border-r-0 border-gray-200 bg-gray-50 px-3 text-gray-700">₹</span>
          <input id={`${id}-cost`} name="costRupees" inputMode="decimal" value={v.costRupees} onChange={(e) => set("costRupees", e.target.value)}
            onBlur={() => setField("costRupees", check().costRupees)} aria-invalid={errors.costRupees ? true : undefined}
            aria-describedby={`${id}-cost-hint${errors.costRupees ? ` ${id}-cost-err` : ""}`}
            className={inputClasses(Boolean(errors.costRupees), "rounded-l-none")} />
        </div>
        <p id={`${id}-cost-hint`} className="text-[13px] text-gray-500">
          {hasPassengers ? `Passengers are accepted, so the cost can only go down (at most ₹${maxCost.toLocaleString("en-IN")}).` : `At most ₹${maxCost.toLocaleString("en-IN")} for ${routeKm} km.`}
        </p>
        <FieldError id={`${id}-cost-err`} message={errors.costRupees} />
      </div>

      <div className="grid gap-1.5">
        <label htmlFor={`${id}-desc`} className="text-sm font-medium">Description <span className="font-normal text-gray-500">(optional)</span></label>
        <textarea id={`${id}-desc`} name="description" rows={4} value={v.description} maxLength={MAX_DESCRIPTION + 50}
          onChange={(e) => set("description", e.target.value)} className={inputClasses(Boolean(errors.description), "h-auto py-3")} />
        <p className={cn("text-right text-[13px]", v.description.length > MAX_DESCRIPTION ? "text-error-600" : "text-gray-500")}>
          {v.description.length} / {MAX_DESCRIPTION}
        </p>
        <FieldError id={`${id}-desc-err`} message={errors.description} />
      </div>

      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="lg" loading={pending}>{pending ? "Saving…" : "Save changes"}</Button>
        <ButtonLink href={`/rides/${rideId}`} variant="secondary" size="lg">Cancel</ButtonLink>
      </div>
    </form>
  );
}
