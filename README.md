# Kiss My Async Hackathon Project

This repository contains the hackathon project with frontend and backend services.

## Project Structure

```
├── data/       # PS04_Before_It_Breaks.xlsx, generated ps04.json, benchmark report
├── engine/     # Pure-JS change impact engine (shared by backend and frontend)
├── backend/    # Impact API, converter, benchmark and tests
└── frontend/   # React frontend (Vite)
```

## Getting Started

### Frontend
```bash
cd frontend
npm install
npm run dev          # http://localhost:5173
```

The UI runs the shared engine in the browser, so it needs no backend. Pages:

| Page | What it shows |
|---|---|
| Analyze | Pick a practice change or a what-if (any service, change type, urgency). Summary cards, an impact map (React Flow) coloured by risk, a side panel with path, weakest link, reason, confidence and mitigation, a sortable risk table, safe consumers and cycles. Export as Markdown, JSON or print. |
| Batch run | Paste CSV/JSON or upload an .xlsx with a Changes sheet; analyses every change at once and downloads CSV, JSON or a Markdown report. Use it for the unseen changes. |
| Benchmark | Runs all 36 practice changes live against the brute-force oracle and 10 rule checks each. |
| How it works | The six rules and how each is applied, confidence model, architecture. |

## Architecture

```
data/PS04_Before_It_Breaks.xlsx --(backend: npm run convert)--> data/ps04.json
                                                                   |
                                  engine/ (pure JS, no dependencies)
                                  model.js      reversed graph, R4 edge risk, telemetry confidence
                                  impact.js     BFS reach, per-level Dijkstra for R5, Tarjan cycles, reasons
                                  mitigation.js per-service advice and rollout plan
                                  benchmark.js  brute-force oracle + rule checks
                                   /                 |                    \
                  frontend/ (React + React Flow)  backend/ API (node:http)  backend/ CLI (analyze, bench)
```

### Backend
```bash
cd backend
npm install          # dev dependency for the xlsx converter only
npm run convert      # data/PS04_Before_It_Breaks.xlsx -> data/ps04.json
npm test             # engine + API tests
npm run bench        # all 36 practice changes, writes data/benchmark-report.md
npm start            # API on http://localhost:4000
npm run analyze -- CH009                      # one practice change
npm run analyze -- S006 "Event incompatible"  # an unseen change
npm run analyze -- --file unseen.json --out results.json
```

API (every route except health needs a signed-in user; batch needs an admin):

| Method | Path | What it does |
|---|---|---|
| GET | `/api/health` | Liveness and graph size (public) |
| GET | `/api/graph` | Components and edges (with risk, confidence, telemetry) for the graph view |
| GET | `/api/changes` | The 36 practice changes |
| GET | `/api/impact/:changeId` | Impact of a practice change |
| POST | `/api/impact` | Impact of any change: `{ component_id, change_type, urgency? }` |
| POST | `/api/impact/batch` | `{ changes: [...] }` for a whole unseen set |
| GET | `/api/benchmark` | Live rule benchmark over the practice changes |

How the engine applies the rules is in [engine/README.md](engine/README.md).

## Sign-in and roles

Nobody sees the app until they sign in. There are two roles:

| Role | Can do |
|---|---|
| Admin | Everything: Analyze, Batch run, Benchmark, exports, and the Admin dashboard (add users, change roles, disable accounts, read the audit log) |
| Viewer | Analyze single changes, Benchmark, How it works. No Batch run, no exports, no Admin page |

Demo accounts (change them before any real use):

| Username | Password | Role |
|---|---|---|
| `admin` | `Admin@2026` | Admin |
| `viewer` | `Viewer@2026` | Viewer |

The sign-in page tells you which mode it is in:

- **Server sign-in** (backend running, `cd backend && npm start`, with the Vite dev server proxying `/api`): this is the real
  security boundary. Passwords are hashed with scrypt and a per-user salt and compared in constant time; sessions are
  HMAC-SHA256 signed tokens that expire after 8 hours; every `/api` route except `/api/health` and `/api/auth/login`
  needs a valid token, and batch runs and user management need the admin role. Five failed sign-ins in a row lock that
  username for a minute. Disabling a user or changing their role takes effect immediately. Sign-ins, failures, access
  denials, user changes, analyses, batch runs and exports go to an audit log that admins can read.
  Settings: `AUTH_SECRET` (signing key; without it a random key is used and sessions end on restart),
  `ADMIN_PASSWORD` / `VIEWER_PASSWORD` (seed passwords), `USERS_PATH` (a JSON file to keep users across restarts).
- **Demo mode** (no backend, for example a static deploy): accounts live in this browser only, with PBKDF2-hashed
  passwords, and the same screens work. This is for demonstrating the flow, **not real protection**: the app and data
  are downloaded to the visitor's browser, so anyone can read them with developer tools. Use the backend for real access control.

Auth API:

| Method | Path | Who |
|---|---|---|
| POST | `/api/auth/login` | Anyone: `{ username, password }` returns `{ token, expiresAt, user }` |
| GET | `/api/auth/me` | Signed in (`Authorization: Bearer <token>`) |
| POST | `/api/audit` | Signed in: records `analysis.view`, `batch.run`, `export` or `logout` |
| GET / POST | `/api/admin/users` | Admin: list or create users |
| PATCH | `/api/admin/users/:username` | Admin: `{ role?, disabled? }` (the last active admin is protected) |
| GET | `/api/admin/audit` | Admin: latest 200 audit events |

