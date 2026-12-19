import { useEffect, useState } from 'react';
import { api, ApiError, type Experiment } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import './save.css';

interface Props {
  simulatorId: string;
  /** The current slider values to store. */
  params: Record<string, number | string | boolean>;
  /** Called when the user loads a saved setup. */
  onLoad: (params: Record<string, number | string | boolean>) => void;
}

/**
 * Save, reload, share and delete setups for one simulator.
 * Shown on every simulator page; invites signing in when signed out.
 */
export default function SaveExperiment({ simulatorId, params, onLoad }: Props) {
  const { user } = useAuth();
  const [saved, setSaved] = useState<Experiment[]>([]);
  const [title, setTitle] = useState('');
  const [status, setStatus] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!user || !open) return;
    let cancelled = false;
    api
      .listExperiments(simulatorId)
      .then(({ experiments }) => {
        if (!cancelled) setSaved(experiments);
      })
      .catch((err: unknown) => {
        if (!cancelled) setStatus({ kind: 'bad', text: err instanceof ApiError ? err.message : 'Could not load' });
      });
    return () => {
      cancelled = true;
    };
  }, [user, simulatorId, open]);

  if (!user) {
    return (
      <section className="savebox signedout">
        <p>
          <a href="#/signin">Sign in</a> to save this setup, reload it later and share it by link.
        </p>
      </section>
    );
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    setStatus(null);
    try {
      const { experiment } = await api.saveExperiment({ simulatorId, title: title.trim(), params });
      setSaved((prev) => [experiment, ...prev]);
      setTitle('');
      setStatus({ kind: 'ok', text: 'Saved.' });
    } catch (err) {
      setStatus({ kind: 'bad', text: err instanceof ApiError ? err.message : 'Could not save' });
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: number) {
    try {
      await api.deleteExperiment(id);
      setSaved((prev) => prev.filter((x) => x.id !== id));
    } catch (err) {
      setStatus({ kind: 'bad', text: err instanceof ApiError ? err.message : 'Could not delete' });
    }
  }

  async function toggleShare(exp: Experiment) {
    try {
      const { shareId } = await api.setShared(exp.id, !exp.shareId);
      setSaved((prev) => prev.map((x) => (x.id === exp.id ? { ...x, shareId } : x)));
      if (shareId) {
        const link = `${location.origin}${location.pathname}#/shared/${shareId}`;
        navigator.clipboard?.writeText(link).catch(() => {});
        setStatus({ kind: 'ok', text: 'Share link copied to the clipboard.' });
      } else {
        setStatus({ kind: 'ok', text: 'Sharing turned off.' });
      }
    } catch (err) {
      setStatus({ kind: 'bad', text: err instanceof ApiError ? err.message : 'Could not change sharing' });
    }
  }

  return (
    <section className="savebox">
      <button className="savetoggle" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {open ? '▾' : '▸'} My saved setups {saved.length ? `(${saved.length})` : ''}
      </button>

      {open ? (
        <div className="savebody">
          <form onSubmit={save}>
            <label htmlFor="exp-title">Save the current settings as</label>
            <div className="saverow">
              <input
                id="exp-title"
                type="text"
                value={title}
                placeholder="e.g. Kidney impairment, reduced dose"
                maxLength={120}
                onChange={(e) => setTitle(e.target.value)}
              />
              <button className="primary" type="submit" disabled={busy || !title.trim()}>
                Save
              </button>
            </div>
          </form>

          {status ? (
            <p className={status.kind === 'ok' ? 'formnote' : 'formerror'} role="status">{status.text}</p>
          ) : null}

          {saved.length === 0 ? (
            <p className="mute empty">Nothing saved for this simulator yet.</p>
          ) : (
            <ul className="savelist">
              {saved.map((exp) => (
                <li key={exp.id}>
                  <div>
                    <b>{exp.title}</b>
                    <small>{new Date(exp.updatedAt + 'Z').toLocaleString()}</small>
                  </div>
                  <div className="saveactions">
                    <button onClick={() => onLoad(exp.params)}>Load</button>
                    <button aria-pressed={!!exp.shareId} onClick={() => toggleShare(exp)}>
                      {exp.shareId ? 'Shared' : 'Share'}
                    </button>
                    <button onClick={() => remove(exp.id)} aria-label={`Delete ${exp.title}`}>Delete</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </section>
  );
}
