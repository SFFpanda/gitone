import { useEffect, useMemo, useState } from 'react';
import LiveChart, { type Series } from '../../components/LiveChart';
import ParamSlider from '../../components/ParamSlider';
import SaveExperiment from '../../components/SaveExperiment';
import { takePreload } from '../../api/preload';
import {
  PLASMA_VISCOSITY,
  TURBULENT_THRESHOLD,
  poiseuilleFlow,
  simulateFlow,
  summarize,
  viscosityOf,
  type FlowParams,
} from '../../engine/models/bloodFlow';
import { presets, standard } from './presets';
import '../pharmacokinetics/pk.css';
import './flow.css';

export default function BloodFlowSim() {
  const [p, setP] = useState<FlowParams>(standard);
  const [presetId, setPresetId] = useState('artery');
  const [logScale, setLogScale] = useState(false);

  useEffect(() => {
    const shared = takePreload('blood-flow');
    if (shared) {
      setP(shared as unknown as FlowParams);
      setPresetId('custom');
    }
  }, []);

  const set = <K extends keyof FlowParams>(k: K, v: FlowParams[K]) => {
    setP((prev) => ({ ...prev, [k]: v }));
    setPresetId('custom');
  };

  const curve = useMemo(() => simulateFlow(p), [p]);
  const s = useMemo(() => summarize(p), [p]);

  // Viscosity against haematocrit, so the second lever has a picture too.
  const viscosityCurve = useMemo(() => {
    const hct: number[] = [];
    const mu: number[] = [];
    for (let h = 0; h <= 70; h++) {
      hct.push(h);
      mu.push(viscosityOf(h));
    }
    return { hct, mu };
  }, []);

  const flowSeries: Series[] = [
    {
      label: 'Flow',
      x: curve.radius,
      y: logScale ? curve.flow.map((f) => Math.log10(Math.max(0.01, f))) : curve.flow,
      color: 'var(--red)',
    },
  ];

  function copyCsv() {
    const rows = [
      'radius_mm,flow_mL_per_min',
      ...curve.radius.map((r, i) => `${r.toFixed(3)},${curve.flow[i].toFixed(4)}`),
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
  const flowClass = s.turbulent ? 'bad' : s.flow < 20 ? 'warn' : 'ok';

  // What a 10% narrowing would cost from here — the number that makes the
  // fourth power concrete.
  const tenPercent = poiseuilleFlow(p, p.radius * 0.9);
  const costOfTenPercent = (1 - tenPercent / Math.max(1e-9, s.flow)) * 100;

  return (
    <div className="sim">
      <header className="simhead band">
        <div className="wrap">
          <p className="crumb"><a href="#/simulators">← All simulators</a></p>
          <h1>Blood flow and resistance</h1>
          <p className="sub">
            Poiseuille's law says flow follows the fourth power of radius. That single exponent explains why a
            vessel can narrow by half and lose fifteen sixteenths of its flow, why the capillary bed has a low
            resistance despite microscopic tubes, and why thick blood is dangerous.
          </p>
        </div>
      </header>

      <div className="wrap simbody">
        <section className="panel">
          <h3>Scenario</h3>
          <div className="segmented">
            {presets.map((x) => (
              <button key={x.id} aria-pressed={presetId === x.id} onClick={() => applyPreset(x.id)}>
                {x.name}
              </button>
            ))}
          </div>
          <p className="note">{note ?? 'Custom settings.'}</p>

          <h3>The vessel</h3>
          <ParamSlider label="Radius" value={p.radius} min={0.1} max={5} step={0.05} unit="mm" hint="The term raised to the fourth power. Everything else is linear" onChange={(v) => set('radius', v)} />
          <ParamSlider label="Length" value={p.length} min={1} max={60} step={1} unit="cm" hint="Doubling the length halves the flow" onChange={(v) => set('length', v)} />
          <ParamSlider label="Pressure drop" value={p.pressureDrop} min={1} max={120} step={1} unit="mmHg" hint="The driving force across the segment" onChange={(v) => set('pressureDrop', v)} />

          <h3>The blood</h3>
          <ParamSlider label="Haematocrit" value={p.hematocrit} min={0} max={70} step={1} unit="%" normal={[38, 50]} hint="How much of the blood is cells. Sets the viscosity" onChange={(v) => set('hematocrit', v)} />

          <h3>The network</h3>
          <ParamSlider label="Vessels in parallel" value={p.parallelVessels} min={1} max={2000} step={1} hint="Parallel resistances divide: more paths, less resistance" onChange={(v) => set('parallelVessels', Math.round(v))} />
          <ParamSlider label="Segments in series" value={p.seriesSegments} min={1} max={20} step={1} hint="Series resistances add up" onChange={(v) => set('seriesSegments', Math.round(v))} />

          <SaveExperiment
            simulatorId="blood-flow"
            params={p as unknown as Record<string, number | string | boolean>}
            onLoad={(loaded) => {
              setP(loaded as unknown as FlowParams);
              setPresetId('custom');
            }}
          />
        </section>

        <section className="stage">
          <div className="statusrow">
            <div className={`level ${flowClass}`}>
              <b>{s.flow < 10 ? s.flow.toFixed(2) : s.flow.toFixed(0)}</b>
              <span>mL/min</span>
              <em>
                {s.turbulent ? 'turbulent — audible as a bruit' : 'laminar'} · Re {s.reynolds.toFixed(0)}
              </em>
            </div>
            <div className="playbar">
              <button aria-pressed={logScale} onClick={() => setLogScale((v) => !v)}>Log scale</button>
              <span className="spacer" />
              <button onClick={copyCsv}>Copy CSV</button>
            </div>
          </div>

          <LiveChart
            series={flowSeries}
            xLabel="Vessel radius (mm)"
            yLabel={logScale ? 'log₁₀ flow (mL/min)' : 'Flow (mL/min)'}
            height={320}
            yMin={logScale ? undefined : 0}
            marker={p.radius}
            caption="Flow against radius, with everything else held where you set it. The dot is the vessel you have built. On a log scale the curve becomes a straight line of slope 4 — that slope is the exponent."
          />

          <div className="fourth">
            <p>
              Narrow this vessel by just <b>10%</b> and it loses <b>{costOfTenPercent.toFixed(0)}%</b> of its flow.
              That is the fourth power in one sentence, and it is the reason a lesion too small to notice can
              still cause angina.
            </p>
          </div>

          <LiveChart
            series={[{ label: 'Viscosity', x: viscosityCurve.hct, y: viscosityCurve.mu, color: 'var(--blue)' }]}
            xLabel="Haematocrit (%)"
            yLabel="Viscosity (cP)"
            height={200}
            yMin={0}
            marker={p.hematocrit}
            caption="Viscosity rises exponentially with haematocrit, not linearly. Plasma alone is 1.2 cP; whole blood at 45% is about 4; at 65% it is nearly 7, and the heart has to push against all of it."
          />

          <div className="stats">
            {[
              ['Flow', `${s.flow < 10 ? s.flow.toFixed(2) : s.flow.toFixed(0)} mL/min`, 'Through the whole network as configured'],
              ['Velocity', `${s.velocity.toFixed(1)} cm/s`, 'Inside one tube. Aorta is about 40, capillaries about 0.05'],
              ['Resistance', `${s.resistance < 1 ? s.resistance.toFixed(4) : s.resistance.toFixed(2)} PRU`, 'Pressure drop divided by flow, in mmHg·min/mL'],
              ['Viscosity', `${s.viscosity.toFixed(2)} cP`, `Plasma alone is ${PLASMA_VISCOSITY}`],
              ['Reynolds number', s.reynolds.toFixed(0), `Above ${TURBULENT_THRESHOLD} the flow goes turbulent`],
              ['Flow at 1.5 mm', `${s.flowAtReferenceRadius.toFixed(0)} mL/min`, 'The same vessel at a reference radius, for comparison'],
              ['Sensitivity', `${s.sensitivity}× per 1% of radius`, 'A 1% narrowing costs about 4% of the flow'],
              ['Cost of 10% narrowing', `−${costOfTenPercent.toFixed(0)}%`, 'What this vessel would lose'],
            ].map(([k, v, hint]) => (
              <div key={k}>
                <span>{k}</span>
                <b>{v}</b>
                <small>{hint}</small>
              </div>
            ))}
          </div>

          <details className="math">
            <summary>Engineer mode: the model behind this chart</summary>
            <p>
              Poiseuille's law for laminar flow of a Newtonian fluid in a rigid tube, with an empirical
              exponential for how red cells thicken the blood, and a Reynolds number to say when the
              assumption of laminar flow stops being true.
            </p>
            <pre>{`Q    = π · ΔP · r⁴ / (8 · η · L)                      = ${s.flow.toExponential(3)} mL/min

η    = ${PLASMA_VISCOSITY} · e^(0.0265 · Hct)                        = ${s.viscosity.toFixed(3)} cP
R    = ΔP / Q                                         = ${s.resistance.toExponential(3)} mmHg·min/mL

series:    R_total = Σ Rᵢ              = ${p.seriesSegments} × R
parallel:  1/R_total = Σ 1/Rᵢ          = R / ${p.parallelVessels}

Re   = ρ · v · 2r / η                                 = ${s.reynolds.toFixed(0)}
       laminar below ${TURBULENT_THRESHOLD}, turbulent above`}</pre>
            <p className="mute">
              Two assumptions are worth knowing about. Real vessels are elastic, so they widen under pressure
              and carry more than this predicts. And blood is not Newtonian: in vessels under about 0.3 mm the
              red cells line up in the centre and the apparent viscosity falls, which is the Fåhræus–Lindqvist
              effect. This model ignores both, deliberately, so the fourth power stays visible.
            </p>
          </details>

          <section className="learn">
            <h3>Try this</h3>
            <ol>
              <li>Start at 1.5 mm and halve the radius to 0.75. Flow falls by a factor of sixteen, not two. Turn on the log scale and the curve becomes a straight line whose slope is that exponent.</li>
              <li>Now get the flow back without touching the radius. Raise the pressure drop until it matches: you need sixteen times the driving pressure, which is roughly what hypertension is.</li>
              <li>Load Polycythaemia. Compare it with Anaemia. The thick blood carries more oxygen per millilitre but delivers less, because viscosity wins.</li>
              <li>Load Capillary bed. Ten thousand tubes of a fifth the radius beat one wide artery, because parallel resistances divide. This is why the microcirculation is not the bottleneck people expect.</li>
              <li>Load Turbulent flow and watch the Reynolds number cross 2000. Past that point this whole equation stops being valid — and clinically, that is when you can hear the flow.</li>
            </ol>
          </section>
        </section>
      </div>
    </div>
  );
}
