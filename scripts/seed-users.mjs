// Creates the fictional RideH4 sample accounts in your Supabase project.
// Run from the project folder:  npm run seed:users
//
// Needs in .env.local: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
// The service role key is used only here, on your own computer. Never put it in browser code.
// Safe to run more than once: existing accounts are left as they are.

import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const SAMPLE_PASSWORD = "RideH4-demo-2026"; // same as src/lib/auth/sample-accounts.ts

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey || url.includes("your-project") || serviceKey.startsWith("your-")) {
  console.error("\n✖ Add NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to .env.local first.\n");
  process.exit(1);
}

const supabase = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

// Admin password: from SEED_ADMIN_PASSWORD if set, otherwise a random one shown once below.
const adminPassword = process.env.SEED_ADMIN_PASSWORD || `Admin-${randomBytes(6).toString("base64url")}-9`;

const accounts = [
  { email: "aditi@rideh4.example", password: SAMPLE_PASSWORD, full_name: "Aditi Sharma", mobile: "9876500001", admin: false },
  { email: "kunal@rideh4.example", password: SAMPLE_PASSWORD, full_name: "Kunal Mehta", mobile: "9876500002", admin: false },
  { email: "neha@rideh4.example", password: SAMPLE_PASSWORD, full_name: "Neha Patil", mobile: null, admin: false },
  { email: "admin@rideh4.example", password: adminPassword, full_name: "RideH4 Admin", mobile: null, admin: true },
];

async function findUserByEmail(email) {
  for (let page = 1; page < 50; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const hit = data.users.find((u) => u.email?.toLowerCase() === email);
    if (hit) return hit;
    if (data.users.length < 200) return null;
  }
  return null;
}

let createdAdmin = false;

for (const a of accounts) {
  let user = await findUserByEmail(a.email);
  if (user) {
    console.log(`• ${a.email} already exists, left unchanged`);
  } else {
    const { data, error } = await supabase.auth.admin.createUser({
      email: a.email,
      password: a.password,
      email_confirm: true,
      user_metadata: { full_name: a.full_name, mobile: a.mobile },
    });
    if (error) {
      console.error(`✖ ${a.email}: ${error.message}`);
      continue;
    }
    user = data.user;
    if (a.admin) createdAdmin = true;
    console.log(`✓ Created ${a.email}`);
  }

  if (a.admin) {
    // Only the service role can set the admin role; the app itself never can
    const { error } = await supabase.from("profiles").update({ role: "admin" }).eq("id", user.id);
    if (error) console.error(`✖ Could not make ${a.email} an administrator: ${error.message}`);
  }
}

console.log(`\nSample member accounts (shown on the login page):`);
console.log(`  aditi@rideh4.example · kunal@rideh4.example · neha@rideh4.example`);
console.log(`  Password: ${SAMPLE_PASSWORD}`);
if (createdAdmin) {
  console.log(`\nAdministrator account (NOT shown in the app, keep it private):`);
  console.log(`  Email:    admin@rideh4.example`);
  console.log(`  Password: ${adminPassword}`);
  console.log(`  Save this password now. It is not stored anywhere else.`);
} else {
  console.log(`\nAdministrator account admin@rideh4.example already existed; its password was not changed.`);
}
console.log("");
