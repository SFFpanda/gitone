import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import LiveChart, { type Series } from '../components/LiveChart';
import { CASES, type ClinicalCase } from '../engine/patient/cases';
import {
  LAB_PANELS,
  debrief,
  describeLab,
  orderLab,
  orderTreatment,
  startSession,
  stepSession,
  type Session,
} from '../engine/patient/session';
import { TREATMENTS, cooldownLeft, levelsAt, type TreatmentGroup } from '../engine/patient/treatments';
import BedsideMonitor from './BedsideMonitor';
import './patient.css';

const SPEEDS = [1, 4, 10, 30];
const GROUPS: TreatmentGroup[] = ['Airway and oxygen', 'Fluids and blood', 'Drugs', 'Procedures'];

const mmss = (sec: number) => {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
};

export default function VirtualPatient() {
  const [chosen, setChosen] = useState<ClinicalCase | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(4);
  const [showDebrief, setShowDebrief] = useState(false);

  const frame = useRef(0);
  const last = useRef<number | null>(null);
  const carry = useRef(0);

  const begin = useCallback((c: ClinicalCase) => {
    setChosen(c);
    setSession(startSession(c));
    setShowDebrief(false);
    setSpeed(4);
    setRunning(true);
  }, []);

  // --- the clock
  useEffect(() => {
    if (!running || !chosen) {
      last.current = null;
      return;
    }
    const tick = (now: number) => {
      const real = last.current === null ? 0 : Math.max(0, (now - last.current) / 1000);
      last.current = now;
      // Step at a fixed simulated resolution whatever the frame rate or the
      // chosen speed, so a fast machine and a slow one reach the same answer.
      carry.current += real * speed;
      const STEP = 0.5;
      let steps = 0;
      while (carry.current >= STEP && steps < 400) {
        carry.current -= STEP;
        steps++;
      }
      if (steps > 0) {
        setSession((s) => {
          if (!s) return s;
          let next = s;
          for (let i = 0; i < steps; i++) next = stepSession(next, chosen, STEP);
          return next;
        });
      }
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame.current);
  }, [running, speed, chosen]);

  // Stop the clock, and open the debrief, the moment the case ends.
  useEffect(() => {
    if (session && session.outcome !== 'running' && running) {
      setRunning(false);
      setShowDebrief(true);
    }
  }, [session, running]);

  const give = (id: string) => {
    if (!chosen) return;
    setSession((s) => (s ? orderTreatment(s, chosen, id) : s));
  };
  const sendLab = (id: string) => setSession((s) => (s ? orderLab(s, id) : s));

  if (!chosen || !session) return <CasePicker onPick={begin} />;

  return (
    <ActiveCase
      c={chosen}
      session={session}
      running={running}
      speed={speed}
      showDebrief={showDebrief}
      onToggle={() => setRunning((r) => !r)}
      onSpeed={setSpeed}
      onGive={give}
      onLab={sendLab}
      onRestart={() => begin(chosen)}
      onQuit={() => {
        setChosen(null);
        setSession(null);
        setRunning(false);
      }}
      onCloseDebrief={() => setShowDebrief(false)}
      onOpenDebrief={() => setShowDebrief(true)}
    />
  );
}

// ---------------------------------------------------------------------------

