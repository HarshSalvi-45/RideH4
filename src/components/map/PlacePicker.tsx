"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { inputClasses } from "@/components/ui/TextField";
import { inIndia } from "@/lib/geo/coords";
import { placeNameAt, searchPlaces } from "@/lib/geo/osrm";
import type { LatLng } from "@/lib/geo/types";
import { RouteMap } from "./RouteMap";

type Props = {
  title: string;
  initial?: LatLng | null;
  onClose: () => void;
  onChoose: (name: string, at: LatLng) => void;
};

/** Dialog: search for a place or tap the map, then confirm its name. */
export function PlacePicker({ title, initial, onClose, onChoose }: Props) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<{ name: string; label: string; lat: number; lng: number }[]>([]);
  const [searching, setSearching] = useState(false);
  const [at, setAt] = useState<LatLng | null>(initial ?? null);
  const [name, setName] = useState("");
  const [looking, setLooking] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  async function pick(p: LatLng) {
    setError("");
    if (!inIndia(p)) {
      setError("Choose a place in India.");
      return;
    }
    setAt(p);
    setLooking(true);
    const n = await placeNameAt(p);
    setLooking(false);
    if (n) setName(n);
    else if (!name) setError("Couldn't find a name for this point. Type one below.");
  }

  async function search(e?: { preventDefault(): void }) {
    e?.preventDefault();
    setSearching(true);
    setResults(await searchPlaces(q));
    setSearching(false);
  }

  const ready = at && name.trim().length > 0 && name.trim().length <= 80;

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby={`${id}-t`}
      className="m-auto w-[min(640px,calc(100vw-1.5rem))] rounded-lg border border-gray-200 bg-white p-0 shadow-xl backdrop:bg-navy-900/40"
    >
      <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
        <h2 id={`${id}-t`} className="font-sans text-base font-semibold">
          {title}
        </h2>
        <button type="button" onClick={() => dialog.current?.close()} aria-label="Close" className="grid size-11 place-items-center rounded-md text-gray-600 hover:bg-gray-50">
          <X aria-hidden="true" className="size-5" />
        </button>
      </div>
      <div className="grid gap-3 p-4">
        {/* Separate small form so Enter searches instead of submitting the publish form */}
        <div role="search" className="flex gap-2">
          <label htmlFor={`${id}-q`} className="sr-only">
            Search for a place
          </label>
          <input
            id={`${id}-q`}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") search(e);
            }}
            placeholder="Search a town, village or landmark"
            className={inputClasses(false, "h-11")}
          />
          <Button type="button" variant="secondary" onClick={(e) => search(e)} loading={searching} icon={<Search aria-hidden="true" className="size-4" />}>
            Search
          </Button>
        </div>
        {results.length ? (
          <ul className="grid max-h-40 gap-1 overflow-y-auto">
            {results.map((r) => (
              <li key={`${r.lat},${r.lng}`}>
                <button
                  type="button"
                  onClick={() => {
                    setResults([]);
                    setAt({ lat: r.lat, lng: r.lng });
                    setName(r.name);
                    setError(inIndia(r) ? "" : "Choose a place in India.");
                  }}
                  className="w-full rounded-md px-3 py-2 text-left text-sm hover:bg-blue-50"
                >
                  <span className="font-medium">{r.name}</span>
                  <span className="block truncate text-xs text-gray-500">{r.label}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <p className="text-sm text-gray-600">Or tap the map to drop a pin.</p>
        <RouteMap points={[]} onPick={pick} picked={at} label="Map for choosing a place" />
        <div className="grid gap-1.5">
          <label htmlFor={`${id}-n`} className="text-sm font-medium">
            Place name {looking ? <span className="font-normal text-gray-500">(looking up…)</span> : null}
          </label>
          <input id={`${id}-n`} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} className={inputClasses(false, "h-11")} placeholder="Name shown to passengers" />
          {error ? <p className="text-sm text-error-600">{error}</p> : null}
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={() => dialog.current?.close()}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!ready || Boolean(error)}
            onClick={() => {
              if (!at) return;
              onChoose(name.trim().replace(/\s+/g, " "), at);
              dialog.current?.close();
            }}
          >
            Use this place
          </Button>
        </div>
      </div>
    </dialog>
  );
}
