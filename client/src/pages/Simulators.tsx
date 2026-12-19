import { simulators } from '../data/simulators';
import './pages.css';

export default function Simulators() {
  const systems = [...new Set(simulators.map((s) => s.system))];
  const ready = simulators.filter((s) => s.status === 'ready').length;

  return (
    <div>
      <header className="band surface">
        <div className="wrap">
          <h1>Simulators</h1>
          <p className="sub">
            Fifteen organ-system labs. Each has sliders, live graphs, normal and disease presets, and an
            engineer mode that shows the equations. {ready} of {simulators.length} built so far.
          </p>
        </div>
      </header>

      <div className="band wrap">
        <section className="group">
          <h2>Put them together</h2>
          <div className="cards">
            <a className="card ready feature" href="#/patient">
              <h3>Virtual patient</h3>
              <p>
                One patient whose heart, lungs, kidneys and metabolism are wired to each other, in five timed
                clinical cases with a bedside monitor, a treatment panel and a scored debrief.
              </p>
              <footer>
                <span className="model">Coupled whole-body model</span>
                <span className="tag ready">Open</span>
              </footer>
            </a>
          </div>
        </section>

        {systems.map((sys) => (
          <section key={sys} className="group">
            <h2>{sys}</h2>
            <div className="cards">
              {simulators.filter((s) => s.system === sys).map((s) => {
                const inner = (
                  <>
                    <h3>{s.name}</h3>
                    <p>{s.blurb}</p>
                    <footer>
                      <span className="model">{s.model}</span>
                      <span className={`tag ${s.status}`}>{s.status === 'ready' ? 'Open' : 'Planned'}</span>
                    </footer>
                  </>
                );
                return s.path ? (
                  <a key={s.id} className="card ready" href={s.path}>{inner}</a>
                ) : (
                  <div key={s.id} className="card">{inner}</div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
