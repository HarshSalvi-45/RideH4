export const APP_NAME = "RideH4";
export const APP_FULL_NAME = "RideH4 – A Route-Based Ride-Sharing and Cost-Splitting Platform";
export const TAGLINE = "Share the route. Split the cost.";
export const TIMEZONE = "Asia/Kolkata";
export const LOCALE = "en-IN";

export const DEMO_NOTICE =
  "RideH4 is a college demonstration prototype. All users and journeys are fictional.";

/** Main navigation for visitors. */
export const PUBLIC_NAV = [
  { href: "/find", label: "Find a ride" },
  { href: "/publish", label: "Publish a ride" },
  { href: "/#how-it-works", label: "How it works" },
] as const;

/** Main navigation for logged-in members. */
export const MEMBER_NAV = [
  { href: "/find", label: "Find a ride" },
  { href: "/publish", label: "Publish a ride" },
  { href: "/requests", label: "Requests" },
  { href: "/history", label: "History" },
  { href: "/dashboard", label: "Dashboard" },
] as const;

export const FOOTER_LINKS = [
  { href: "/find", label: "Find a ride" },
  { href: "/publish", label: "Publish a ride" },
  { href: "/#how-it-works", label: "How it works" },
  { href: "/safety", label: "Safety" },
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
  { href: "/contact", label: "Contact" },
] as const;
