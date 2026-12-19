import { useEffect, useMemo, useRef, useState } from 'react';
import LiveChart, { type Series } from '../../components/LiveChart';
import { takePreload } from '../../api/preload';
import SaveExperiment from '../../components/SaveExperiment';
import ParamSlider from '../../components/ParamSlider';
import PlayControls from '../../components/PlayControls';
import {
  phaseAt,
  simulateCardiac,
  summarize,
  VENOUS_PRESSURE,
  type CardiacParams,
} from '../../engine/models/cardiac';
import HeartDiagram from './HeartDiagram';
import PvLoop from './PvLoop';
import { presets, standard } from './presets';
import '../pharmacokinetics/pk.css';
import './cardiac.css';

export default function CardiacSim() {
  const [p, setP] = useState<CardiacParams>(standard);
  const [presetId, setPresetId] = useState('normal');

  // A shared link leaves its settings behind for us to pick up.
  useEffect(() => {
    const shared = takePreload('cardiac-cycle');
    if (shared) {
      setP(shared as unknown as CardiacParams);
      setPresetId('custom');
    }
  }, []);
  const [compare, setCompare] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [frac, setFrac] = useState(0);
  const raf = useRef(0);

  const set = <K extends keyof CardiacParams>(k: K, v: CardiacParams[K]) => {
    setP((prev) => ({ ...prev, [k]: v }));
    setPresetId('custom');
  };

  const r = useMemo(() => simulateCardiac(p), [p]);
  const baseline = useMemo(() => simulateCardiac(standard), []);
  const s = useMemo(() => summarize(r, p), [r, p]);

  // Animate around the cycle. frac is 0–1 through one beat.
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    const tick = (ts: number) => {
      // The first frame's timestamp can predate this effect, so dt may be
      // negative. Clamp it, and wrap with a modulo that never returns < 0.
      const dt = Math.max(0, (ts - last) / 1000);
      last = ts;
      setFrac((v) => {
        const next = (v + (dt * speed) / r.period) % 1;
        return next < 0 ? next + 1 : next;
      });
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [playing, speed, r.period]);

  const lastIdx = r.t.length - 1;
  const at = Math.min(lastIdx, Math.max(0, Math.round(frac * lastIdx) || 0));
  const phase = phaseAt(r, at);
  const nowMs = r.t[at];

  const pressureSeries: Series[] = [
    { label: 'Ventricle', x: r.t, y: r.pLv, color: 'var(--red)' },
    { label: 'Aorta', x: r.t, y: r.pAo, color: 'var(--blue)' },
    { label: 'Atrium', x: r.t, y: r.pLa, color: 'var(--mute)', dashed: true },
  ];
  const volumeSeries: Series[] = [{ label: 'Ventricular volume', x: r.t, y: r.volume, color: 'var(--red)' }];
  const ecgSeries: Series[] = [{ label: 'ECG', x: r.t, y: r.ecg, color: 'var(--ink)' }];

  function copyCsv() {
    const rows = [
      'time_s,P_lv_mmHg,P_ao_mmHg,P_la_mmHg,volume_mL,aortic_flow_mL_s,ecg',
      ...r.t.map((t, i) =>
        [t, r.pLv[i], r.pAo[i], r.pLa[i], r.volume[i], r.flow[i], r.ecg[i]].map((x) => x.toFixed(4)).join(','),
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
  const efClass = s.ejectionFraction < 40 ? 'bad' : s.ejectionFraction < 50 ? 'warn' : 'ok';

  return (
    <div className="sim">
      <header className="simhead band">
        <div className="wrap">
          <p className="crumb"><a href="#/simulators">← All simulators</a></p>
          <h1>Cardiac cycle</h1>
          <p className="sub">
            One heartbeat, four ways at once: the chambers filling and emptying, the pressures that open and
            shut the valves, the ECG, and the pressure–volume loop. Change contractility, preload, afterload
            or a valve, and all four respond together.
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

          <h3>The pump</h3>
          <ParamSlider label="Heart rate" value={p.heartRate} min={30} max={200} step={5} unit="bpm" normal={[60, 100]} onChange={(v) => set('heartRate', v)} />
          <ParamSlider label="Contractility (Emax)" value={p.emax} min={0.4} max={5} step={0.1} unit="mmHg/mL" normal={[2, 3.5]} hint="How hard the muscle squeezes" onChange={(v) => set('emax', v)} />
          <ParamSlider label="Stiffness (Emin)" value={p.emin} min={0.03} max={0.4} step={0.005} unit="mmHg/mL" normal={[0.05, 0.1]} hint="Higher means a stiff ventricle that fills poorly" onChange={(v) => set('emin', v)} />

          <h3>Load</h3>
          <ParamSlider label="Preload" value={p.preload} min={1} max={25} step={1} unit="mmHg" normal={[5, 12]} hint="Filling pressure. Low after bleeding, high in overload" onChange={(v) => set('preload', v)} />
          <ParamSlider label="Vascular resistance" value={p.svr} min={0.3} max={2.5} step={0.05} unit="mmHg·s/mL" normal={[0.8, 1.4]} hint="Afterload. Rises with vasoconstriction" onChange={(v) => set('svr', v)} />
          <ParamSlider label="Arterial compliance" value={p.compliance} min={0.3} max={2.5} step={0.1} unit="mL/mmHg" normal={[1, 2]} hint="Falls with age and stiff arteries, widening pulse pressure" onChange={(v) => set('compliance', v)} />

          <h3>Valves</h3>
          <ParamSlider label="Aortic valve resistance" value={p.aorticValve * 1000} min={1} max={200} step={1} unit="×10⁻³" hint="Raise for aortic stenosis" onChange={(v) => set('aorticValve', v / 1000)} />
          <ParamSlider label="Mitral valve resistance" value={p.mitralValve * 1000} min={1} max={200} step={1} unit="×10⁻³" hint="Raise for mitral stenosis" onChange={(v) => set('mitralValve', v / 1000)} />

          <SaveExperiment
            simulatorId="cardiac-cycle"
            params={p as unknown as Record<string, number | string | boolean>}
            onLoad={(loaded) => {
              setP(loaded as unknown as CardiacParams);
              setPresetId('custom');
            }}
          />
        </section>

        <section className="stage">
          <div className="statusrow">
            <div className={`level ${efClass}`}>
              <b>{s.ejectionFraction.toFixed(0)}%</b>
              <span>ejection fraction</span>
              <em>{s.systolic.toFixed(0)}/{s.diastolic.toFixed(0)} mmHg · {s.cardiacOutput.toFixed(1)} L/min</em>
            </div>
            <PlayControls
              playing={playing}
              speed={speed}
              onToggle={() => setPlaying((v) => !v)}
              onReset={() => setFrac(0)}
              onSpeed={setSpeed}
            >
              <button aria-pressed={compare} onClick={() => setCompare((v) => !v)}>Compare</button>
              <button onClick={copyCsv}>Copy CSV</button>
            </PlayControls>
          </div>

          <div className="heartrow">
            <HeartDiagram
              volume={r.volume[at]}
              edv={s.edv}
              esv={s.esv}
              phase={phase}
              pLv={r.pLv[at]}
              pAo={r.pAo[at]}
              pLa={r.pLa[at]}
            />
            <PvLoop r={r} baseline={compare ? baseline : undefined} p={p} at={at} height={300} />
          </div>

          <h3 className="secthead">Wiggers diagram</h3>
          <p className="sub small">
            The classic teaching figure. All three panels share one time axis, so you can line up the ECG,
            the pressure crossings that work the valves, and the volume that results.
          </p>
          <LiveChart
            series={pressureSeries}
            xLabel="Seconds"
            yLabel="Pressure (mmHg)"
            height={230}
            yMin={0}
            marker={nowMs}
            caption="Where the red line crosses the blue, the aortic valve opens or shuts. Where it crosses the grey, the mitral valve does."
          />
          <LiveChart series={volumeSeries} xLabel="Seconds" yLabel="Volume (mL)" height={160} yMin={0} marker={nowMs} />
          <LiveChart series={ecgSeries} xLabel="Seconds" yLabel="ECG" height={140} yMin={-0.4} yMax={1.2} marker={nowMs} caption="The trace starts at the QRS complex, which triggers the contraction you see above it. The T wave follows during ejection, and the P wave near the right belongs to the next beat, filling the ventricle just before it." />

          <div className="stats">
            {[
              ['End-diastolic volume', `${s.edv.toFixed(0)} mL`, 'Fullest point, just before contraction'],
              ['End-systolic volume', `${s.esv.toFixed(0)} mL`, 'What is left behind after ejection'],
              ['Stroke volume', `${s.strokeVolume.toFixed(0)} mL`, 'Pumped out per beat'],
              ['Cardiac output', `${s.cardiacOutput.toFixed(1)} L/min`, 'Stroke volume × heart rate'],
              ['Blood pressure', `${s.systolic.toFixed(0)}/${s.diastolic.toFixed(0)}`, `Mean ${s.meanArterial.toFixed(0)} mmHg, pulse pressure ${s.pulsePressure.toFixed(0)}`],
              ['Peak LV pressure', `${s.peakLvPressure.toFixed(0)} mmHg`, 'What the muscle itself had to generate'],
              ['Valve gradient', `${s.valveGradient.toFixed(0)} mmHg`, 'Above 40 means severe aortic stenosis'],
              ['Stroke work', `${s.strokeWork.toFixed(2)} J`, 'Area inside the pressure–volume loop'],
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
              The ventricle is a chamber whose stiffness changes through the beat (time-varying elastance),
              pumping into a two-element Windkessel: a compliance in parallel with a resistance.
            </p>
            <pre>{`E(t)     = Emin + (Emax − Emin)·e(t)        e(t) = double-Hill activation, 0 to 1
P_lv     = E(t)·(V_lv − V0)
Q_mitral = (P_la − P_lv)/R_mitral          only while P_la > P_lv
Q_aortic = (P_lv − P_ao)/R_aortic          only while P_lv > P_ao

dV_lv/dt = Q_mitral − Q_aortic
dP_ao/dt = (Q_aortic − (P_ao − P_ven)/R_sys)/C_art

Now:  Emax = ${p.emax.toFixed(2)}   Emin = ${p.emin.toFixed(3)}   V0 = ${p.v0} mL
      P_la = ${p.preload} mmHg   R_sys = ${p.svr.toFixed(2)}   C_art = ${p.compliance.toFixed(1)}
      P_venous = ${VENOUS_PRESSURE} mmHg   cycle = ${r.period.toFixed(2)} s`}</pre>
            <p className="mute">
              Solved with 4th-order Runge–Kutta over 18 beats, so the circulation has settled before the
              displayed beat is recorded.
            </p>
          </details>

          <section className="learn">
            <h3>Try this</h3>
            <ol>
              <li>Drag preload from 1 up to 25 and watch the loop grow to the right. Stroke volume rises with it: that is the Frank–Starling law, and it is why fluids help a bleeding patient.</li>
              <li>Drop contractility to 0.9. The loop becomes short and squat, ejection fraction falls below 40%, and end-systolic volume climbs. That is systolic heart failure.</li>
              <li>Raise the aortic valve resistance to 130. Ventricular pressure shoots far above aortic pressure while the loop barely changes: the muscle is doing much more work for the same output.</li>
              <li>Set stiffness to 0.25 and preload to 18. Ejection fraction still looks normal, but the ventricle is tiny and output is low. That is diastolic heart failure, and it is easy to miss on a scan.</li>
              <li>Push the heart rate past 150. Diastole gets too short to fill, so stroke volume collapses even though the heart is beating faster.</li>
            </ol>
          </section>

          <p className="caveat">
            One honest limitation: this is an isolated heart, with no baroreceptor reflex. In a real patient a
            fall in blood pressure would trigger a faster heart rate and tighter blood vessels within seconds.
            That reflex is a separate simulator, and connecting the two is what the virtual patient will do.
          </p>
        </section>
      </div>
    </div>
  );
}
