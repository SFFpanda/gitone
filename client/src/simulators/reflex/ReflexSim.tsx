import { useEffect, useMemo, useState } from 'react';
import LiveChart, { type Series } from '../../components/LiveChart';
import ParamSlider from '../../components/ParamSlider';
import SaveExperiment from '../../components/SaveExperiment';
import { takePreload } from '../../api/preload';
import {
  AFFERENT_LENGTH,
  AFFERENT_VELOCITY,
  CONTRACTION_DELAY,
  EFFERENT_VELOCITY,
  SYNAPTIC_DELAY,
  summarize,
  traceReflex,
  twitchCurve,
  type ReflexParams,
} from '../../engine/models/reflex';
import { presets } from './presets';
import '../pharmacokinetics/pk.css';
import './reflex.css';

const GRADES = [
  { grade: 0, label: 'absent' },
  { grade: 1, label: 'reduced' },
  { grade: 2, label: 'normal' },
  { grade: 3, label: 'brisk' },
  { grade: 4, label: 'clonus' },
];

export default function ReflexSim() {
  const [p, setP] = useState<ReflexParams>(presets.find((x) => x.id === 'umn')!.params);
  const [presetId, setPresetId] = useState('umn');

  useEffect(() => {
    const shared = takePreload('reflex');
    if (shared) {
      setP(shared as unknown as ReflexParams);
      setPresetId('custom');
    }
  }, []);

  const set = <K extends keyof ReflexParams>(k: K, v: ReflexParams[K]) => {
    setP((prev) => ({ ...prev, [k]: v }));
    setPresetId('custom');
  };

  const stations = useMemo(() => traceReflex(p), [p]);
  const curve = useMemo(() => twitchCurve(p), [p]);
  const s = useMemo(() => summarize(p), [p]);

  const series = useMemo<Series[]>(
    () => [{ label: 'Twitch', x: curve.t, y: curve.force, color: 'var(--red)' }],
    [curve],
  );

  // Where the signal died, if it did: everything after that station is
  // drawn greyed out, because nothing reached it.
  const deadFrom = stations.findIndex((x) => x.blocked);

  function copyCsv() {
    const rows = [
      'time_ms,twitch',
      ...curve.t.map((t, i) => `${t.toFixed(1)},${curve.force[i].toFixed(4)}`),
    ];
    navigator.clipboard?.writeText(rows.join('\n')).catch(() => {});
  }

  function applyPreset(id: string) {
    const preset = presets.find((x) => x.id === id);
    if (!preset) return;
    setPresetId(id);
    setP(preset.params);
  }

  const note = presets.find((x) => x.id === presetId)?.note;
  const level = s.grade === 2 ? 'ok' : s.grade === 0 || s.grade === 4 ? 'bad' : 'warn';

  return (
    <div className="sim">
      <header className="simhead band">
        <div className="wrap">
          <p className="crumb"><a href="#/simulators">← All simulators</a></p>
          <h1>The reflex arc</h1>
          <p className="sub">
            Tap the tendon and the muscle that was stretched contracts, about 25 milliseconds later, having
            crossed exactly one synapse. The useful part is not that it works but how it fails: break the arc
            anywhere and the reflex vanishes, take away the brain's inhibition of it and the reflex is
            exaggerated instead. Absent and brisk point in opposite directions along the nervous system, and
            that one distinction localises more lesions at the bedside than any scanner.
          </p>
        </div>
      </header>

      <div className="wrap simbody">
        <section className="panel">
          <h3>Patient</h3>
          <div className="segmented">
            {presets.map((x) => (
              <button key={x.id} aria-pressed={presetId === x.id} onClick={() => applyPreset(x.id)}>
                {x.name}
              </button>
            ))}
          </div>
          <p className="note">{note ?? 'Custom settings.'}</p>

          <h3>The examination</h3>
          <ParamSlider label="Tap strength" value={p.tapStrength} min={0} max={1} step={0.05} normal={[0.6, 0.9]} hint="A weak tap is the commonest reason a normal reflex is written down as reduced" onChange={(v) => set('tapStrength', v)} />
          <label className="check">
            <input type="checkbox" checked={p.jendrassik} onChange={(e) => set('jendrassik', e.target.checked)} />
            <span>Jendrassik manoeuvre — teeth clenched, hands pulling apart</span>
          </label>

          <h3>Along the arc</h3>
          <ParamSlider label="Spindle sensitivity" value={p.spindleSensitivity} min={0} max={2} step={0.05} unit="×" normal={[0.8, 1.2]} hint="Set by gamma motor drive. Zero and the tap is never detected" onChange={(v) => set('spindleSensitivity', v)} />
          <ParamSlider label="Sensory conduction" value={p.afferentConduction} min={0} max={1.2} step={0.02} unit="×" normal={[0.85, 1.1]} hint="Demyelination slows it; axon loss blocks it entirely" onChange={(v) => set('afferentConduction', v)} />
          <ParamSlider label="Motor neuron pool" value={p.motorNeuronPool} min={0} max={1.5} step={0.02} unit="×" normal={[0.85, 1.15]} hint="Polio and motor neuron disease take the cells themselves" onChange={(v) => set('motorNeuronPool', v)} />
          <ParamSlider label="Motor conduction" value={p.efferentConduction} min={0} max={1.2} step={0.02} unit="×" normal={[0.85, 1.1]} hint="The way back out to the muscle" onChange={(v) => set('efferentConduction', v)} />
          <ParamSlider label="Muscle" value={p.muscle} min={0} max={1.5} step={0.02} unit="×" normal={[0.85, 1.15]} hint="The junction and the fibres. A myopathy damps the reflex too" onChange={(v) => set('muscle', v)} />

          <h3>From above</h3>
          <ParamSlider label="Descending inhibition" value={p.descendingInhibition} min={0} max={1.5} step={0.02} unit="×" normal={[0.85, 1.15]} hint="The brain holding the cord back. A stroke removes it and the reflex is released" onChange={(v) => set('descendingInhibition', v)} />

          <SaveExperiment
            simulatorId="reflex"
            params={p as unknown as Record<string, number | string | boolean>}
            onLoad={(loaded) => {
              setP(loaded as unknown as ReflexParams);
              setPresetId('custom');
            }}
          />
        </section>

        <section className="stage">
          <div className="statusrow">
            <div className={`level ${level}`}>
              <b>{s.grade}{s.grade === 4 ? '+' : ''}</b>
              <span>of 4</span>
              <em>{s.gradeLabel}</em>
            </div>
            <div className="playbar">
              <span className="spacer" />
              <button onClick={copyCsv}>Copy CSV</button>
            </div>
          </div>

          <div className={`verdict ${level === 'bad' ? 'alert' : ''}`}>
            <h3>{s.gradeLabel}</h3>
            <p>{s.reading}</p>
            {s.localises ? <p><b>Localises:</b> {s.localises}</p> : null}
          </div>

          <div className="gradebar">
            {GRADES.map((g) => (
              <div key={g.grade} className={g.grade === s.grade ? 'on' : undefined}>
                {g.grade}{g.grade === 4 ? '+' : ''} · {g.label}
              </div>
            ))}
          </div>
          <p className="gradecap">
            The scale a neurologist writes in the notes. Two is normal; both ends are abnormal, and they mean
            opposite things about where the lesion is.
          </p>

          <div className="arc">
            {stations.map((x, i) => (
              <div
                key={x.name}
                className={x.blocked ? 'blocked' : deadFrom >= 0 && i > deadFrom ? 'silent' : undefined}
              >
                <span className="num">{i + 1}</span>
                <span className="what">
                  <b>{x.name}</b>
                  <small>{x.what}</small>
                </span>
                <span className="when">
                  <b>{x.blocked ? 'blocked' : `${(x.signal * 100).toFixed(0)}%`}</b>
                  <small>{deadFrom >= 0 && i > deadFrom ? 'never reached' : `${x.arrivesAt.toFixed(1)} ms`}</small>
                </span>
              </div>
            ))}
          </div>

          <LiveChart
            series={series}
            xLabel="Time after the tap (ms)"
            yLabel="Twitch"
            height={240}
            xMin={0}
            xMax={300}
            xTickDecimals={0}
            yMin={0}
            marker={Number.isNaN(s.latency) ? undefined : s.latency}
            caption={
              Number.isNaN(s.latency)
                ? 'Flat, because nothing got through. The pathway above says where it stopped.'
                : 'The marker is the latency — the dead time while the signal is travelling. A reflex that runs on past one twitch is clonus.'
            }
          />

          <div className="stats">
            {[
              ['Latency', Number.isNaN(s.latency) ? 'no response' : `${s.latency.toFixed(1)} ms`, 'Tap to twitch. About 25 ms for a normal knee'],
              ['Amplitude', `${(s.amplitude * 100).toFixed(0)}%`, 'Size of the twitch against a normal reflex'],
              ['Grade', `${s.grade}${s.grade === 4 ? '+' : ''} — ${s.gradeLabel}`, 'The 0 to 4+ scale'],
              ['Clonus', s.clonus ? 'present' : 'absent', 'The reflex re-triggering itself, with nothing damping it'],
              ['Lesion at', s.lesionAt ?? 'nowhere', 'Which station the signal died at, if it did'],
              ['Sensory leg', `${((AFFERENT_LENGTH / AFFERENT_VELOCITY) * 1000).toFixed(1)} ms`, `${AFFERENT_LENGTH * 100} cm at ${AFFERENT_VELOCITY} m/s — the fastest nerve in the body`],
              ['Synapse', `${SYNAPTIC_DELAY} ms`, 'Exactly one. That is what makes this reflex monosynaptic'],
              ['Muscle delay', `${CONTRACTION_DELAY} ms`, 'From the fibre firing to the leg actually moving'],
            ].map(([k, v, hint]) => (
              <div key={k}>
                <span>{k}</span>
                <b>{v}</b>
                <small>{hint}</small>
              </div>
            ))}
          </div>

          <details className="math">
            <summary>Engineer mode: the model behind this arc</summary>
            <p>
              The latency is arithmetic, not a fitted number: two conduction distances over two conduction
              velocities, plus one synaptic delay and the time the muscle takes to start moving. The amplitude
              is a product along the chain, and any factor at zero kills everything downstream — which is what
              makes the reflex localise.
            </p>
            <pre>{`latency  = ${AFFERENT_LENGTH}/(${AFFERENT_VELOCITY}·afferent) · 1000
         + ${SYNAPTIC_DELAY}
         + ${AFFERENT_LENGTH}/(${EFFERENT_VELOCITY}·efferent) · 1000
         + ${CONTRACTION_DELAY}
         ≈ 25 ms in a normal adult knee

signal   = tap · spindle · afferent · pool · efferent · muscle · release
release  = 1 + 1.9 · (1 − descendingInhibition)
           reinforcement multiplies the signal by 1.5

twitch(t) = signal · (1 − e^(−(t−latency)/12)) · e^(−(t−latency)/55)
clonus when the released reflex re-triggers before the twitch decays`}</pre>
            <p className="mute">
              What this leaves out: one spindle, one motor neuron and one muscle stand in for populations of
              each, and clonus is imposed as a repeat rather than emerging from a real loop. The latency
              arithmetic is sound; the amplitude is a teaching scale, not a millivolt reading.
            </p>
          </details>

          <section className="learn">
            <h3>Try this</h3>
            <ol>
              <li>Load Normal, then Stroke. Nothing along the arc has changed — only the inhibition from above — and the reflex is bigger. A brisk reflex is not damage to the arc, it is the arc with nothing holding it back.</li>
              <li>Load Peripheral neuropathy and read the pathway. The reflex is absent and the diagram names the station it died at. Now break the motor side instead: same absent reflex, different station. That is what examining reflexes is for.</li>
              <li>Load Demyelination. The reflex is still there and the latency has nearly doubled. Speed and size are separate findings, and a nerve conduction study measures the first.</li>
              <li>Compare Anterior horn cell loss with Myopathy. Both read as reduced and the test cannot tell them apart — the honest limit of a reflex hammer.</li>
              <li>Load Tapped too gently, then Gentle tap, reinforced. Same patient, same hammer, and the grade moves from reduced to normal. Reinforcement comes before you write “absent” in the notes.</li>
              <li>With Partial cord lesion loaded, drag descending inhibition slowly to zero and watch the moment clonus starts. It appears all at once, which is what a threshold in a feedback loop looks like.</li>
            </ol>
          </section>
        </section>
      </div>
    </div>
  );
}
