import { useEffect, useState } from 'react';
import { api, ApiError, type Experiment } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { simulators } from '../data/simulators';
import './pages.css';
import './auth.css';

export default function Dashboard() {
  const { user, loading } = useAuth();
  const [saved, setSaved] = useState<Experiment[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [overview, setOverview] = useState<{ users: Record<string, number>; experiments: number } | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    api
      .listExperiments()
      .then(({ experiments }) => !cancelled && setSaved(experiments))
      .catch((err: unknown) => !cancelled && setError(err instanceof ApiError ? err.message : 'Could not load'));

    if (user.role !== 'student') {
      api.classroomOverview().then((o) => !cancelled && setOverview(o)).catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [user]);

  if (loading) return <div className="band wrap"><p className="mute">Loading…</p></div>;

  if (!user) {
    return (
      <div className="band wrap">
        <h1>Your dashboard</h1>
        <p className="sub" style={{ marginTop: 12 }}>
          <a href="#/signin">Sign in</a> or <a href="#/signup">create an account</a> to save simulator setups and
          track your progress.
        </p>
      </div>
    );
  }

  const byId = new Map(simulators.map((s) => [s.id, s]));
  const pathFor = (simulatorId: string) =>
    simulators.find((s) => s.path?.endsWith(simulatorId))?.path ?? `#/simulators/${simulatorId}`;

  return (
    <div>
      <header className="band surface">
        <div className="wrap">
          <h1>Hello, {user.name.split(' ')[0]}</h1>
          <p className="sub">
            Signed in as {user.email} · <span className="rolechip">{user.role}</span>
          </p>
        </div>
      </header>

      <div className="band wrap">
        {error ? <p className="formerror">{error}</p> : null}

        {overview ? (
          <section className="group">
            <h2>Class at a glance</h2>
            <div className="dashstats">
              <div><span>Students</span><b>{overview.users.student ?? 0}</b><small>Registered on this server</small></div>
              <div><span>Instructors</span><b>{overview.users.instructor ?? 0}</b><small>Including you</small></div>
              <div><span>Saved experiments</span><b>{overview.experiments}</b><small>Across everyone</small></div>
            </div>
            <p className="sub" style={{ marginTop: 12, fontSize: 14 }}>
              Assignments and per-student progress arrive with the classroom module.
            </p>
          </section>
        ) : null}

        <section className="group">
          <h2>Saved experiments</h2>
          {saved === null ? (
            <p className="mute">Loading…</p>
          ) : saved.length === 0 ? (
            <p className="sub">
              Nothing saved yet. Open a simulator, set it up the way you want, then use “My saved setups” to keep it.
            </p>
          ) : (
            <div className="cards">
              {saved.map((exp) => {
                const sim = byId.get(exp.simulatorId) ?? [...byId.values()].find((s) => s.path?.endsWith(exp.simulatorId));
                return (
                  <a className="card ready" key={exp.id} href={pathFor(exp.simulatorId)}>
                    <h3>{exp.title}</h3>
                    <p>{sim?.name ?? exp.simulatorId}</p>
                    <footer>
                      <span className="model">{new Date(exp.updatedAt + 'Z').toLocaleDateString()}</span>
                      {exp.shareId ? <span className="tag ready">Shared</span> : null}
                    </footer>
                  </a>
                );
              })}
            </div>
          )}
        </section>

        <section className="group">
          <h2>Pick up where you left off</h2>
          <div className="cards">
            {simulators.filter((s) => s.status === 'ready').map((s) => (
              <a className="card ready" key={s.id} href={s.path}>
                <h3>{s.name}</h3>
                <p>{s.blurb}</p>
                <footer><span className="model">{s.model}</span><span className="tag ready">Open</span></footer>
              </a>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
