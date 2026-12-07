"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useRef, useState } from "react";
import { roadRoute } from "@/lib/geo/osrm";
import type { LatLng, NamedPoint } from "@/lib/geo/types";
import { cn } from "@/utils/cn";
import { loadLeaflet } from "./leaflet";

export type LivePoint = LatLng & { label: string };

type Props = {
  /** Route places in order; places without coordinates are left out of the map. */
  points: (NamedPoint | null)[];
  /** Indexes [from, to] of the viewer's part of the route, drawn stronger. */
  highlight?: [number, number];
  /** Current shared position of the vehicle (live tracking). */
  live?: LivePoint | null;
  /** When set, clicking the map picks a point. */
  onPick?: (p: LatLng) => void;
  /** A point being picked, shown as a marker. */
  picked?: LatLng | null;
  className?: string;
  label?: string;
};

const BLUE = "#2563eb";
const NAVY = "#0f2a4a";

export function RouteMap({ points, highlight, live, onPick, picked, className, label = "Route map" }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<any>(null);
  const layer = useRef<any>(null);
  const liveLayer = useRef<any>(null);
  const pickLayer = useRef<any>(null);
  const pickRef = useRef(onPick);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [roadNote, setRoadNote] = useState<"road" | "straight" | null>(null);
  pickRef.current = onPick;

  const known = points.filter((p): p is NamedPoint => Boolean(p));
  const key = JSON.stringify(points) + JSON.stringify(highlight ?? null);

  // Create the map once
  useEffect(() => {
    let cancelled = false;
    loadLeaflet()
      .then((L) => {
        if (cancelled || !box.current || map.current) return;
        const m = L.map(box.current, { scrollWheelZoom: false, attributionControl: true }).setView([18.5, 74], 7);
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 18,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        }).addTo(m);
        m.on("click", (e: any) => pickRef.current?.({ lat: e.latlng.lat, lng: e.latlng.lng }));
        map.current = m;
        layer.current = L.layerGroup().addTo(m);
        liveLayer.current = L.layerGroup().addTo(m);
        pickLayer.current = L.layerGroup().addTo(m);
        setState("ready");
      })
      .catch(() => !cancelled && setState("failed"));
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
  }, []);

  // Draw the route
  useEffect(() => {
    if (state !== "ready") return;
    const L = (window as any).L;
    const m = map.current;
    const g = layer.current;
    g.clearLayers();
    if (!known.length) return;
    let stale = false;

    const draw = (line: [number, number][], road: boolean) => {
      if (stale) return;
      g.clearLayers();
      L.polyline(line, { color: NAVY, weight: 4, opacity: 0.55, dashArray: road ? undefined : "6 8" }).addTo(g);
      if (highlight && road && known.length === points.length) {
        // Strong line over the viewer's part: from point `from` to point `to`
        const a = points[highlight[0]]!;
        const b = points[highlight[1]]!;
        const near = (p: LatLng) => line.reduce((best, q, i) => {
          const d = (q[0] - p.lat) ** 2 + (q[1] - p.lng) ** 2;
          return d < best.d ? { d, i } : best;
        }, { d: Infinity, i: 0 }).i;
        const i1 = near(a);
        const i2 = near(b);
        if (i2 > i1) L.polyline(line.slice(i1, i2 + 1), { color: BLUE, weight: 6, opacity: 0.9 }).addTo(g);
      } else if (highlight && !road) {
        const part = points.slice(highlight[0], highlight[1] + 1).filter(Boolean) as NamedPoint[];
        if (part.length > 1) L.polyline(part.map((p) => [p.lat, p.lng]), { color: BLUE, weight: 6, opacity: 0.9 }).addTo(g);
      }
      known.forEach((p, i) => {
        const end = i === 0 || i === known.length - 1;
        L.circleMarker([p.lat, p.lng], {
          radius: end ? 8 : 6,
          color: "#fff",
          weight: 2,
          fillColor: end ? NAVY : BLUE,
          fillOpacity: 1,
        })
          .bindTooltip(p.name, { direction: "top", offset: [0, -6] })
          .addTo(g);
      });
      if (known.length === 1) m.setView([known[0].lat, known[0].lng], 11);
      else m.fitBounds(L.latLngBounds(line), { padding: [24, 24] });
      setRoadNote(road ? "road" : "straight");
    };

    draw(known.map((p) => [p.lat, p.lng]), false);
    if (known.length > 1) {
      roadRoute(known).then((r) => r && draw(r.line, true));
    }
    return () => {
      stale = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, key]);

  // Live position
  useEffect(() => {
    if (state !== "ready") return;
    const L = (window as any).L;
    liveLayer.current.clearLayers();
    if (!live) return;
    L.circleMarker([live.lat, live.lng], { radius: 16, stroke: false, fillColor: "#16a34a", fillOpacity: 0.2 }).addTo(liveLayer.current);
    L.circleMarker([live.lat, live.lng], { radius: 8, color: "#fff", weight: 3, fillColor: "#16a34a", fillOpacity: 1 })
      .bindTooltip(live.label, { direction: "top", offset: [0, -8], permanent: true })
      .addTo(liveLayer.current);
  }, [state, live]);

  // Picked point
  useEffect(() => {
    if (state !== "ready") return;
    const L = (window as any).L;
    pickLayer.current.clearLayers();
    if (!picked) return;
    L.circleMarker([picked.lat, picked.lng], { radius: 9, color: "#fff", weight: 3, fillColor: "#dc2626", fillOpacity: 1 }).addTo(pickLayer.current);
    map.current.setView([picked.lat, picked.lng], Math.max(map.current.getZoom(), 10));
  }, [state, picked]);

  const missing = points.length - known.length;

  return (
    <div className={cn("grid gap-2", className)}>
      <div className="relative isolate overflow-hidden rounded-md border border-gray-200 bg-gray-100">
        <div ref={box} role="region" aria-label={label} className="h-64 w-full sm:h-80" />
        {state !== "ready" ? (
          <p className="absolute inset-0 grid place-items-center px-4 text-center text-sm text-gray-500">
            {state === "loading" ? "Loading map…" : "The map couldn't load. Check your internet connection."}
          </p>
        ) : null}
      </div>
      {state === "ready" ? (
        <p className="text-xs text-gray-500">
          {roadNote === "road" ? "Road route from OpenStreetMap." : roadNote === "straight" ? "Straight lines between places (road route unavailable)." : null}
          {missing > 0 ? ` ${missing} ${missing === 1 ? "place isn't" : "places aren't"} on the map because ${missing === 1 ? "it has" : "they have"} no saved location.` : null}
        </p>
      ) : null}
    </div>
  );
}
