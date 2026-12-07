# Supabase (database)

Everything the RideH4 database needs is in this folder. The full setup steps are in the main `README.md`, section 4.

| Folder / file | What it is |
|---|---|
| `migrations/` | 12 SQL files that build the whole database. Run them **in name order** in the Supabase SQL Editor. See `migrations/README.md`. |
| `seed/sample_rides.sql` | Fictional upcoming journeys for the demo (needs the sample accounts from `npm run seed:users`). |
| `seed/sample_history.sql` | Fictional past journeys so ride history is not empty. |
| `tests/database_tests.sql` | 133 tests. Paste into the SQL Editor and run; every row should show `passed = true`. Creates and deletes its own test data. |
| `tests/concurrency_test.sh` | Parallel-session overbooking test for a local PostgreSQL copy (developers only). |
| `schema_snapshot.sql` | The complete schema in one file, generated from a fresh database. **Reference only**: use the migrations to set up a project. |

Verified on 7 Dec 2026: an empty database built only from these migrations, plus the sample accounts and both seed files,
passes all 133 tests.

**Security:** no keys or passwords are stored in this folder. Keep the service-role key only in `.env.local`.
