/**
 * Fictional sample member accounts, created by `npm run seed:users`.
 * Shown on the login page to make the demo quick to try.
 * The administrator account is created by the same script but is NOT listed here:
 * its password is printed once in the terminal and never shown in the app.
 */
export const SAMPLE_PASSWORD = "RideH4-demo-2026";

export const SAMPLE_ACCOUNTS = [
  { label: "Aditi Sharma", hint: "Sample member · try finding a ride", email: "aditi@rideh4.example" },
  { label: "Kunal Mehta", hint: "Sample member · try publishing a ride", email: "kunal@rideh4.example" },
] as const;
