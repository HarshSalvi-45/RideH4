/**
 * Shared domain types for RideH4.
 * States follow documentation/01-project-requirements.md, section 10.
 */

export type JourneyStatus =
  | "draft"
  | "open"
  | "full"
  | "confirmed"
  | "started"
  | "completed"
  | "cancelled"
  | "expired";

export type RequestStatus =
  | "pending"
  | "accepted"
  | "rejected"
  | "withdrawn"
  | "expired"
  | "cancelled";

export type ContributionStatus = "estimated" | "final" | "marked_paid";

/**
 * Account role stored in the database.
 * "member" can both publish and find rides (publisher or passenger by action).
 * "admin" is the administrator. Set only from the Supabase dashboard or seed script.
 */
export type AccountRole = "member" | "admin";

export type AccountStatus = "active" | "suspended";

/** Row of public.profiles */
export type Profile = {
  id: string;
  full_name: string;
  email: string;
  mobile: string | null;
  role: AccountRole;
  status: AccountStatus;
  created_at: string;
};

export type VehicleType = "car" | "suv";

/** All statuses that can appear in a status chip. */
export type ChipStatus = JourneyStatus | RequestStatus | AccountStatus | "simulated";

/** Amount in integer paise (₹1 = 100 paise). */
export type Paise = number;

/** Standard result shape for server actions. */
export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

/** State returned by form server actions (used with useActionState). */
export type FormState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Record<string, string>;
};

export const IDLE: FormState = { status: "idle" };
