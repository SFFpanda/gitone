# PhysioLab: Interactive Human Physiology Lab

> A web platform where medical and engineering students learn human physiology by experimenting with live simulations, treating virtual patients, and tracking their progress.

*(The name "PhysioLab" is a placeholder. Change it to anything you like.)*

---

## 1. Problem and goal

Physiology is usually taught with static diagrams and textbook graphs. Students memorize curves such as the cardiac cycle, the O₂ dissociation curve and drug levels without seeing **how they change** when the body is stressed, diseased or treated.

**Goal:** Build an interactive web app where students can:
- Change physiological parameters and see the effects in real time
- Treat a simulated patient whose organ systems are connected
- Learn through guided lessons, quizzes and challenges
- Let instructors assign work and track student progress

**Target users**
| User | Needs |
|---|---|
| Medical / nursing / pharmacy students | Understand physiology and pharmacology visually, practice clinical reasoning |
| Biomedical / engineering students | See the math and models behind the body |
| Instructors | Assign simulations and cases, monitor class performance |

---

## 2. Feature list

### Module A: Simulators (organ-system labs)

Every simulator has parameter sliders, live animated visuals, live graphs, preset scenarios (normal or a disease), and an info panel.

| # | Simulator | What students can do | Model behind it |
|---|---|---|---|
| A1 | **Cardiac Cycle** | Change heart rate, contractility, preload, afterload, valve stenosis; see the animated heart, ECG, Wiggers diagram and PV loop in sync | Time-varying elastance model |
| A2 | **Blood Pressure Regulation** | Simulate hemorrhage, standing up, drugs; watch the baroreceptor reflex respond | Feedback control loop |
| A3 | **Blood Flow / Hemodynamics** | Narrow a vessel, change viscosity; see flow and resistance | Poiseuille's law |
| A4 | **Neuron Action Potential** | Stimulate a neuron, block Na⁺/K⁺ channels (lidocaine, TTX), change temperature | Hodgkin–Huxley ODEs |
| A5 | **Synapse** | Neurotransmitter release, receptor binding, SSRIs, curare, neostigmine | Kinetic binding model |
| A6 | **Reflex Arc** | Tap the knee and trace the signal path; add lesions | Animated pathway |
| A7 | **Respiratory / Gas Exchange** | Shift the O₂ dissociation curve (pH, CO₂, temperature, 2,3-BPG); change ventilation | Hill equation, alveolar gas equation |
| A8 | **Spirometry** | Compare normal, asthma, COPD and fibrosis; view flow-volume loops | Parametric lung model |
| A9 | **Pharmacokinetics** | Set dose, interval, half-life, route; see therapeutic and toxic windows | One/two-compartment PK model |
| A10 | **Kidney / Nephron** | Change water intake, ADH, aldosterone; see urine volume and concentration | Compartment model |
| A11 | **Acid–Base Balance** | Change CO₂ and HCO₃⁻; the app identifies the disorder and shows compensation | Henderson–Hasselbalch |
| A12 | **Glucose–Insulin** | Eat a meal, inject insulin, toggle Type 1 / Type 2 diabetes | Bergman minimal model |
| A13 | **Thyroid Axis** | Hypothalamus → pituitary → thyroid feedback; hypo/hyper modes | Negative feedback loop |
| A14 | **Muscle Contraction** | Sliding filament animation, length–tension curve, fatigue | Hill muscle model |
| A15 | **Immune Response** | Infection vs. vaccination; primary vs. secondary antibody response | Population dynamics ODEs |

**Features shared by all simulators**
- **Compare mode:** run "normal" and "disease" side by side
- **Engineer mode:** show the equations and let users edit model constants
- **"Explain this graph" tooltips** on every curve
- **Save, share by link, export** (PNG of graphs, CSV of data)
- **Play / pause / speed / reset** controls

### Module B: Virtual Patient

> **Built.** Five cases, a coupled whole-body model, a bedside monitor, a
> treatment panel, orderable labs with realistic delays and a scored debrief.
> See the README for how the coupling works. The instructor case builder is
> still to come; cases are currently data in `client/src/engine/patient/cases.ts`,
> so adding one needs no new code, only a new entry.


A single simulated patient whose systems (A1, A2, A7, A9, A10, A11, A12) are **connected**, so a change in one affects the others.

