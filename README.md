# Hostel Management System

A hostel portal with a student side and an admin side: room and bed allocation,
bed booking with admin approval, maintenance requests, cleaning services, mess
coupons, fee instalments and notifications.

| Part | Stack | Port |
|---|---|---|
| `Backend/` | Express 4 · Prisma 6 · PostgreSQL | 8080 |
| `Frontend/` | React 18 · TypeScript · Vite 5 · Tailwind · Radix | 5173 |

Auth is JWT, sent in an `x-access-token` header, with `ROLE_USER` and
`ROLE_ADMIN` roles.

---

## 1. Prerequisites

| Tool | Version | Notes |
|---|---|---|
| Node.js | 20 or newer | Hard floor is 18.18 (Prisma 6). Vite 5 rejects 19.x. |
| npm | 9 or newer | Ships with Node. |
| PostgreSQL | 14 or newer | A local server is simplest — see step 3. |

```bash
node -v
npm -v
psql --version
```

---

## 2. Clone and install

Each half has its own `package.json`; install both.

```bash
git clone <repo-url>
cd Hostel-Management-System

cd Backend
npm install

cd ../Frontend
npm install
```

> **Windows PowerShell:** `&&` is not supported in Windows PowerShell 5.1. Run
> the lines one at a time, or use Git Bash / `cmd`.

---

## 3. Set up the database

Create an empty database. Nothing needs to be in it — migrations build the
schema.

```bash
createdb hostel_management
```

Or from `psql`:

```sql
CREATE DATABASE hostel_management;
```

---

## 4. Configure `Backend/.env`

```bash
cd Backend
cp .env.example .env
```

Then edit `.env`:

| Variable | What to put |
|---|---|
| `DATABASE_URL` | Your connection string. Percent-encode `@ : / ? #` or spaces in the password (`@` → `%40`, space → `%20`). |
| `PORT` | `8080`. Change it and you must change `VITE_API_URL` too. |
| `CORS_ORIGIN` | `http://localhost:5173`. Must match where Vite actually serves — see the Ports note below. |
| `SEED_ON_START` | Leave `false`. Seed explicitly instead (step 6). |
| `JWT_SECRET` | Generate your own, below. Changing it invalidates every issued token. |
| `JWT_EXPIRES_IN` | `86400` (24 hours, in seconds). |
| `ACADEMIC_YEAR` | The first academic year the seed creates, like `2026/2027`. After that the database decides which year is current. |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD` | The first administrator, used by `seed:base`. At least 8 characters for the password. |
| `ADMIN_ID` | Optional 8-digit ID for that administrator. Defaults to `00000000`. |

Generate a secret:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

`.env` is gitignored. Never commit it; `.env.example` is the shared template.

---

## 5. Create the schema

```bash
cd Backend
npx prisma generate
npx prisma migrate deploy
```

`generate` builds the typed client into `node_modules`; `migrate deploy` applies
the committed migrations. Use `npx prisma migrate dev` only when you are
changing `schema.prisma` yourself.

Check it worked:

```bash
npx prisma migrate status
```

---

## 6. Seed the database

Run these from `Backend`. Pick the one that matches what you are setting up.

### A real installation: base data only

Set `ADMIN_USERNAME` and `ADMIN_PASSWORD` in `.env`, then:

```bash
npm run seed:base
```

This creates the roles, the room prices and fee settings, and the first
administrator. The prices are **sample values**, so replace them before use. It
is safe to run again: once an administrator exists, no account or password is
changed. Remove `ADMIN_PASSWORD` from `.env` afterwards.

### Development: demo data

```bash
npm run seed:demo
```

This creates roles, sample room prices and fee settings, 28 students, an admin,
16 rooms across three blocks, beds, sample bookings, maintenance requests, fee
accounts, the mess menu and notifications. It is idempotent, and refuses to run
when `NODE_ENV=production`. `npm run seed` does the same thing.

**Sign-in details.** Every demo account uses the password `password123`.

| Role | Username |
|---|---|
| Student | `Ananth Shetty` |
| Hostel admin | `John Doe` |

---

## 7. Run it

Two terminals, both left running.

```bash
# terminal 1
cd Backend
npm start

# terminal 2
cd Frontend
npm run dev
```

Open **http://localhost:5173** and sign in.

Confirm the backend is healthy — this checks the database too, not just that
Node is listening:

```bash
curl http://localhost:8080/health
# {"status":"ok","database":"up"}
```

---

## Ports and CORS

The frontend reads `VITE_API_URL` and falls back to `http://localhost:8080`.
For a default local setup you do not need to set it. To point elsewhere, create
`Frontend/.env`:

