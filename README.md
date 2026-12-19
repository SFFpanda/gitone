# PhysioLab

An interactive human physiology lab for the browser. Medical and engineering students
move a slider and watch the body respond the way the textbook equations say it should.

See [PROJECT_PLAN.md](PROJECT_PLAN.md) for the full plan, and `docs/project-map.html`
for a one-page visual overview.

## Status

Phase 0, the first five simulators and the accounts layer are built.

| Part | State |
|---|---|
| RK4 solver and engine structure | Done, unit-tested |
| Shared UI kit (ParamSlider, LiveChart, PlayControls) | Done |
| Pharmacokinetics simulator | Done |
| Action potential simulator (Hodgkin–Huxley) | Done |
| Cardiac cycle simulator (time-varying elastance) | Done |
| Oxygen dissociation curve simulator (Hill equation) | Done |
| Glucose–insulin simulator (Bergman minimal model) | Done |
| Home page and simulator catalog | Done |
| API server: accounts, saved experiments, sharing | Done, 23 API tests |
| Sign in / sign up / dashboard / shared-link viewer | Done |
| 10 remaining simulators | Planned |
| Virtual patient, Learn, Classroom | Planned |

## Run it

The project is two halves. The simulators work on their own; the server adds
accounts, saving and sharing.

Front end:

```bash
cd client
npm install
npm run dev
```

Then open the address Vite prints, normally `http://localhost:5173`.

API server, in a second terminal:

```bash
cd server
npm install
JWT_SECRET=pick-a-long-random-string npm run dev
```

It listens on `http://localhost:4000` and writes `server/data/physiolab.db`
on first run. The front end talks to that address by default; set
`VITE_API_URL` if you move it.

Other commands, in either folder:

```bash
npm run build
```

```bash
npx vitest run
```

## How the code is organised

```
client/src/
  engine/           Pure simulation maths, no UI
    solver.ts       4th-order Runge-Kutta integrator
    models/         One file per physiology model
  components/       Reusable UI shared by every simulator
  simulators/       One folder per simulator
  pages/            Routed pages
  data/             The simulator catalog
  styles/theme.css  All design tokens: colours, type, spacing
  api/              Browser-side wrapper around the API
  auth/             Sign-in state shared across the app

server/src/
  db.ts             SQLite schema and connection
  auth.ts           Password hashing, tokens, route guards
  routes/           auth and experiments endpoints
  app.ts            Express app, assembled so tests can run it in memory
```

The engine never imports React. That keeps every model unit-testable on its own, and
lets the same model drive both a stand-alone simulator and the virtual patient later.

## Accounts and saving

A student signs up, sets a simulator the way they want it, and saves that setup
under a name. Saved setups reload with one click and can be turned into a public
link; opening the link shows the settings and loads them straight into the
simulator. The reply behind a share link carries the owner's display name only,
never their email.

Passwords are stored as bcrypt hashes. A signed token, valid for seven days,
rides in the `Authorization` header. Every experiment query is scoped by owner,
and a row belonging to someone else answers 404 rather than 403, so ids cannot
be probed. The API test suite covers all of that, including cross-user
isolation.

### Why SQLite

The plan names MongoDB or PostgreSQL. The code uses SQLite through
`better-sqlite3` instead, for one reason: the whole project runs after
`npm install`, with no database server to install, start or configure. That
matters for a project that has to be cloned and demonstrated on someone else's
machine. The schema is ordinary SQL with foreign keys and real constraints, so
moving to PostgreSQL later means rewriting `server/src/db.ts` and the handful of
prepared statements, not the application.

## Design

Arterial red and venous blue on white, with a matching dark theme. Every colour is a
CSS variable in `client/src/styles/theme.css`, so the whole app can be rebranded by
editing that one file.

## Disclaimer

PhysioLab is an educational tool. Its models are simplified teaching models and must
not be used for clinical decisions.
