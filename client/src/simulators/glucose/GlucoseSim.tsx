import { useEffect, useMemo, useRef, useState } from 'react';
import LiveChart, { type Series } from '../../components/LiveChart';
import { takePreload } from '../../api/preload';
import SaveExperiment from '../../components/SaveExperiment';
import ParamSlider from '../../components/ParamSlider';
import PlayControls from '../../components/PlayControls';
import {
  GAMMA_NORMAL,
  KA_MEAL,
  P2,
  P3_NORMAL,
  SECRETION_THRESHOLD,
  glucoseVolume,
  simulateGlucose,
  summarize,
  type GlucoseParams,
} from '../../engine/models/glucose';
import { presets, standard } from './presets';
import '../pharmacokinetics/pk.css';
import './glucose.css';

export default function GlucoseSim() {
  const [p, setP] = useState<GlucoseParams>(standard);
  const [presetId, setPresetId] = useState('healthy');

  // A shared link leaves its settings behind for us to pick up.
  useEffect(() => {
    const shared = takePreload('glucose-insulin');
    if (shared) {
      setP(shared as unknown as GlucoseParams);
      setPresetId('custom');
    }
  }, []);
  const [showInsulin, setShowInsulin] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [now, setNow] = useState(standard.duration);
  const raf = useRef(0);

  const set = <K extends keyof GlucoseParams>(k: K, v: GlucoseParams[K]) => {
    setP((prev) => ({ ...prev, [k]: v }));
    setPresetId('custom');
  };

  const full = useMemo(() => simulateGlucose(p), [p]);
  const s = useMemo(() => summarize(full, p), [full, p]);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    const tick = (ts: number) => {
      const dt = Math.max(0, ((ts - last) / 1000) * 60 * speed); // 60 simulated min per real second
      last = ts;
      setNow((v) => {
        const next = v + dt;
        if (next >= p.duration) {
          setPlaying(false);
          return p.duration;
        }
        return next;
      });
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [playing, speed, p.duration]);

  useEffect(() => setNow(p.duration), [p]);

  const r = useMemo(() => {
    if (now >= p.duration) return full;
    const cut = full.t.findIndex((t) => t > now);
    const end = cut === -1 ? full.t.length : cut;
    return {
      t: full.t.slice(0, end),
      glucose: full.glucose.slice(0, end),
      insulin: full.insulin.slice(0, end),
      action: full.action.slice(0, end),
      mealRate: full.mealRate.slice(0, end),
    };
  }, [full, now, p.duration]);

  const glucoseSeries: Series[] = [{ label: 'Blood glucose', x: r.t, y: r.glucose, color: 'var(--red)' }];
  const insulinSeries: Series[] = [{ label: 'Plasma insulin', x: r.t, y: r.insulin, color: 'var(--blue)' }];

  const current = r.glucose[r.glucose.length - 1] ?? p.basalGlucose;
  const state =
    current > 180 ? ['High', 'bad'] : current < 70 ? ['Low', 'bad'] : current > 140 ? ['Raised', 'warn'] : ['In range', 'ok'];

  function copyCsv() {
    const rows = [
      'minutes,glucose_mg_dL,insulin_uU_mL,insulin_action,meal_rate_mg_min',
      ...full.t.map((t, i) =>
        [t, full.glucose[i], full.insulin[i], full.action[i], full.mealRate[i]].map((x) => x.toFixed(4)).join(','),
      ),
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
  const yTop = Math.max(260, s.peakGlucose * 1.12);

  return (
    <div className="sim">
      <header className="simhead band">
        <div className="wrap">
          <p className="crumb"><a href="#/simulators">← All simulators</a></p>
          <h1>Glucose and insulin</h1>
          <p className="sub">
            Eat a meal and watch the pancreas answer. Turn insulin sensitivity down for type 2 diabetes, turn
            the beta cells off entirely for type 1, then try to control the result with an injection.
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

          <h3>The patient</h3>
          <ParamSlider label="Insulin sensitivity" value={p.insulinSensitivity * 100} min={5} max={150} step={5} unit="%" normal={[70, 130]} hint="Collapses in type 2 diabetes and obesity" onChange={(v) => set('insulinSensitivity', v / 100)} />
          <ParamSlider label="Beta-cell function" value={p.betaCell * 100} min={0} max={150} step={5} unit="%" normal={[70, 130]} hint="Zero in type 1 diabetes" onChange={(v) => set('betaCell', v / 100)} />
          <ParamSlider label="Fasting glucose" value={p.basalGlucose} min={60} max={250} step={5} unit="mg/dL" normal={[70, 99]} hint="Above 126 is diabetic" onChange={(v) => set('basalGlucose', v)} />
          <ParamSlider label="Body weight" value={p.weight} min={40} max={140} step={5} unit="kg" hint="Sets the volume the glucose spreads into" onChange={(v) => set('weight', v)} />

          <h3>The meal</h3>
          <ParamSlider label="Carbohydrate" value={p.mealCarbs} min={0} max={200} step={5} unit="g" hint="75 g is the standard tolerance test" onChange={(v) => set('mealCarbs', v)} />
          <ParamSlider label="Eaten at" value={p.mealTime} min={0} max={120} step={5} unit="min" onChange={(v) => set('mealTime', v)} />

          <h3>Insulin injection</h3>
          <ParamSlider label="Dose" value={p.insulinDose} min={0} max={25} step={1} unit="units" hint="Rapid-acting. Zero for none" onChange={(v) => set('insulinDose', v)} />
          <ParamSlider label="Injected at" value={p.insulinTime} min={0} max={120} step={5} unit="min" hint="Try giving it before the meal" onChange={(v) => set('insulinTime', v)} />
          <ParamSlider label="Simulated time" value={p.duration} min={120} max={600} step={30} unit="min" onChange={(v) => set('duration', v)} />

          <SaveExperiment
            simulatorId="glucose-insulin"
            params={p as unknown as Record<string, number | string | boolean>}
            onLoad={(loaded) => {
              setP(loaded as unknown as GlucoseParams);
              setPresetId('custom');
            }}
          />
        </section>

        <section className="stage">
          <div className="statusrow">
            <div className={`level ${state[1]}`}>
              <b>{current.toFixed(0)}</b>
              <span>mg/dL at {Math.min(now, p.duration).toFixed(0)} min</span>
              <em>{state[0]} · peak {s.peakGlucose.toFixed(0)}</em>
            </div>
            <PlayControls
              playing={playing}
              speed={speed}
              onToggle={() => {
                if (now >= p.duration) setNow(0);
                setPlaying((v) => !v);
              }}
              onReset={() => { setPlaying(false); setNow(p.duration); }}
              onSpeed={setSpeed}
            >
              <button aria-pressed={showInsulin} onClick={() => setShowInsulin((v) => !v)}>Insulin</button>
              <button onClick={copyCsv}>Copy CSV</button>
            </PlayControls>
          </div>

          <LiveChart
            series={glucoseSeries}
            xLabel="Minutes"
            yLabel="Blood glucose (mg/dL)"
            height={320}
            yMin={0}
            yMax={yTop}
            marker={now < p.duration ? now : undefined}
            bands={[
              { from: 70, to: 140, color: 'var(--blue-bg)', label: 'normal range' },
              { from: 180, to: yTop, color: 'var(--red-bg)', label: 'hyperglycaemia' },
              { from: 0, to: 70, color: 'var(--red-bg)', label: 'hypoglycaemia' },
            ]}
            caption="The blue band is the normal range. Above 180 is hyperglycaemia; below 70 the patient is in trouble much faster."
          />

          {showInsulin ? (
            <LiveChart
              series={insulinSeries}
              xLabel="Minutes"
              yLabel="Plasma insulin (µU/mL)"
              height={210}
              yMin={0}
              marker={now < p.duration ? now : undefined}
              caption="A healthy pancreas answers a meal within minutes and then switches off again. In type 1 this line never moves unless you inject."
            />
          ) : null}

          <div className="stats">
            {[
              ['Peak glucose', `${s.peakGlucose.toFixed(0)} mg/dL`, `Reached at ${s.peakTime.toFixed(0)} minutes`],
              ['Peak insulin', `${s.peakInsulin.toFixed(0)} µU/mL`, 'Basal is about 10 in a fasting adult'],
              ['Back under 140', s.returnToNormal !== null ? `${s.returnToNormal.toFixed(0)} min` : 'never', 'Under two hours is a normal tolerance test'],
              ['Lowest glucose', `${s.lowestGlucose.toFixed(0)} mg/dL`, 'Below 70 is hypoglycaemia'],
              ['Time in range', `${s.percentInRange.toFixed(0)}%`, 'Share of the period between 70 and 180'],
              ['Time above 180', `${s.minutesHigh.toFixed(0)} min`, 'Where long-term damage accumulates'],
              ['Time below 70', `${s.minutesLow.toFixed(0)} min`, 'The dangerous side. Minutes matter here'],
              ['Glucose load', `${(s.glucoseAuc / 1000).toFixed(1)}k`, 'Area under the curve above baseline, mg·min/dL'],
            ].map(([k, v, hint]) => (
              <div key={k}>
                <span>{k}</span>
                <b>{v}</b>
                <small>{hint}</small>
              </div>
            ))}
          </div>

          <details className="math">
            <summary>Engineer mode: the model behind these graphs</summary>
            <p>
              Bergman's minimal model. Insulin does not act on glucose directly: it first moves into a remote
              compartment, which is why the glucose fall always lags the insulin peak.
            </p>
            <pre>{`dG/dt = −(p1 + X)·G + p1·Gb + Ra(t)/V
dX/dt = −p2·X + p3·(I − Ib)
dI/dt = γ·max(0, G − ${SECRETION_THRESHOLD}) − n·(I − Ib) + injection(t)

Ra(t) = D·f·k²·(t − tmeal)·e^(−k·(t − tmeal))        gamma absorption, k = ${KA_MEAL}

Now:  p1 = ${p.glucoseEffectiveness}   p2 = ${P2}   p3 = ${(P3_NORMAL * p.insulinSensitivity).toExponential(2)}
      γ  = ${(GAMMA_NORMAL * p.betaCell).toFixed(3)}   Gb = ${p.basalGlucose} mg/dL   Ib = ${p.basalInsulin} µU/mL
      V  = ${glucoseVolume(p.weight).toFixed(0)} dL   meal = ${p.mealCarbs} g   insulin = ${p.insulinDose} U`}</pre>
            <p className="mute">
              Solved with 4th-order Runge–Kutta at 0.5 minute steps. The constants are calibrated so a healthy
              75 g load peaks near 160 mg/dL and returns under 140 within two hours.
            </p>
          </details>

          <section className="learn">
            <h3>Try this</h3>
            <ol>
              <li>Start healthy, then drag insulin sensitivity down to 25%. The peak climbs and the return drags past two hours, which is what makes a tolerance test diabetic.</li>
              <li>Set beta-cell function to zero. Insulin flatlines and glucose never comes back down. Now add insulin a unit at a time until the curve looks normal.</li>
              <li>With 8 units of insulin, change the injection time from 30 minutes to 10, so it goes in before the meal. The same dose gives a lower peak, because rapid insulin still takes 30 minutes to absorb.</li>
              <li>Push the dose to 15 units. Glucose crashes below 70 and stays there. Compare how long the patient is dangerously low against how long they were merely high.</li>
              <li>Keep sensitivity at 50% and raise beta-cell function instead. A healthy pancreas can compensate for resistance for years, which is why type 2 stays hidden so long.</li>
            </ol>
          </section>

          <p className="caveat">
            A limitation worth knowing: this model has one glucose compartment and no glucagon, no hepatic
            glucose production of its own, and no kidney threshold. It is calibrated for a meal over a few
            hours, not for overnight behaviour or for ketoacidosis.
          </p>
        </section>
      </div>
    </div>
  );
}
