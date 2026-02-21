<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/drive/1uzBSXdiGsieVJGzQ2rbNCZ7arxJsCjpL

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Run the app:
   `npm run dev`

## Supabase Setup (Database)

This app now supports Supabase as a shared cloud database.
If Supabase env vars are missing, it automatically falls back to localStorage.

1. Create a Supabase project.
2. Open Supabase SQL Editor and run `supabase_schema.sql`.
3. Create at least one Supabase Auth user (Email/Password) for admin login.
4. Add that user to `public.admin_users`:
   `insert into public.admin_users (user_id) values ('<auth_user_uuid>');`
5. Create `.env.local` and add:
   - `VITE_SUPABASE_URL=...`
   - `VITE_SUPABASE_ANON_KEY=...`
6. Restart the dev server (`npm run dev`).

### Important security note

The provided `supabase_schema.sql` is production-oriented:
- Public read: approved members, upcoming contests, achievements
- Public write: pending member/contest submission only
- Admin-only write/moderation: approvals, removals, achievements management, settings

If you customize policies, preserve these access boundaries.

## Deploy Readiness Checklist

1. `npm run check` passes.
2. `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set in hosting environment.
3. Supabase schema (`supabase_schema.sql`) is applied.
4. At least one admin auth user exists and is inserted into `public.admin_users`.
5. Verify admin login on `/admin` with Supabase email/password.
6. If deploying on Netlify, keep `netlify.toml` in the repo root (includes SPA fallback + API proxy redirects).

## Notes / Fixes

### Codeforces API (CORS)
The Codeforces API does not reliably allow browser cross-origin requests.
This project calls Codeforces through a same-origin proxy route:

- **Dev (localhost):** Vite proxies `/api/cf/*` -> `https://codeforces.com/api/*`

So your frontend calls look like: `/api/cf/user.info?handles=tourist`.
