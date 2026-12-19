# PhysioLab

An interactive human physiology lab for the browser. Medical and engineering students
move a slider and watch the body respond the way the textbook equations say it should.

See [PROJECT_PLAN.md](PROJECT_PLAN.md) for the full plan, and `docs/project-map.html`
for a one-page visual overview.

## Status

Phase 0 and the first five simulators are built.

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
| 10 remaining simulators | Planned |
| Virtual patient, Learn, Classroom, backend | Planned |

## Run it

```bash
cd client
npm install
npm run dev
```

Then open the address Vite prints, normally `http://localhost:5173`.

Other commands:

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
```

The engine never imports React. That keeps every model unit-testable on its own, and
lets the same model drive both a stand-alone simulator and the virtual patient later.

## Design

Arterial red and venous blue on white, with a matching dark theme. Every colour is a
CSS variable in `client/src/styles/theme.css`, so the whole app can be rebranded by
editing that one file.

## Disclaimer

PhysioLab is an educational tool. Its models are simplified teaching models and must
not be used for clinical decisions.
