"use client";

import { useActionState, useState } from "react";
import { Star } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { inputClasses } from "@/components/ui/TextField";
import { rateMemberAction } from "@/lib/rides/trust-actions";
import { IDLE } from "@/types";
import { cn } from "@/utils/cn";

/** Star rating with an optional short review for one person on a completed journey. */
export function RateMember({ rideId, rateeId, name, role, initialStars, initialComment }: {
  rideId: string;
  rateeId: string;
  name: string;
  role: string;
  initialStars?: number;
  initialComment?: string | null;
}) {
  const [state, action, pending] = useActionState(rateMemberAction, IDLE);
  const [stars, setStars] = useState(initialStars ?? 0);
  const [hover, setHover] = useState(0);
  const shown = hover || stars;
  return (
    <li className="grid gap-2 border-t border-gray-200 pt-3 first:border-0 first:pt-0">
      <p>
        <span className="font-medium">{name}</span> <span className="text-[13px] text-gray-500">· {role}</span>
      </p>
      <form action={action} className="grid gap-2">
        <input type="hidden" name="rideId" value={rideId} />
        <input type="hidden" name="rateeId" value={rateeId} />
        <input type="hidden" name="stars" value={stars} />
        <div role="radiogroup" aria-label={`Rating for ${name}`} className="flex gap-1" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={stars === n}
              aria-label={`${n} ${n === 1 ? "star" : "stars"}`}
              onClick={() => setStars(n)}
              onMouseEnter={() => setHover(n)}
              className="grid size-10 place-items-center rounded-md hover:bg-star-50"
            >
              <Star aria-hidden="true" className={cn("size-6", n <= shown ? "fill-star-400 text-star-400" : "text-gray-300")} />
            </button>
          ))}
        </div>
        <label className="sr-only" htmlFor={`review-${rateeId}`}>
          Review for {name} (optional)
        </label>
        <textarea
          id={`review-${rateeId}`}
          name="comment"
          maxLength={300}
          rows={2}
          defaultValue={initialComment ?? ""}
          placeholder="A short review (optional)"
          className={inputClasses(false, "min-h-16 py-2")}
        />
        <div className="flex items-center gap-3">
          <Button type="submit" variant="secondary" loading={pending} disabled={stars === 0}>
            {initialStars ? "Update rating" : "Submit rating"}
          </Button>
          {state.status === "success" ? <p className="text-sm text-success-600">{state.message}</p> : null}
          {state.status === "error" ? <p className="text-sm text-error-600">{state.message}</p> : null}
        </div>
      </form>
    </li>
  );
}
