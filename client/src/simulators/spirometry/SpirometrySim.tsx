import { useEffect, useMemo, useState } from 'react';
import LiveChart, { type Series } from '../../components/LiveChart';
import ParamSlider from '../../components/ParamSlider';
import SaveExperiment from '../../components/SaveExperiment';
import { takePreload } from '../../api/preload';
import {
  BASE_RESISTANCE,
  MAX_RECOIL_PRESSURE,
  PREDICTED,
  simulateSpirometry,
  summarize,
  type SpirometryParams,
} from '../../engine/models/spirometry';
import { presets, standard } from './presets';
import '../pharmacokinetics/pk.css';
import './spiro.css';

export default function SpirometrySim() {
  const [p, setP] = useState<SpirometryParams>(standard);
  const [presetId, setPresetId] = useState('normal');
  const [compare, setCompare] = useState(true);
  const [showTime, setShowTime] = useState(false);

  useEffect(() => {
    const shared = takePreload('spirometry');
    if (shared) {
      setP(shared as unknown as SpirometryParams);
      setPresetId('custom');
    }
  }, []);

  const set = <K extends keyof SpirometryParams>(k: K, v: SpirometryParams[K]) => {
    setP((prev) => ({ ...prev, [k]: v }));
    setPresetId('custom');
  };

  const run = useMemo(() => simulateSpirometry(p), [p]);
  const reference = useMemo(() => simulateSpirometry(standard), []);
  const s = useMemo(() => summarize(p), [p]);

  const loopSeries: Series[] = [{ label: 'This patient', x: run.volume, y: run.flow, color: 'var(--red)' }];
  if (compare) {
    loopSeries.push({ label: 'Healthy adult', x: reference.volume, y: reference.flow, color: 'var(--blue)', dashed: true });
  }

  // The volume–time trace: the same breath, plotted the way the machine
  // prints it, which is where FEV1 is actually read off.
  const timeSeries: Series[] = useMemo(() => {
    const n = 601;
    const t = run.time.slice(0, n);
    const v = run.volume.slice(0, n);
    const out: Series[] = [{ label: 'This patient', x: t, y: v, color: 'var(--red)' }];
    if (compare) {
      out.push({
        label: 'Healthy adult',
        x: reference.time.slice(0, n),
        y: reference.volume.slice(0, n),
        color: 'var(--blue)',
        dashed: true,
      });
    }
    return out;
  }, [run, reference, compare]);

  function copyCsv() {
    const rows = [
      'volume_L,flow_L_per_s,time_s',
      ...run.volume.map((v, i) => `${v.toFixed(4)},${run.flow[i].toFixed(4)},${run.time[i].toFixed(4)}`),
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
  const ratioClass = s.ratio < 0.6 ? 'bad' : s.ratio < 0.7 ? 'warn' : 'ok';
  const pct = (x: number) => `${x.toFixed(0)}%`;

  return (
    <div className="sim">
      <header className="simhead band">
        <div className="wrap">
          <p className="crumb"><a href="#/simulators">← All simulators</a></p>
          <h1>Spirometry and the flow–volume loop</h1>
          <p className="sub">
            A chest can fail in two completely different ways: it can hold too little, or it can empty too
            slowly. On a flow–volume loop those two look nothing like each other. Build a lung here — set its
            size, the width of its airways and how stiff it is — and read the loop it produces.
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

          <h3>Lung size</h3>
          <ParamSlider label="Total lung capacity" value={p.tlc} min={2.5} max={8} step={0.1} unit="L" normal={[5, 7]} hint="How much the chest holds when completely full" onChange={(v) => set('tlc', v)} />
          <ParamSlider label="Residual volume" value={p.rv} min={0.5} max={4.5} step={0.1} unit="L" normal={[1, 2]} hint="What is left after a full breath out. Rises when air is trapped" onChange={(v) => set('rv', v)} />

          <h3>Airways</h3>
          <ParamSlider label="Airway resistance" value={p.airwayResistance} min={0.5} max={5} step={0.1} unit="×" normal={[0.8, 1.2]} hint="How narrow the tubes are. Asthma and COPD raise it" onChange={(v) => set('airwayResistance', v)} />
          <ParamSlider label="Collapsibility" value={p.collapsibility} min={0} max={1} step={0.05} normal={[0.15, 0.35]} hint="How much the airways shut as the lung empties. This is what scoops the curve" onChange={(v) => set('collapsibility', v)} />
          <ParamSlider label="Upper airway narrowing" value={p.upperAirway} min={1} max={5} step={0.1} unit="×" normal={[1, 1.2]} hint="Trachea or larynx. Flattens both limbs against a ceiling" onChange={(v) => set('upperAirway', v)} />

          <h3>Tissue and effort</h3>
          <ParamSlider label="Elastic recoil" value={p.recoil} min={0.2} max={3} step={0.1} unit="×" normal={[0.8, 1.2]} hint="Emphysema destroys it; fibrosis increases it" onChange={(v) => set('recoil', v)} />
          <ParamSlider label="Effort" value={p.effort} min={0.3} max={1} step={0.05} hint="How hard the patient blows. Affects the peak much more than FEV1" onChange={(v) => set('effort', v)} />

          <SaveExperiment
            simulatorId="spirometry"
            params={p as unknown as Record<string, number | string | boolean>}
            onLoad={(loaded) => {
              setP(loaded as unknown as SpirometryParams);
              setPresetId('custom');
            }}
          />
        </section>

        <section className="stage">
          <div className="statusrow">
            <div className={`level ${ratioClass}`}>
              <b>{s.ratio.toFixed(2)}</b>
              <span>FEV₁/FVC</span>
              <em>{s.pattern} · FEV₁ {s.fev1.toFixed(2)} L</em>
            </div>
            <div className="playbar">
              <button aria-pressed={compare} onClick={() => setCompare((v) => !v)}>Compare</button>
              <button aria-pressed={showTime} onClick={() => setShowTime((v) => !v)}>Volume–time</button>
              <span className="spacer" />
              <button onClick={copyCsv}>Copy CSV</button>
            </div>
          </div>

          <div className={`pattern ${s.pattern.replace(/ /g, '-')}`}>
            <h3>{s.pattern}</h3>
            <p>{s.reading}</p>
            <div className="predicted">
              {[
                ['FVC', s.percentPredicted.fvc],
                ['FEV₁', s.percentPredicted.fev1],
                ['PEF', s.percentPredicted.pef],
                ['TLC', s.percentPredicted.tlc],
              ].map(([k, v]) => (
                <div key={k as string}>
                  <span>{k} % predicted</span>
                  <b className={(v as number) < 80 ? 'low' : undefined}>{pct(v as number)}</b>
                </div>
              ))}
            </div>
          </div>

          <LiveChart
            series={loopSeries}
            xLabel="Volume exhaled from full (L)"
            yLabel="Flow (L/s)"
            height={340}
            xMin={0}
            xMax={7}
            yMin={-9}
            yMax={12}
            rules={[{ at: 0, label: 'no flow' }]}
            caption="Above the line is breathing out, below it is breathing in. Read the shape before any number: a healthy loop falls in a straight line, obstruction scoops it inward, restriction shrinks it without changing its shape, and a narrowed trachea flattens both limbs into a box."
          />

          {showTime ? (
            <LiveChart
              series={timeSeries}
              xLabel="Time (s)"
              yLabel="Volume exhaled (L)"
              height={240}
              yMin={0}
              rules={[{ at: s.fev1, label: `FEV₁ ${s.fev1.toFixed(2)} L` }]}
              caption="The same breath as the machine prints it. FEV₁ is simply where this curve has got to after one second; FVC is where it finally flattens out."
            />
          ) : null}

          <div className="stats">
            {[
              ['FVC', `${s.fvc.toFixed(2)} L`, `Forced vital capacity. Predicted ${PREDICTED.fvc} L for a healthy adult`],
              ['FEV₁', `${s.fev1.toFixed(2)} L`, `Blown out in the first second. Predicted ${PREDICTED.fev1} L`],
              ['FEV₁/FVC', s.ratio.toFixed(2), 'Under 0.70 defines obstruction. This is the first number to read'],
              ['Peak flow', `${s.pef.toFixed(1)} L/s`, `${(s.pef * 60).toFixed(0)} L/min, which is what a peak flow meter shows`],
              ['FEF 25–75', `${s.fef2575.toFixed(2)} L/s`, 'Mean flow over the middle half. Falls first in small-airway disease'],
              ['Peak inspiratory flow', `${s.pif.toFixed(1)} L/s`, 'Flattened only when the narrowing is above the chest'],
              ['Residual volume', `${s.rv.toFixed(2)} L`, 'Air that cannot be blown out at all'],
              ['RV/TLC', s.rvRatio.toFixed(2), 'Over about 0.35 means air is being trapped'],
            ].map(([k, v, hint]) => (
              <div key={k}>
                <span>{k}</span>
                <b>{v}</b>
                <small>{hint}</small>
              </div>
            ))}
          </div>

          <details className="math">
            <summary>Engineer mode: the model behind this loop</summary>
            <p>
              The expiratory limb is not drawn — it is computed. Past the first quarter of the breath, flow
              stops depending on effort and is simply the elastic recoil pressure divided by the resistance of
              the airways upstream of the point where they collapse. Both of those change as the lung empties,
              and the ratio between those two changes is what gives each disease its shape.
            </p>
            <pre>{`let  f = (V − RV) / (TLC − RV)          how full the lung still is, 0 to 1

P(f) = ${MAX_RECOIL_PRESSURE} · recoil · f                  elastic recoil, cmH₂O
R(f) = ${BASE_RESISTANCE} · resistance · (1 + 4·collapse·(1−f)²)   airway resistance

V̇(f) = P(f) / R(f),  capped at 11 / upperAirway

FEV₁ comes from integrating  dV/dt = −V̇(V)  for one second:
  t = ∫ dV / V̇(V)         600 steps from TLC down to RV`}</pre>
            <p className="mute">
              The effort slider only touches the first quarter of the breath, which is why it moves the peak
              and barely moves FEV₁. That is not a modelling convenience — it is the real reason spirometry is
              reproducible even though patients vary in how hard they try.
            </p>
          </details>

          <section className="learn">
            <h3>Try this</h3>
            <ol>
              <li>Load Asthma, then load Asthma after salbutamol. FEV₁ rises by well over 12%: that is reversibility, and it is what makes the diagnosis.</li>
              <li>Compare COPD with Fibrosis. Both patients are breathless, both have a low FVC, and the loops are opposite. Then look at the ratio: it is the number that separates them.</li>
              <li>Build emphysema by hand. Set resistance to 2 and collapsibility to 0.2, note the ratio, then drag collapsibility up to 0.9 without touching anything else. Same calibre of airway, far worse breath — because the airways are now shutting as the lung empties.</li>
              <li>Load Poor effort and watch the peak collapse while FEV₁ hardly moves. Most of the breath is effort-independent, which is why a technician coaches for the peak and trusts the rest.</li>
              <li>Load Tracheal stenosis. The ratio is nearly normal and the volumes are untouched, so every number looks survivable — and the box-shaped loop is the only thing that tells you the airway is closing.</li>
            </ol>
          </section>
        </section>
      </div>
    </div>
  );
}
