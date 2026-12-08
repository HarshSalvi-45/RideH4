"use client";

import { useState } from "react";
import { PhoneCall, Share2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardTitle } from "@/components/ui/Card";

/** During a journey: emergency number and a "share my trip" message for family or friends. */
export function SafetyCard({ summary, rideUrl }: { summary: string; rideUrl: string }) {
  const [note, setNote] = useState("");

  async function share() {
    setNote("");
    let where = "";
    try {
      const pos = await new Promise<GeolocationPosition>((ok, fail) =>
        navigator.geolocation.getCurrentPosition(ok, fail, { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }),
      );
      where = `\nMy location now: https://maps.google.com/?q=${pos.coords.latitude.toFixed(5)},${pos.coords.longitude.toFixed(5)}`;
    } catch {
      /* share without a location */
    }
    const text = `I'm travelling with RideH4: ${summary}.\nJourney: ${rideUrl}${where}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "My RideH4 trip", text });
        return;
      }
    } catch {
      return; // the person closed the share sheet
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
    setNote("Opened WhatsApp with your trip details.");
  }

  return (
    <Card className="grid gap-3">
      <CardTitle>Safety</CardTitle>
      <p className="text-sm text-gray-600">In an emergency, call 112 (India's emergency number). You can also send your trip details to someone you trust.</p>
      <div className="flex flex-wrap gap-2">
        <a
          href="tel:112"
          className="inline-flex h-11 items-center gap-2 rounded-md bg-error-600 px-4 text-sm font-semibold text-white hover:opacity-90"
        >
          <PhoneCall aria-hidden="true" className="size-4" /> Call 112
        </a>
        <Button variant="secondary" onClick={share} icon={<Share2 aria-hidden="true" className="size-4" />}>
          Share my trip
        </Button>
      </div>
      {note ? <p className="text-sm text-gray-500">{note}</p> : null}
    </Card>
  );
}
