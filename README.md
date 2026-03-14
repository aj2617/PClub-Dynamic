# Live experience of this project:

https://programming-club-jstu.netlify.app/

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Run the app:
   `npm run dev`

## Database

This app now uses a built-in SQLite database served by `server.mjs`.

What is stored in SQLite:
- approved members
- pending member requests
- approved contest reminders
- pending contest requests
- achievements
- events
- announcement settings
- admin password hash

The database file path is controlled by `SQLITE_DB_PATH`.
Default local path: `./data/club.db`

## Deploy Readiness Checklist

1. `npm run check` passes.
2. `ADMIN_PASSWORD` is set in Railway.
3. `SQLITE_DB_PATH` points to a persistent Railway volume path.
4. Verify admin login on `/admin` with the configured password.
5. Railway has a volume mounted so the SQLite file survives redeploys/restarts.

## Deploy On Railway

This repo is now set up to deploy directly on Railway.

What was added for Railway:
- `server.mjs` serves the Vite `dist/` build
- `server.mjs` also exposes the app API and stores data in SQLite
- SPA routes fall back to `index.html`
- `/api/cf/*` proxies to `https://codeforces.com/api/*`
- `/api/vjudge/*` proxies to `https://vjudge.net/*`
- `railway.json` defines the build and start commands

Railway setup:

1. Create a new Railway project from this GitHub repo.
2. Add a Railway volume and mount it, for example at `/data`.
3. Add environment variables:
   - `ADMIN_PASSWORD=your-secure-password`
   - `SQLITE_DB_PATH=/data/club.db`
4. Deploy.

Railway will use:
- Build command: `npm ci && npm run build`
- Start command: `npm run start`

If you redeploy later, pushing new commits is enough. Railway will rebuild and restart automatically.
Your data will persist as long as `SQLITE_DB_PATH` points at the mounted volume.

## Notes / Fixes

### Codeforces API (CORS)
The Codeforces API does not reliably allow browser cross-origin requests.
This project calls Codeforces through a same-origin proxy route:

- **Dev (localhost):** Vite proxies `/api/cf/*` -> `https://codeforces.com/api/*`
- **Railway (production):** `server.mjs` proxies `/api/cf/*` -> `https://codeforces.com/api/*`

So your frontend calls look like: `/api/cf/user.info?handles=tourist`.
