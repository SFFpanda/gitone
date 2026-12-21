# PhysioLab

An interactive human physiology lab for the browser. Medical and engineering students
move a slider and watch the body respond the way the textbook equations say it should.

See [PROJECT_PLAN.md](PROJECT_PLAN.md) for the full plan, and `docs/project-map.html`
for a one-page visual overview.

## Status

Phase 0, all fifteen simulators, the accounts layer, the virtual patient and the Learn module are built. Every organ system in the plan — Nerves and signalling, Heart and circulation, Lungs, Kidney and acid–base, Hormones and metabolism, and Muscle and immunity — is complete.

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
| Learn: 6 guided lessons, graded by the engine | Done, 187 tests |
| Lesson progress, locally and per account | Done |
| Offline support (service worker, installable) | Done |
| CI: types, tests and build on every push | Done |
| Deployment config (GitHub Pages + Render) | Done, needs switching on |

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

## Offline

The front end registers a service worker in production builds. Once a page
has loaded, every simulator, the virtual patient and all the Learn lessons
keep working with no network at all, because every model is computed in the
browser. The app can also be installed to a phone's home screen.

What does *not* work offline, by design: signing in, saving experiments and
share links. Those need the API, and a cached answer there would be worse
than an honest failure, so API requests are never cached.

The worker is generated at build time by `client/scripts/build-sw.mjs`, which
reads the hashed filenames Vite produced and stamps the cache with a build id,
so a new deploy replaces the old cache rather than adding to it.

## Deploying

The two halves deploy separately. The front end is a static build and works
on its own; the API is only needed for accounts.

**Front end — GitHub Pages.** `.github/workflows/pages.yml` builds and
deploys it on every push to `main`. Enable it once, under
*Settings -> Pages -> Source -> GitHub Actions*. The app uses hash routing,
so no rewrite rules are needed and it works from a project sub-path. Vercel
or Netlify work equally well: build `client`, publish `client/dist`.

**API — Render.** `render.yaml` is a blueprint: *New -> Blueprint* and point
it at the repository. Render generates `JWT_SECRET` itself. Two things to
know about the free plan:

- There is no persistent disk, so the SQLite file is wiped on each deploy and
  restart. Accounts do not survive. Mount a disk and point `DATABASE_FILE` at
  it if they need to.
- The instance sleeps when idle, so the first request after a quiet spell
  takes a few seconds.

**Joining them up.** Set the `VITE_API_URL` repository variable
(*Settings -> Secrets and variables -> Actions -> Variables*) to the API's
address and re-run the Pages workflow, then set `CORS_ORIGIN` on Render to
the Pages address. Until you do, the deployed site still runs every
simulator; only sign-in is unavailable.

Never commit `JWT_SECRET`. It is read from the environment and has no
default: without it the server starts with a random one and warns, which
signs everyone out on restart.

## Continuous integration

`.github/workflows/ci.yml` type-checks, tests and builds both halves on every
push and pull request.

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

## The Learn module

Six guided lessons that walk one idea at a time through the simulators the
student already has: why a myasthenic muscle fades, what a tendon hammer can
tell you, preload against afterload against contractility, why the oxygen curve
is an S, reading a blood gas in four steps, and why a thyroid test is booked six
weeks out.

Each step is predict-then-run. The student commits to an answer before the model
gives its own, because a prediction you had to make is the one that sticks.

**A lesson never stores the answer to its own question.** It stores a function
that works the answer out by running the same engine the simulator runs:

```ts
question: {
  kind: 'value',
  prompt: 'The filling pressure goes from 8 to 10 mmHg. What is the stroke volume now?',
  resolve: () => ({ value: run({ preload: 10 }).strokeVolume }),
  because: 'More in, more out. The ventricle was not made stronger — it was made fuller.',
}
```

That costs a little indirection and buys two things. A lesson cannot drift out of
date when a model is corrected. And a test can resolve every question in every
lesson against the live engine, check that the answer is one of the options
offered, and feed it back through the grader — so a model change that would break
a lesson fails the suite instead of confusing a student.

Writing the lessons found four things this way. Three were places where a model
disagreed with what the lesson wanted to claim, and those became steps about
where the model stops being true — the cardiac model's Starling curve is a
straight line, because its relaxed ventricle is a linear spring rather than an
exponential one. The fourth was a genuine bug: the thyroid model labelled a low
TSH beside a low free T4 as subclinical *hyper*thyroidism, which is the opposite
of the truth, because the branch for central hypothyroidism came too late in the
chain. It now has a regression test.

Progress is kept in the browser whether or not you have an account, and signing
in merges it into the account rather than replacing it, so anything tried before
signing up is kept. The sync is an upsert that can only improve a verdict, which
means a stale tab cannot erase a right answer.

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
