# PhysioLab

An interactive human physiology lab for the browser. Medical and engineering students
move a slider and watch the body respond the way the textbook equations say it should.

See [PROJECT_PLAN.md](PROJECT_PLAN.md) for the full plan, and `docs/project-map.html`
for a one-page visual overview.

## Status

Phase 0, all fifteen simulators, the accounts layer and the virtual patient are built. Every organ system in the plan — Nerves and signalling, Heart and circulation, Lungs, Kidney and acid–base, Hormones and metabolism, and Muscle and immunity — is complete. What is left is the Learn and Classroom layers on top of them.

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
| Virtual patient: coupled model, 5 cases, monitor, debrief | Done, 64 engine tests |
| Blood flow simulator (Poiseuille's law) | Done |
| Baroreflex simulator (closed-loop feedback control) | Done |
| Spirometry simulator (parametric flow–volume loop) | Done |
| Acid–base simulator (Henderson–Hasselbalch) | Done |
| Nephron simulator (segment-by-segment tubule) | Done |
| Thyroid axis simulator (three-hormone feedback loop) | Done |
| Synapse simulator (neuromuscular junction, train-of-four) | Done |
| Reflex arc simulator (monosynaptic pathway with lesions) | Done |
| Muscle contraction simulator (Hill model, length–tension) | Done |
| Immune response simulator (population dynamics) | Done |
| Learn, Classroom | Planned |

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

## The virtual patient

The simulators each isolate one mechanism, which is the right way to learn it.
The virtual patient does the opposite. One body, with its systems wired to each
other, in five timed cases: haemorrhagic shock, diabetic ketoacidosis, septic
shock, acute severe asthma and opioid overdose.

Nothing in a case is scripted. A case says what is wrong at the start and what
keeps making it worse; everything after that is the model doing arithmetic.
Bleeding lowers the filling pressure, which lowers the stroke volume, which
lowers the blood pressure, which drives the baroreflex, which raises the pulse
and squeezes the vessels, which holds the pressure up until the reflex runs out
of reserve and it falls off a cliff. Meanwhile the tissues are short of oxygen,
so they make lactate, which eats the bicarbonate, which drops the pH, which
drives the breathing. Treat the bleeding and all of that reverses, in order,
because the arithmetic reverses.

That is why the treatments have honest side effects without anyone writing them
in. Salbutamol opens the airway through the beta-2 receptor; the same receptor
speeds the heart and pumps potassium into cells, so a student who gives six
nebulisers finds a tachycardic patient with a potassium of 2.9. Insulin in
ketoacidosis does the same thing, which is the single most important trap in
that case, and the model reproduces it because plasma potassium and total body
potassium are separate quantities in the code, as they are in a patient.

Each case ends in a scored debrief: what the case was looking for and why, what
went wrong and why, and the timeline of what was actually done.

```
client/src/engine/patient/
  model.ts        The coupled body: circulation, gas exchange, acid-base, metabolism
  treatments.ts   What a student can do, written as changes to the body
  cases.ts        The five cases, their rubrics and their teaching points
  session.ts      The clock, the orders, the labs and the scoring
client/src/patient/
  BedsideMonitor.tsx   Waveforms generated from the model's own numbers
  VirtualPatient.tsx   Case picker, bedside, debrief
```

The engine imports no React, so the same code that runs the bedside could mark
an assignment on a server.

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