- **Bedside monitor:** live HR, BP, SpO₂, RR, temperature, glucose, ECG waveform
- **Treatment panel:** IV fluids, adrenaline, insulin, oxygen, diuretics, beta-blockers, and more
- **Clinical cases** with a story, a timer and a patient who can get worse:
  1. Hemorrhagic shock after trauma
  2. Diabetic ketoacidosis
  3. Septic shock
  4. Asthma attack
  5. Drug overdose (e.g. opioid)
- **Lab results** students can order (ABG, electrolytes, glucose) with realistic delays
- **End-of-case debrief:** score, timeline of actions, what was right or wrong and why
- **Case builder** (instructor feature): create new cases from a form, no code

### Module C: Learn

- **Guided lessons:** short theory, then "try it in the simulator" steps
- **Quizzes:** multiple choice and **simulator tasks** (e.g. "produce HR 120 with low stroke volume")
- **Challenge mode:** levels, badges, leaderboards
- **Flashcards** with spaced repetition
- **Glossary** with terms linked across the site

### Module D: Classroom (instructor tools)

- Create classes and invite students with a code
- Assign lessons, quizzes, simulator tasks and patient cases with due dates
- **Class analytics dashboard:** completion rates, average scores, weakest topics
- View each student's attempts and case debriefs

### Module E: Profile and community

- User accounts with roles: **student, instructor, admin**
- Personal dashboard: progress per module, badges, recent activity
- Saved experiments library
- Comments / discussion under each simulator and case
- Progress charts over time

### Module F: Platform and polish

- Responsive, mobile-friendly design
- Dark mode
- Accessibility: keyboard controls, colorblind-safe charts, screen-reader labels
- Multi-language support (i18n)
- **PWA / offline mode** so simulators work without internet
- **AI tutor (optional):** chatbot that explains the current simulation state
- Admin panel: manage users, content and reported comments

---

## 3. Site map (pages)

```
/                         Landing page
/login, /register         Auth
/dashboard                Personal dashboard
/simulators               Simulator catalog
/simulators/:id           One simulator (A1–A15)
/patient                  Virtual Patient case list
/patient/:caseId          Running a case
/patient/:caseId/debrief  Case results
/learn                    Lessons list
/learn/:lessonId          Lesson
/quiz/:quizId             Quiz
/challenges               Challenges and leaderboard
/flashcards               Flashcards
/glossary                 Glossary
/saved                    Saved experiments
/share/:shareId           Public shared experiment
/classroom                Instructor: classes
/classroom/:classId       Instructor: class analytics and assignments
/case-builder             Instructor: create a patient case
/profile                  Profile and settings
/admin                    Admin panel
```

---

## 4. Tech stack

| Layer | Choice | Why |
|---|---|---|
| Frontend | **React + Vite + TypeScript** | Component reuse (slider, graph, monitor) |
| Styling | Tailwind CSS | Fast, consistent, easy dark mode |
| Graphs | Chart.js or Plotly | Live-updating scientific charts |
| Animation | HTML Canvas / p5.js, SVG | Heart, neuron, nephron animations |
| 3D (optional) | Three.js | Anatomy views |
| Math | Custom ODE solver (RK4) in TypeScript | Runs every model in the browser |
| Backend | **Node.js + Express** (REST API) | Full-stack requirement |
| Database | **MongoDB** (or PostgreSQL) | Users, progress, saved experiments |
| Auth | JWT + bcrypt (or Firebase Auth) | Roles: student / instructor / admin |
| Offline | Service worker (PWA) | Works without internet |
| Hosting | Vercel / Netlify (frontend), Render / Railway (backend) | Free tiers |
| Version control | Git + GitHub | Team collaboration |

### Code architecture

```
client/
  src/
    engine/          # Pure simulation math, no UI (RK4 solver, all models)
      solver.ts
      models/cardiac.ts, neuron.ts, pk.ts, glucose.ts, ...
      patient/       # Connected virtual-patient model
    components/      # Reusable UI: ParamSlider, LiveChart, Monitor, PlayControls
    simulators/      # One folder per simulator (A1–A15)
    pages/           # Routes from the site map
    store/           # App state (Zustand or Redux)
server/
  routes/            # auth, users, experiments, quizzes, cases, classes
  models/            # Database schemas
  middleware/        # auth, role checks
```

