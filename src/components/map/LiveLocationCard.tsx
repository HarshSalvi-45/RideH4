"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LocateFixed, Radio, Square } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardTitle } from "@/components/ui/Card";
import type { NamedPoint } from "@/lib/geo/types";
import { shareLocationAction, stopLocationAction } from "@/lib/rides/location-actions";
import { RouteMap, type LivePoint } from "./RouteMap";

type Loc = { lat: number; lng: number; accuracy_m: number | null; updated_at: string };

type Props = {
  rideId: string;
  role: "driver" | "passenger";
  driverName: string;
  points: (NamedPoint | null)[];
  initial: Loc | null;
};

const SEND_EVERY_MS = 10_000;
const POLL_EVERY_MS = 10_000;

function ago(iso: string, now: number): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 10) return "just now";
  if (s < 60) return `${s} seconds ago`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} ${m === 1 ? "minute" : "minutes"} ago` : `${Math.round(m / 60)} h ago`;
}

/** Live position of the vehicle: the driver shares it, confirmed passengers watch it. */
export function LiveLocationCard({ rideId, role, driverName, points, initial }: Props) {
  const [loc, setLoc] = useState<Loc | null>(initial);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const watchId = useRef<number | null>(null);
  const lastSent = useRef(0);

  // Clock for "updated x ago"
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(t);
  }, []);

  // Passengers (and the driver's other devices) poll for the latest position
  useEffect(() => {
    if (role === "driver" && sharing) return;
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(`/api/rides/${rideId}/location`, { cache: "no-store" });
        if (!res.ok) return;
        const j = await res.json();
        if (alive) setLoc(j.location ?? null);
      } catch {
        /* offline: keep the last known position */
      }
    };
    const t = setInterval(load, POLL_EVERY_MS);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [rideId, role, sharing]);

  const stopWatching = useCallback(() => {
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null;
  }, []);

  useEffect(() => stopWatching, [stopWatching]);

  function start() {
    setError("");
    if (!("geolocation" in navigator)) {
      setError("This browser can't share location.");
      return;
    }
    setSharing(true);
    lastSent.current = 0;
    watchId.current = navigator.geolocation.watchPosition(
      async (pos) => {
        setError("");
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy_m: Math.round(pos.coords.accuracy), updated_at: new Date().toISOString() };
        setLoc(p);
        if (Date.now() - lastSent.current < SEND_EVERY_MS) return;
        lastSent.current = Date.now();
        const r = await shareLocationAction(rideId, p.lat, p.lng, p.accuracy_m);
        if (!r.ok) {
          setError(r.error);
          stopWatching();
          setSharing(false);
        }
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setError("Location permission was refused. Allow location for this site in your browser settings, then try again.");
          stopWatching();
          setSharing(false);
          return;
        }
        // Slow or no GPS fix yet: keep trying, just tell the driver
        setError("Still waiting for your location. Check that location (GPS) is turned on.");
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 60000 },
    );
  }

  async function stop() {
    stopWatching();
    setSharing(false);
    const r = await stopLocationAction(rideId);
    if (!r.ok) setError(r.error);
    else setLoc(null);
  }

  const stale = loc ? now - new Date(loc.updated_at).getTime() > 5 * 60_000 : false;
  const live: LivePoint | null = loc ? { lat: loc.lat, lng: loc.lng, label: role === "driver" ? "You" : driverName } : null;

  return (
    <Card className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle>Live location</CardTitle>
          <p className="mt-1 text-sm text-gray-500">
            {role === "driver"
              ? "Share where you are so your passengers can see you coming. Only confirmed passengers can see it. This is your device's real location."
              : `Where ${driverName} is right now, when they choose to share it.`}
          </p>
        </div>
        {role === "driver" ? (
          sharing || loc ? (
            <Button variant="secondary" onClick={stop} icon={<Square aria-hidden="true" className="size-4" />}>
              Stop sharing
            </Button>
          ) : (
            <Button onClick={start} icon={<LocateFixed aria-hidden="true" className="size-4" />}>
              Share my live location
            </Button>
          )
        ) : null}
      </div>

      {error ? <Alert tone="error" title={error} /> : null}

      {loc ? (
        <p className="flex items-center gap-2 text-sm" aria-live="polite">
          <Radio aria-hidden="true" className={stale ? "size-4 text-gray-400" : "size-4 text-success-600"} />
          {role === "driver" && sharing ? "Sharing now" : stale ? "Last seen" : "Live"} · updated {ago(loc.updated_at, now)}
          {loc.accuracy_m ? <span className="text-gray-500">· within about {loc.accuracy_m.toLocaleString("en-IN")} m</span> : null}
        </p>
      ) : (
        <p className="text-sm text-gray-600">
          {role === "driver" ? "You're not sharing your location." : `${driverName} isn't sharing their location yet. This updates by itself.`}
        </p>
      )}

      <RouteMap points={points} live={live} label="Map with the vehicle's live position" />

      {role === "driver" && sharing ? (
        <p className="text-xs text-gray-500">Keep this page open while you drive. If you close it, passengers see your last position until you stop sharing or mark the journey completed.</p>
      ) : null}
    </Card>
  );
}
