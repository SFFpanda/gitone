import { simulators } from '../data/simulators';
import './pages.css';

const modules = [
  ['Simulators', 'Fifteen organ-system labs with live graphs, disease presets and the equations on show.'],
  ['Virtual patient', 'One patient whose systems are linked. Treat them through five clinical cases and get a scored debrief.'],
  ['Learn', 'Guided lessons, quizzes set inside the simulators, flashcards and a glossary.'],
  ['Classroom', 'Instructors create classes, set assignments and watch where the class struggles.'],
  ['Profile', 'Accounts and roles, saved experiments, progress and badges.'],
  ['Everywhere', 'Works on a phone, in dark mode, offline, and with a keyboard.'],
];

export default function Home() {
  const ready = simulators.filter((s) => s.status === 'ready');

  return (
    <div>
      <header className="hero band">
        <div className="wrap herogrid">
          <div>
            <h1>See the body change, not just a diagram of it</h1>
            <p className="lead">
              PhysioLab is a browser lab for medical and engineering students. Move a slider, and the heart,
              the neuron or the drug level responds the way the textbook equations say it should.
            </p>
            <div className="cta">
              <a className="btn primary" href="#/simulators/pharmacokinetics">Open a simulator</a>
              <a className="btn" href="#/patient">Take a patient case</a>
              <a className="btn" href="#/simulators">See all 15</a>
            </div>
            <dl className="figs">
              <div><dt>15</dt><dd>simulators</dd></div>
              <div><dt>5</dt><dd>patient cases</dd></div>
              <div><dt>{ready.length}</dt><dd>built so far</dd></div>
            </dl>
          </div>

          <figure className="heart" aria-hidden="true">
            <svg viewBox="0 0 320 260" width="100%">
              <defs>
                <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="var(--red)" stopOpacity="0.22" />
                  <stop offset="1" stopColor="var(--red)" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d="M0 150 H40 L52 150 58 120 68 180 78 150 92 150 H120 L132 150 138 118 148 182 158 150 172 150 H200 L212 150 218 120 228 180 238 150 252 150 H320"
                fill="none" stroke="var(--red)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
              <path d="M0 150 H40 L52 150 58 120 68 180 78 150 92 150 H120 L132 150 138 118 148 182 158 150 172 150 H200 L212 150 218 120 228 180 238 150 252 150 H320 V260 H0 Z" fill="url(#g)" />
              <path d="M20 220 C60 196 110 206 150 222 S250 240 300 214" fill="none" stroke="var(--blue)" strokeWidth="2" strokeDasharray="5 5" />
              <text x="20" y="40" fontFamily="var(--display)" fontSize="15" fill="var(--mute)">ECG · lead II</text>
              <text x="20" y="248" fontFamily="var(--display)" fontSize="15" fill="var(--blue)">drug level</text>
            </svg>
          </figure>
        </div>
      </header>

      <section className="band wrap">
        <h2>Six modules, one platform</h2>
        <div className="cards mods">
          {modules.map(([t, b]) => (
            <div className="card" key={t}><h3>{t}</h3><p>{b}</p></div>
          ))}
        </div>
      </section>

      <section className="band surface">
        <div className="wrap">
          <h2>Ready to try now</h2>
          <div className="cards">
            {ready.map((s) => (
              <a className="card ready" key={s.id} href={s.path}>
                <h3>{s.name}</h3>
                <p>{s.blurb}</p>
                <footer><span className="model">{s.model}</span><span className="tag ready">Open</span></footer>
              </a>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