Keeping the simulation engine **separate from the UI** means the models can be unit-tested and reused by both the simulators and the Virtual Patient.

---

## 5. Database design

| Collection / table | Key fields |
|---|---|
| **users** | id, name, email, passwordHash, role, createdAt |
| **classes** | id, name, instructorId, joinCode, studentIds[] |
| **experiments** | id, userId, simulatorId, params{}, title, isPublic, shareId |
| **lessons** | id, title, topic, content, linkedSimulatorId |
| **quizzes** | id, lessonId, questions[] (type, prompt, options, answer, simTask) |
| **quizAttempts** | id, userId, quizId, answers[], score, completedAt |
| **cases** | id, title, story, initialState{}, events[], goals[], authorId |
| **caseAttempts** | id, userId, caseId, actions[], finalScore, debrief{} |
| **assignments** | id, classId, type, itemId, dueDate |
| **badges / userBadges** | id, name, criteria / userId, badgeId, earnedAt |
| **flashcards / reviews** | id, front, back, topic / userId, cardId, nextReview, ease |
| **comments** | id, userId, targetType, targetId, text, createdAt |

---

## 6. Main REST API endpoints

```
POST   /api/auth/register | /api/auth/login
GET    /api/users/me
GET    /api/experiments            POST /api/experiments
GET    /api/share/:shareId
GET    /api/lessons                GET  /api/lessons/:id
GET    /api/quizzes/:id            POST /api/quizzes/:id/attempts
GET    /api/cases                  POST /api/cases (instructor)
POST   /api/cases/:id/attempts
GET    /api/classes                POST /api/classes (instructor)
POST   /api/classes/join
GET    /api/classes/:id/analytics  (instructor)
POST   /api/assignments            (instructor)
GET    /api/leaderboard
GET    /api/flashcards/due         POST /api/flashcards/:id/review
GET    /api/comments?target=...    POST /api/comments
```

---

## 7. Development roadmap (about 14 weeks)

Each phase ends with a **working, demo-able** version.

| Phase | Weeks | Deliverable |
|---|---|---|
| **0. Setup** | 1 | Repo, React + Express skeleton, design system, RK4 solver, reusable `ParamSlider` / `LiveChart` |
| **1. First simulators** | 2–3 | A9 Pharmacokinetics, A4 Action Potential, A1 Cardiac Cycle, landing page |
| **2. Accounts and saving** | 4–5 | Auth with roles, dashboard, save / share / export experiments |
| **3. More simulators** | 6–7 | A7, A11, A12, A2 + compare mode + engineer mode |
| **4. Learn module** | 8 | Lessons, quizzes (incl. simulator tasks), glossary, flashcards |
| **5. Virtual Patient** | 9–10 | Connected model, bedside monitor, treatments, 3 cases, debrief |
| **6. Classroom** | 11 | Classes, assignments, instructor analytics |
| **7. Gamification and community** | 12 | Challenges, badges, leaderboards, comments |
| **8. Remaining simulators** | 13 | A3, A5, A6, A8, A10, A13, A14, A15, case builder |
| **9. Polish and launch** | 14 | Dark mode, mobile, accessibility, PWA, i18n, testing, deployment, AI tutor (optional) |

**Minimum viable version (if time runs short):** Phases 0–5. That is a complete, impressive project on its own.

---

## 8. Team split (for a 4-person team)

| Member | Owns |
|---|---|
| 1. Simulation engine | Solver, all physiology models, unit tests |
| 2. Simulator UI | Visualizations, animations, graphs, compare / engineer modes |
| 3. Backend | API, database, auth, classroom, analytics |
| 4. Learning and patient experience | Lessons, quizzes, Virtual Patient UI, cases, gamification |

Everyone shares design, testing and documentation.

---

## 9. Testing

- **Unit tests** (Vitest / Jest): every model checked against known textbook values (e.g. resting potential ≈ −70 mV, normal PV loop stroke volume ≈ 70 mL)
- **API tests** (Supertest)
- **End-to-end tests** (Playwright): register → run simulator → save → take quiz
- **User testing** with a few medical / engineering students; collect feedback

---

## 10. Disclaimer

PhysioLab is an **educational tool**. Its models are simplified and must not be used for real clinical decisions.