function CasePicker({ onPick }: { onPick: (c: ClinicalCase) => void }) {
  return (
    <div className="sim">
      <header className="simhead band">
        <div className="wrap">
          <p className="crumb mute">
            <a href="#/simulators">← All simulators</a>
          </p>
          <h1>Virtual patient</h1>
          <p className="sub">
            One patient whose systems are wired to each other. Bleeding drops the pressure, the pressure drives
            the reflex, the reflex starves the tissues, the tissues make acid and the acid drives the breathing.
            Nothing here is scripted: treat the cause and the numbers follow, treat the number and you will
            find out what that costs.
          </p>
        </div>
      </header>

      <div className="band wrap">
        <h2>Pick a case</h2>
        <div className="caselist">
          {CASES.map((c) => (
            <article className="casecard" key={c.id}>
              <header>
                <h3>{c.title}</h3>
                <span className={`diff d${c.difficulty}`}>
                  {'●'.repeat(c.difficulty)}
                  <span className="sr">
                    {c.difficulty === 1 ? 'Straightforward' : c.difficulty === 2 ? 'Moderate' : 'Hard'}
                  </span>
                </span>
              </header>
              <p className="who">{c.patient}</p>
              <p className="hand">{c.handover}</p>
              <footer>
                <span className="mute">{c.durationMin} minutes</span>
                <button className="btn primary" onClick={() => onPick(c)}>
                  Take the case
                </button>
              </footer>
            </article>
          ))}
        </div>

        <p className="disclaim">
          These are teaching models with teaching numbers. They are not a guide to treating anybody, and the
          doses shown are there to be reasoned about, not copied.
        </p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

interface ActiveProps {
  c: ClinicalCase;
  session: Session;
  running: boolean;
  speed: number;
  showDebrief: boolean;
  onToggle: () => void;
  onSpeed: (n: number) => void;
  onGive: (id: string) => void;
  onLab: (id: string) => void;
  onRestart: () => void;
  onQuit: () => void;
  onCloseDebrief: () => void;
  onOpenDebrief: () => void;
}

function ActiveCase({
  c,
  session,
  running,
  speed,
  showDebrief,
  onToggle,
  onSpeed,
  onGive,
  onLab,
  onRestart,
  onQuit,
  onCloseDebrief,
  onOpenDebrief,
}: ActiveProps) {
  const left = Math.max(0, c.durationMin * 60 - session.elapsed);
  const levels = useMemo(() => levelsAt(session.doses, session.elapsed), [session.doses, session.elapsed]);
  const over = session.outcome !== 'running';

  const trends: Series[] = useMemo(() => {
    const t = session.history.map((h) => h.t / 60);
    return [
      { label: 'Mean pressure', x: t, y: session.history.map((h) => h.map), color: 'var(--red)' },
      { label: 'Heart rate', x: t, y: session.history.map((h) => h.heartRate), color: 'var(--blue)' },
      { label: 'SpO₂', x: t, y: session.history.map((h) => h.spo2), color: '#1a9aa8' },
    ];
  }, [session.history]);

  const readyLabs = session.labs.filter((l) => l.readyAtSec <= session.elapsed);
  const pendingLabs = session.labs.filter((l) => l.readyAtSec > session.elapsed);

  return (
    <div className="sim vp">
      <header className="simhead band">
        <div className="wrap vphead">
          <div>
            <p className="crumb mute">
              <button className="linkish" onClick={onQuit}>
                ← Leave the case
              </button>
            </p>
            <h1>{c.title}</h1>
            <p className="who">{c.patient}</p>
          </div>
          <div className="clock">
            <span className={`time ${left < 120 ? 'low' : ''}`}>{mmss(left)}</span>
            <span className="mute">remaining</span>
          </div>
        </div>
      </header>

      <div className="band wrap vpgrid">
        <div className="vpleft">
          <BedsideMonitor vitals={session.vitals} running={running && !over} speed={speed} />

          <div className="vpcontrols">
            <button className="btn primary" onClick={onToggle} disabled={over}>
              {running ? '❙❙ Pause' : '▶ Resume'}
            </button>
            <label>
              Speed
              <select value={speed} onChange={(e) => onSpeed(Number(e.target.value))} disabled={over}>
                {SPEEDS.map((s) => (
                  <option key={s} value={s}>
                    {s}× real time
                  </option>
                ))}
              </select>
            </label>
            <button className="btn" onClick={onRestart}>
              Restart
            </button>
            {over ? (
              <button className="btn primary" onClick={onOpenDebrief}>
                See the debrief
              </button>
            ) : null}
          </div>

          <details className="vphandover" open>
            <summary>Handover</summary>
            <p>{c.handover}</p>
          </details>

          <section className="vpsection">
            <h2>Trend</h2>
            <LiveChart
              series={trends}
              xLabel="Minutes since arrival"
              yLabel="mmHg · bpm · %"
              height={240}
              yMin={0}
              yMax={200}
              rules={[{ at: 65, label: 'MAP 65' }]}
              caption="Mean pressure, pulse and saturation since you arrived. Watch which one moves first."
            />
          </section>

          <section className="vpsection">
            <h2>Record</h2>
            <ol className="vplog">
              {session.log
                .slice()
                .reverse()
                .map((l, i) => (
                  <li key={`${l.atSec}-${i}`} className={l.kind}>
                    <span className="at">{mmss(l.atSec)}</span>
                    <span>{l.text}</span>
                  </li>
                ))}
            </ol>
          </section>
        </div>

        <div className="vpright">
          <section className="vpsection">
            <h2>Treat</h2>
            {GROUPS.map((g) => (
              <div className="tgroup" key={g}>
                <h3>{g}</h3>
                <div className="tbuttons">
                  {TREATMENTS.filter((t) => t.group === g).map((t) => {
                    const cd = cooldownLeft(t, session.doses, session.elapsed);
                    const onBoard = levels[t.id] ?? 0;
                    return (
                      <button
                        key={t.id}
                        className="tbtn"
                        disabled={over || cd > 0}
                        title={t.detail}
                        onClick={() => onGive(t.id)}
                      >
                        <span className="tname">{t.label}</span>
                        <span className="tdose">{t.dose}</span>
                        {onBoard > 0.02 ? (
                          <span className="tboard" aria-label="currently on board">
                            <i style={{ width: `${Math.min(100, onBoard * 50)}%` }} />
                          </span>
                        ) : null}
                        {cd > 0 ? <span className="tcd">{Math.ceil(cd)}s</span> : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            <p className="thint mute">
              Hover a treatment to read what it does and what it costs. The bar under a button is how much of
              it is still working.
            </p>
          </section>

          <section className="vpsection">
            <h2>Investigations</h2>
            <div className="tbuttons">
              {LAB_PANELS.map((l) => (
                <button key={l.id} className="tbtn lab" disabled={over} onClick={() => onLab(l.id)}>
                  <span className="tname">{l.label}</span>
                  <span className="tdose">back in {l.turnaroundMin} min</span>
                </button>
              ))}
            </div>

            {pendingLabs.length > 0 ? (
              <p className="pending mute">
                {pendingLabs.length} test{pendingLabs.length > 1 ? 's' : ''} in the lab.
              </p>
            ) : null}

            {readyLabs.length > 0 ? (
              <ul className="labresults">
                {readyLabs
                  .slice()
                  .reverse()
                  .map((r, i) => (
                    <li key={`${r.panelId}-${i}`}>
                      <b>{LAB_PANELS.find((p) => p.id === r.panelId)?.label}</b>
                      <small>drawn at {mmss(r.drawnAtSec)}</small>
                      <span>{describeLab(r)}</span>
                    </li>
                  ))}
              </ul>
            ) : (
              <p className="mute empty">
                Nothing back yet. The monitor shows you what a monitor can; a blood gas shows you the rest.
              </p>
            )}
          </section>
        </div>
      </div>

      {showDebrief ? <DebriefPanel c={c} session={session} onClose={onCloseDebrief} onRestart={onRestart} onQuit={onQuit} /> : null}
    </div>
  );
}

// ---------------------------------------------------------------------------

function DebriefPanel({
  c,
  session,
  onClose,
  onRestart,
  onQuit,
}: {
  c: ClinicalCase;
  session: Session;
  onClose: () => void;
  onRestart: () => void;
  onQuit: () => void;
}) {
  const d = useMemo(() => debrief(session, c), [session, c]);
  const grade = d.grade.toLowerCase().replace(' ', '-');
  const wrap = useRef<HTMLDivElement>(null);

  // Hold the page still behind the debrief, open it at the top, and let
  // Escape close it, as a dialog should.
  useEffect(() => {
    wrap.current?.scrollTo(0, 0);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return (
    <div className="debriefwrap" ref={wrap} role="dialog" aria-modal="true" aria-label="Case debrief">
      <div className="debrief">
        <header>
          <div>
            <p className="mute">Debrief</p>
            <h2>{c.title}</h2>
          </div>
          <div className={`gradebox ${grade}`}>
            <b>
              {d.score}
              <span>/{d.maxScore}</span>
            </b>
            <span>{d.grade}</span>
          </div>
        </header>

        <p className="verdict">{d.verdict}</p>

        <h3>What was going on</h3>
        <p className="diagnosis">{c.diagnosis}</p>

        <h3>What the case was looking for</h3>
        <ul className="scorelist">
          {d.objectives.map((o) => (
            <li key={o.label} className={o.met ? 'met' : 'missed'}>
              <span className="tick" aria-hidden="true">
                {o.met ? '✓' : '✕'}
              </span>
              <div>
                <b>
                  {o.label} <span className="pts">{o.met ? `+${o.points}` : `0 of ${o.points}`}</span>
                </b>
                <p>{o.rationale}</p>
                {o.met && o.atSec !== undefined ? <small>Done at {mmss(o.atSec)}</small> : null}
              </div>
            </li>
          ))}
        </ul>

        {d.hazards.length > 0 ? (
          <>
            <h3>What went wrong</h3>
            <ul className="scorelist">
              {d.hazards.map((h) => (
                <li key={h.label} className="hazard">
                  <span className="tick" aria-hidden="true">
                    !
                  </span>
                  <div>
                    <b>
                      {h.label} <span className="pts">{h.points}</span>
                    </b>
                    <p>{h.rationale}</p>
                  </div>
                </li>
              ))}
            </ul>
          </>
        ) : null}

        <h3>Worth taking away</h3>
        <ul className="teaching">
          {c.teaching.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>

        <h3>What you did</h3>
        <ol className="vplog compact">
          {session.log
            .filter((l) => l.kind !== 'event')
            .map((l, i) => (
              <li key={`${l.atSec}-${i}`} className={l.kind}>
                <span className="at">{mmss(l.atSec)}</span>
                <span>{l.text}</span>
              </li>
            ))}
        </ol>

        <footer>
          <button className="btn primary" onClick={onRestart}>
            Run it again
          </button>
          <button className="btn" onClick={onClose}>
            Look at the monitor
          </button>
          <button className="btn" onClick={onQuit}>
            Another case
          </button>
        </footer>
      </div>
    </div>
  );
}