```
VITE_API_URL=http://localhost:8080
```

**Watch the Vite port.** `vite.config.ts` does not pin one, so if 5173 is
already taken Vite quietly starts on 5174 and prints that in its startup
banner. The backend's `CORS_ORIGIN` is pinned to 5173, so every API call from
5174 is blocked by CORS and the UI fills with failures. Either free 5173, or set
`CORS_ORIGIN` to the port Vite actually chose.

---

## Troubleshooting

**Every page shows "Failed to fetch".**
The backend is not running, or is on a different port. The frontend is served by
Vite and will keep loading fine on its own, so the pages render and only their
data calls fail. Check `curl http://localhost:8080/health`. If that is refused,
look at the backend terminal.

**Backend exits immediately with "Database connection failed".**
It calls `process.exit(1)` when it cannot reach Postgres at boot — by design, so
it never serves against a dead database. Check Postgres is running and that
`DATABASE_URL` is right, including percent-encoding in the password.

**Backend starts, then every request returns 500 and `/health` says
`"database":"down"` — even though the database is back.**
A dropped connection poisons the pool: Prisma reports `P1017 Server has closed
the connection` and the running process never recovers. **Restart the backend.**
This is most likely with a hosted or sleeping database.

**The backend hangs on boot and never opens its port.**
With `SEED_ON_START=true` the server seeds *before* calling `listen`, so a slow
database stalls startup with no port open. Keep `SEED_ON_START=false` and run
`npm run seed` yourself. For a one-off boot without seeding:

```bash
SEED_ON_START=false node server.js     # bash
set SEED_ON_START=false && node server.js   # cmd
```

**`@prisma/client` did not initialise.**
Run `npx prisma generate` in `Backend/`. Needed after a fresh clone and after
any `schema.prisma` change.

**Reset the database to a clean state.**

```bash
cd Backend
npx prisma migrate reset     # drops and re-migrates — destroys all data
npm run seed                 # re-seed; reset does not do this for you
```

`migrate reset` does not re-seed here: the project declares no `prisma.seed`
hook in `package.json`, so run `npm run seed` yourself afterwards.

---

## Scripts

**Backend**

| Script | Does |
|---|---|
| `npm start` | Run the API. **Use this one.** |
| `npm run dev` | Intended for nodemon auto-reload, but `nodemon` is not a dependency of this project, so it fails on a fresh clone. Either `npm i -D nodemon` first, or use `npm start`. |
| `npm run seed:base` | Roles, prices and the first admin. |
| `npm run seed:demo` | Demo data. Not in production. |
| `npm run seed` | Same as `seed:demo`. |
| `npm run prisma:generate` | Rebuild the Prisma client. |
| `npm run prisma:migrate` | `migrate dev`, for schema changes. |
| `npm run prisma:studio` | Browse the data in a GUI. |
| `npm run db:push` | Push schema without a migration. Prototyping only. |

**Frontend**

| Script | Does |
|---|---|
| `npm run dev` | Vite dev server with HMR. |
| `npm run build` | Typecheck, then production build to `dist/`. |
| `npm run preview` | Serve the built output. |
| `npm run lint` | ESLint, zero warnings tolerated. |

---

## Layout

```
Backend/
  server.js            entry point: CORS, routes, /health, startup
  app/
    routes/            route tables, one per feature
    controllers/       request handlers
    middleware/        authJwt — verifyToken, isAdmin, ...
    prisma.js          shared PrismaClient
  prisma/
    schema.prisma      models
    migrations/        committed migration history
    seed.js            seed entry point
  PopulateDB/          the seed data itself

Frontend/
  src/
    Pages/student/     student screens
    Pages/admin/       admin screens
    Components/        shared UI (shadcn/Radix)
    Layout.tsx         shell and sidebar
    App.tsx            routes
```

---

## A note on authorisation

Most routes are currently unguarded. The middleware works and is applied
correctly where it is used — `POST /fees/pay` is admin-only, deliberately, so a
student cannot clear their own fees — but it has not been applied across the
rest of the API. Treat this as a known gap, not a pattern to copy: new routes
that read or change another user's data should take
`[authJwt.verifyToken]`, plus `authJwt.isAdmin` for admin actions.
