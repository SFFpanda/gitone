import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api, ApiError, type SharedExperiment as Shared } from '../api/client';
import { labelFor, stashPreload } from '../api/preload';
import { simulators } from '../data/simulators';
import './pages.css';
import './auth.css';

/**
 * Opens an experiment someone shared by link. No sign-in needed, and the
 * owner's account details are never part of the reply.
 */
export default function SharedExperimentPage() {
  const { shareId = '' } = useParams();
  const [exp, setExp] = useState<Shared | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .openShared(shareId)
      .then(({ experiment }) => !cancelled && setExp(experiment))
      .catch((err: unknown) => !cancelled && setError(err instanceof ApiError ? err.message : 'Could not open'));
    return () => {
      cancelled = true;
    };
  }, [shareId]);

  if (error) {
    return (
      <div className="band wrap">
        <h1>Link not found</h1>
        <p className="sub" style={{ marginTop: 10 }}>{error}</p>
        <p style={{ marginTop: 16 }}><a href="#/simulators">Browse the simulators</a></p>
      </div>
    );
  }

  if (!exp) return <div className="band wrap"><p className="mute">Loading…</p></div>;

  const sim = simulators.find((s) => s.path?.endsWith(exp.simulatorId));
  const entries = Object.entries(exp.params);

  return (
    <div>
      <header className="band surface">
        <div className="wrap">
          <p className="crumb mute">Shared by {exp.sharedBy}</p>
          <h1>{exp.title}</h1>
          <p className="sub">{sim ? `A setup for the ${sim.name} simulator.` : `Simulator: ${exp.simulatorId}`}</p>
        </div>
      </header>

      <div className="band wrap">
        {exp.notes ? <p className="sub" style={{ marginBottom: 20 }}>{exp.notes}</p> : null}

        <h2>Settings</h2>
        <div className="scroll">
          <table className="paramtable stack">
            <thead><tr><th>Parameter</th><th>Value</th></tr></thead>
            <tbody>
              {entries.map(([k, v]) => (
                <tr key={k}>
                  <td>{labelFor(k)}</td>
                  <td>{String(v)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {sim?.path ? (
          <p style={{ marginTop: 22 }}>
            <a
              className="btn primary"
              href={sim.path}
              onClick={() => stashPreload(exp.simulatorId, exp.params)}
            >
              Open this setup in the {sim.name} simulator
            </a>
          </p>
        ) : null}
      </div>
    </div>
  );
}
