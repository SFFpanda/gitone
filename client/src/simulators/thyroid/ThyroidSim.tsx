import { useEffect, useMemo, useState } from 'react';
import LiveChart, { type Series } from '../../components/LiveChart';
import ParamSlider from '../../components/ParamSlider';
import SaveExperiment from '../../components/SaveExperiment';
import { takePreload } from '../../api/preload';
import {
  FT3_RANGE,
  FT4_RANGE,
  T3_HALFLIFE,
  T4_HALFLIFE,
  TSH_HALFLIFE,
  TSH_RANGE,
  equilibrate,
  healthyAxis,
  simulateThyroid,
  summarize,
  type ThyroidParams,
  type ThyroidState,
} from '../../engine/models/thyroid';
import { presets } from './presets';
import '../pharmacokinetics/pk.css';
import './thyroid.css';

/** Where the patient's axis sat before whatever we are about to do to it. */
type StartFrom = 'healthy' | 'settled';

export default function ThyroidSim() {
  const [p, setP] = useState<ThyroidParams>(presets.find((x) => x.id === 'subclinical')!.params);
  const [presetId, setPresetId] = useState('subclinical');
  const [startFrom, setStartFrom] = useState<StartFrom>('healthy');
  const [logTsh, setLogTsh] = useState(true);

  useEffect(() => {
    const shared = takePreload('thyroid');
    if (shared) {
      setP(shared as unknown as ThyroidParams);
      setPresetId('custom');
    }
  }, []);

  const set = <K extends keyof ThyroidParams>(k: K, v: ThyroidParams[K]) => {
    setP((prev) => ({ ...prev, [k]: v }));
    setPresetId('custom');
  };

  // "Settled" means the patient has been untreated for months and we are
  // watching what the treatment does from there. That is the view that
  // shows why the blood test is booked six weeks out.
  const from: ThyroidState = useMemo(
    () => (startFrom === 'healthy' ? healthyAxis() : equilibrate({ ...p, levothyroxine: 0, antithyroid: 0 })),
    [startFrom, p],
  );

  const trace = useMemo(() => simulateThyroid(p, 180, from), [p, from]);
  const s = useMemo(() => summarize(p, from), [p, from]);

  const t = trace.map((x) => x.t);
  // TSH is in mU/L and moves over three orders of magnitude; the thyroid
  // hormones are in pmol/L and move over less than one. Sharing an axis
  // would bury whichever is smaller, so they get a chart each.
  const tshSeries = useMemo<Series[]>(
    () => [
      {
        label: logTsh ? 'TSH (log₁₀ mU/L)' : 'TSH (mU/L)',
        x: t,
        y: trace.map((x) => (logTsh ? Math.log10(Math.max(0.01, x.tsh)) : x.tsh)),
        color: 'var(--red)',
      },
    ],
    [trace, t, logTsh],
  );

  const hormoneSeries = useMemo<Series[]>(
    () => [
      { label: 'Free T4 (pmol/L)', x: t, y: trace.map((x) => x.freeT4), color: 'var(--blue)' },
      { label: 'Free T3 (pmol/L)', x: t, y: trace.map((x) => x.freeT3), color: 'var(--mute)', dashed: true },
    ],
    [trace, t],
  );

  const at = (day: number) => trace.find((x) => x.t >= day) ?? trace[trace.length - 1];

  function copyCsv() {
    const rows = [
      'day,tsh_mU_per_L,free_t4_pmol_per_L,free_t3_pmol_per_L',
      ...trace
        .filter((_, i) => i % 4 === 0)
        .map((x) => `${x.t.toFixed(2)},${x.tsh.toFixed(3)},${x.freeT4.toFixed(2)},${x.freeT3.toFixed(2)}`),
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
  const flag = (v: number, [lo, hi]: [number, number]) => (v > hi ? 'high' : v < lo ? 'low' : undefined);
  const arrow = (v: number, r: [number, number]) => (v > r[1] ? '↑' : v < r[0] ? '↓' : '');
  const level = s.diagnosis === 'euthyroid' ? 'ok' : s.diagnosis.startsWith('subclinical') || s.diagnosis === 'non-thyroidal illness' ? 'warn' : 'bad';

  return (
    <div className="sim">
      <header className="simhead band">
        <div className="wrap">
          <p className="crumb"><a href="#/simulators">← All simulators</a></p>
          <h1>The thyroid axis</h1>
          <p className="sub">
            Three hormones in a negative feedback loop, on three completely different clocks. TSH turns over in
            an hour, T3 in a day and T4 in a week — so the test the clinic measures is fast and the hormone it
            reports on is slow. That mismatch is why a thyroid blood test is booked six weeks after a dose
            change, and it is the thing a static diagram cannot show you.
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

          <h3>The gland</h3>
          <ParamSlider label="Thyroid capacity" value={p.thyroidCapacity} min={0} max={2} step={0.05} unit="×" normal={[0.8, 1.3]} hint="How much working tissue there is. Hashimoto's destroys it" onChange={(v) => set('thyroidCapacity', v)} />
          <ParamSlider label="Dietary iodine" value={p.iodine} min={0} max={2} step={0.05} unit="×" normal={[0.8, 1.5]} hint="The raw material. Without it, drive makes no difference" onChange={(v) => set('iodine', v)} />
          <ParamSlider label="TSH-receptor antibody" value={p.tshReceptorAntibody} min={0} max={2} step={0.05} normal={[0, 0.05]} hint="Graves' disease. Drives the gland and ignores the pituitary" onChange={(v) => set('tshReceptorAntibody', v)} />

          <h3>The pituitary</h3>
          <ParamSlider label="Pituitary function" value={p.pituitaryFunction} min={0} max={1.5} step={0.02} unit="×" normal={[0.8, 1.2]} hint="Near zero gives central hypothyroidism, where the TSH lies to you" onChange={(v) => set('pituitaryFunction', v)} />

          <h3>Tissues and treatment</h3>
          <ParamSlider label="T4 to T3 conversion" value={p.deiodinase} min={0} max={2} step={0.05} unit="×" normal={[0.8, 1.3]} hint="Falls in serious illness. Lowers T3 without touching T4" onChange={(v) => set('deiodinase', v)} />
          <ParamSlider label="Antithyroid drug" value={p.antithyroid} min={0} max={1} step={0.05} hint="Carbimazole. Blocks synthesis, leaves the antibody alone" onChange={(v) => set('antithyroid', v)} />
          <ParamSlider label="Levothyroxine" value={p.levothyroxine} min={0} max={300} step={12.5} unit="µg/day" hint="A full replacement dose is about 112" onChange={(v) => set('levothyroxine', v)} />

          <SaveExperiment
            simulatorId="thyroid"
            params={p as unknown as Record<string, number | string | boolean>}
            onLoad={(loaded) => {
              setP(loaded as unknown as ThyroidParams);
              setPresetId('custom');
            }}
          />
        </section>

        <section className="stage">
          <div className="statusrow">
            <div className={`level ${level}`}>
              <b>{s.tsh < 0.1 ? s.tsh.toFixed(2) : s.tsh.toFixed(1)}</b>
              <span>mU/L TSH</span>
              <em>{s.diagnosis}</em>
            </div>
            <div className="playbar">
              <button aria-pressed={startFrom === 'healthy'} onClick={() => setStartFrom('healthy')}>From healthy</button>
              <button aria-pressed={startFrom === 'settled'} onClick={() => setStartFrom('settled')}>From untreated</button>
              <button aria-pressed={logTsh} onClick={() => setLogTsh((v) => !v)}>Log TSH</button>
              <span className="spacer" />
              <button onClick={copyCsv}>Copy CSV</button>
            </div>
          </div>

          <div className="labs">
            <div>
              <span>TSH</span>
              <b className={flag(s.tsh, TSH_RANGE)}>
                {s.tsh < 0.1 ? s.tsh.toFixed(2) : s.tsh.toFixed(2)}
                <i className="flag">{arrow(s.tsh, TSH_RANGE)}</i>
              </b>
              <small>mU/L · {TSH_RANGE[0]}–{TSH_RANGE[1]}</small>
            </div>
            <div>
              <span>Free T4</span>
              <b className={flag(s.freeT4, FT4_RANGE)}>
                {s.freeT4.toFixed(1)}
                <i className="flag">{arrow(s.freeT4, FT4_RANGE)}</i>
              </b>
              <small>pmol/L · {FT4_RANGE[0]}–{FT4_RANGE[1]}</small>
            </div>
            <div>
              <span>Free T3</span>
              <b className={flag(s.freeT3, FT3_RANGE)}>
                {s.freeT3.toFixed(1)}
                <i className="flag">{arrow(s.freeT3, FT3_RANGE)}</i>
              </b>
              <small>pmol/L · {FT3_RANGE[0]}–{FT3_RANGE[1]}</small>
            </div>
            <div>
              <span>T3 : T4 ratio</span>
              <b>{s.t3t4Ratio.toFixed(2)}</b>
              <small>about 0.31 normally</small>
            </div>
          </div>

          <div className={`verdict ${level === 'bad' ? 'alert' : ''}`}>
            <h3>{s.diagnosis}</h3>
            <p>{s.reading}</p>
            {s.notes.length ? (
              <ul>
                {s.notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            ) : null}
          </div>

          <LiveChart
            series={tshSeries}
            xLabel="Days"
            yLabel={logTsh ? 'log₁₀ TSH (mU/L)' : 'TSH (mU/L)'}
            height={230}
            xMin={0}
            xMax={180}
            xTickDecimals={0}
            yMin={logTsh ? undefined : 0}
            rules={
              logTsh
                ? [
                    { at: Math.log10(TSH_RANGE[1]), label: 'upper limit 4.0' },
                    { at: Math.log10(TSH_RANGE[0]), label: 'lower limit 0.4' },
                  ]
                : [{ at: TSH_RANGE[1], label: 'upper limit 4.0' }]
            }
            caption={
              startFrom === 'settled'
                ? 'Starting from the patient as they were before treatment. Watch how far behind the TSH runs — it is still moving long after the hormone it is reporting on has settled.'
                : 'Starting from a healthy axis. TSH is the first thing to move and the last thing to finish, which is exactly why it is both the best screening test and a trap for judging a dose too early.'
            }
          />

          <LiveChart
            series={hormoneSeries}
            xLabel="Days"
            yLabel="Free hormone (pmol/L)"
            height={230}
            xMin={0}
            xMax={180}
            xTickDecimals={0}
            yMin={0}
            rules={[
              { at: FT4_RANGE[0], label: 'T4 lower limit' },
              { at: FT3_RANGE[1], label: 'T3 upper limit' },
            ]}
            caption="The hormones themselves. T4 takes about five weeks to finish arriving anywhere new, because its half-life is a week — which is the whole reason for the six-week rule."
          />

          <div className="timeline">
            {[1, 7, 21, 42, 90].map((day) => {
              const point = at(day);
              const settled = Math.abs(point.freeT4 - s.freeT4) < Math.abs(s.freeT4) * 0.05;
              return (
                <div key={day} className={day === 42 ? 'now' : undefined}>
                  <span>{day === 1 ? 'Day 1' : day === 42 ? 'Week 6' : `Week ${Math.round(day / 7)}`}</span>
                  <b>TSH {point.tsh < 0.1 ? point.tsh.toFixed(2) : point.tsh.toFixed(1)}</b>
                  <i>T4 {point.freeT4.toFixed(1)} · {settled ? 'settled' : 'still moving'}</i>
                </div>
              );
            })}
          </div>

          <div className="stats">
            {[
              ['TSH', `${s.tsh.toFixed(2)} mU/L`, `Reference ${TSH_RANGE[0]}–${TSH_RANGE[1]}. The most sensitive test there is`],
              ['Free T4', `${s.freeT4.toFixed(1)} pmol/L`, `Reference ${FT4_RANGE[0]}–${FT4_RANGE[1]}. The hormone the gland actually makes`],
              ['Free T3', `${s.freeT3.toFixed(1)} pmol/L`, `Reference ${FT3_RANGE[0]}–${FT3_RANGE[1]}. Mostly converted in the tissues`],
              ['Diagnosis', s.diagnosis, 'From the pattern across all three, never from one'],
              ['Time to settle', s.timeToSteady < 0.5 ? 'already steady' : `${s.timeToSteady.toFixed(0)} days`, 'For free T4 to come within 5% of its new level'],
              ['T4 half-life', `${T4_HALFLIFE} days`, 'Protein-bound, so it changes slowly'],
              ['T3 half-life', `${T3_HALFLIFE} day`, 'Much less bound, so it turns over far faster'],
              ['TSH half-life', `${(TSH_HALFLIFE * 24).toFixed(0)} hour`, 'Which is why TSH is the first thing to move'],
            ].map(([k, v, hint]) => (
              <div key={k}>
                <span>{k}</span>
                <b>{v}</b>
                <small>{hint}</small>
              </div>
            ))}
          </div>

          <details className="math">
            <summary>Engineer mode: the model behind this axis</summary>
            <p>
              Three compartments with first-order clearance, joined by one steep feedback. The constants are
              solved rather than chosen: the feedback curve is fitted so that a free T4 of 16 holds TSH at 1.5
              and a halving of T4 raises it about tenfold, and the gland's output is fitted so that the loop
              closes on exactly those numbers.
            </p>
            <pre>{`TSH target  = 90 · pituitary / (1 + (fT4 / 5.77)⁴)
dTSH/dt     = (target − TSH) · ln2 / ${TSH_HALFLIFE.toFixed(4)}

drive       = TSH/(TSH + 2.2) + antibody          the antibody ignores the pituitary
production  = 3.91 · capacity · iodine · drive · (1 − antithyroid)
dT4/dt      = production + 0.01503 · levothyroxine − ln2/${T4_HALFLIFE} · fT4

converted   = 1.75 · deiodinase · fT4 · ln2/${T4_HALFLIFE}          about 80% of T3
direct      = 0.352 · production · (1 + 0.6 · drive)   the rest, straight from the gland
dT3/dt      = converted + direct − ln2/${T3_HALFLIFE} · fT3

forward Euler at dt = 0.01 day (about 15 minutes)`}</pre>
            <p className="mute">
              The five-half-life rule falls straight out of the arithmetic: T4's half-life is a week, so a dose
              change takes about thirty-five days to finish arriving. The six-week blood test is not a
              convention, it is that number rounded up.
            </p>
          </details>

          <section className="learn">
            <h3>Try this</h3>
            <ol>
              <li>Load On levothyroxine and switch to “From untreated”. Look at the timeline: the T4 has essentially arrived by week three, and the TSH is still falling at week six. Check too early and you will raise a dose that was already right.</li>
              <li>Drag thyroid capacity slowly down from 1. The TSH leaves its range long before the T4 leaves its own. That gap is subclinical hypothyroidism, and it is why TSH is the screening test.</li>
              <li>Load Graves' disease, then drag pituitary function all the way to zero. Nothing happens to T4 at all — the antibody is doing the driving and the pituitary has no say. Now you can see why TSH is useless for following treatment here.</li>
              <li>Load Pituitary failure. Free T4 is frankly low and the TSH is 0.5, which on its own reads as perfectly normal. This is the one case where the screening test gives the wrong answer.</li>
              <li>Load Seriously ill patient. T3 alone is low. Then try to fix it with levothyroxine and watch TSH get suppressed while T3 barely improves, because the problem is conversion, not supply.</li>
            </ol>
          </section>
        </section>
      </div>
    </div>
  );
}
