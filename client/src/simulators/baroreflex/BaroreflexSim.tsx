import { useEffect, useMemo, useState } from 'react';
import LiveChart, { type Series } from '../../components/LiveChart';
import ParamSlider from '../../components/ParamSlider';
import SaveExperiment from '../../components/SaveExperiment';
import { takePreload } from '../../api/preload';
import {
  FIRING_AT_SETPOINT,
  RESTING_MAP,
  simulateBaroreflex,
  summarize,
  type BaroParams,
} from '../../engine/models/baroreflex';
import { presets, standard } from './presets';
import '../pharmacokinetics/pk.css';
import './baro.css';

const CHALLENGES: { id: BaroParams['challenge']; name: string }[] = [
  { id: 'haemorrhage', name: 'Haemorrhage' },
  { id: 'standing', name: 'Standing' },
  { id: 'valsalva', name: 'Valsalva' },
  { id: 'step', name: 'Step change' },
];

export default function BaroreflexSim() {
  const [p, setP] = useState<BaroParams>(standard);
  const [presetId, setPresetId] = useState('haemorrhage');
  const [showOpenLoop, setShowOpenLoop] = useState(true);
  const [view, setView] = useState<'pressure' | 'output' | 'drive'>('pressure');

  useEffect(() => {
    const shared = takePreload('baroreflex');
    if (shared) {
      setP(shared as unknown as BaroParams);
      setPresetId('custom');
    }
  }, []);

  const set = <K extends keyof BaroParams>(k: K, v: BaroParams[K]) => {
    setP((prev) => ({ ...prev, [k]: v }));
    setPresetId('custom');
  };

  const trace = useMemo(() => simulateBaroreflex(p), [p]);
  const openLoop = useMemo(() => simulateBaroreflex({ ...p, reflexOn: false }), [p]);
  const s = useMemo(() => summarize(p), [p]);

  const t = trace.map((x) => x.t);

  const series = useMemo<Series[]>(() => {
    if (view === 'pressure') {
      const out: Series[] = [{ label: 'Pressure', x: t, y: trace.map((x) => x.map), color: 'var(--red)' }];
      if (showOpenLoop && p.reflexOn) {
        out.push({ label: 'Reflex off', x: t, y: openLoop.map((x) => x.map), color: 'var(--mute)', dashed: true });
      }
      return out;
    }
    if (view === 'output') {
      return [
        { label: 'Cardiac output (L/min)', x: t, y: trace.map((x) => x.cardiacOutput), color: 'var(--red)' },
        { label: 'Stroke volume (÷10 mL)', x: t, y: trace.map((x) => x.strokeVolume / 10), color: 'var(--blue)', dashed: true },
      ];
    }
    return [
      { label: 'Sympathetic drive', x: t, y: trace.map((x) => x.sympathetic), color: 'var(--red)' },
      { label: 'Receptor firing (÷40)', x: t, y: trace.map((x) => x.firing / 40), color: 'var(--blue)', dashed: true },
    ];
  }, [view, trace, openLoop, showOpenLoop, p.reflexOn, t]);

  function copyCsv() {
    const rows = [
      'time_s,map_mmHg,heart_rate,stroke_volume_mL,cardiac_output_L_min,resistance,sympathetic,firing_Hz',
      ...trace
        .filter((_, i) => i % 5 === 0)
        .map(
          (x) =>
            `${x.t.toFixed(2)},${x.map.toFixed(2)},${x.heartRate.toFixed(1)},${x.strokeVolume.toFixed(1)},` +
            `${x.cardiacOutput.toFixed(3)},${x.resistance.toFixed(3)},${x.sympathetic.toFixed(3)},${x.firing.toFixed(1)}`,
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
  const end = trace[trace.length - 1];
  const mapClass = s.oscillating ? 'bad' : s.settled < 70 ? 'bad' : s.settled < 82 ? 'warn' : 'ok';

  const yLabel =
    view === 'pressure' ? 'Mean arterial pressure (mmHg)' : view === 'output' ? 'Cardiac output (L/min)' : 'Relative to rest';

  return (
    <div className="sim">
      <header className="simhead band">
        <div className="wrap">
          <p className="crumb"><a href="#/simulators">← All simulators</a></p>
          <h1>The baroreceptor reflex</h1>
          <p className="sub">
            Blood pressure holds itself steady through a negative feedback loop: stretch receptors measure it,
            the brainstem compares it against a set point, and the heart and vessels correct the error. It is a
            closed-loop controller with a lag in it — so you can both lose a litre of blood and keep a normal
            pressure, and, if you turn the gain up far enough, make a stabiliser oscillate.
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

          <h3>The disturbance</h3>
          <div className="segmented">
            {CHALLENGES.map((c) => (
              <button key={c.id} aria-pressed={p.challenge === c.id} onClick={() => set('challenge', c.id)}>
                {c.name}
              </button>
            ))}
          </div>
          <ParamSlider label="Severity" value={p.severity} min={0} max={1} step={0.05} hint="How big the insult is" onChange={(v) => set('severity', v)} />

          <h3>The controller</h3>
          <ParamSlider label="Reflex gain" value={p.gain} min={0} max={5} step={0.1} unit="×" normal={[0.7, 1.5]} hint="How hard the brainstem pushes back. Falls with age" onChange={(v) => set('gain', v)} />
          <ParamSlider label="Response lag" value={p.tau} min={1} max={20} step={0.5} unit="s" normal={[4, 10]} hint="How long the heart and vessels take to obey" onChange={(v) => set('tau', v)} />
          <ParamSlider label="Neural delay" value={p.delay} min={0} max={6} step={0.1} unit="s" normal={[0.5, 2]} hint="Dead time. The ingredient that makes loops unstable" onChange={(v) => set('delay', v)} />
          <ParamSlider label="Set point" value={p.setPoint} min={70} max={140} step={1} unit="mmHg" normal={[88, 98]} hint="The pressure being defended. Chronic hypertension resets it upward" onChange={(v) => set('setPoint', v)} />

          <h3>The effectors</h3>
          <ParamSlider label="Heart rate gain" value={p.heartGain} min={0} max={90} step={1} unit="bpm" hint="Change in rate per unit of sympathetic drive" onChange={(v) => set('heartGain', v)} />
          <ParamSlider label="Vessel tone gain" value={p.vesselGain} min={0} max={1.2} step={0.05} hint="How much the arteries constrict. Blunted in sepsis" onChange={(v) => set('vesselGain', v)} />

          <label className="check">
            <input type="checkbox" checked={p.reflexOn} onChange={(e) => set('reflexOn', e.target.checked)} />
            <span>Reflex connected — untick to open the loop</span>
          </label>

          <SaveExperiment
            simulatorId="baroreflex"
            params={p as unknown as Record<string, number | string | boolean>}
            onLoad={(loaded) => {
              setP(loaded as unknown as BaroParams);
              setPresetId('custom');
            }}
          />
        </section>

        <section className="stage">
          <div className="statusrow">
            <div className={`level ${mapClass}`}>
              <b>{s.settled.toFixed(0)}</b>
              <span>mmHg settled</span>
              <em>
                nadir {s.nadir.toFixed(0)} · HR up to {s.peakHeartRate.toFixed(0)}
                {s.oscillating ? ' · unstable' : ''}
              </em>
            </div>
            <div className="playbar">
              <button aria-pressed={view === 'pressure'} onClick={() => setView('pressure')}>Pressure</button>
              {view === 'pressure' ? (
                <button aria-pressed={showOpenLoop} onClick={() => setShowOpenLoop((v) => !v)}>Open loop</button>
              ) : null}
              <button aria-pressed={view === 'output'} onClick={() => setView('output')}>Output</button>
              <button aria-pressed={view === 'drive'} onClick={() => setView('drive')}>Nerve traffic</button>
              <span className="spacer" />
              <button onClick={copyCsv}>Copy CSV</button>
            </div>
          </div>

          <div className="loopdiagram">
            <div className="block">
              <b>Disturbance</b>
              <span>{p.challenge}, severity {(p.severity * 100).toFixed(0)}%</span>
            </div>
            <div className="arrow">→</div>
            <div className="block">
              <b>Plant</b>
              <span>Heart and vessels</span>
              <i>{end.cardiacOutput.toFixed(2)} L/min</i>
            </div>
            <div className="arrow">→</div>
            <div className="block">
              <b>Output</b>
              <span>Arterial pressure</span>
              <i>{end.map.toFixed(0)} mmHg</i>
            </div>
            <div className="arrow">→</div>
            <div className="block feedback">
              <b>Sensor</b>
              <span>Carotid sinus, {p.delay.toFixed(1)} s delay</span>
              <i>{end.firing.toFixed(0)} Hz</i>
            </div>
            <div className="arrow">→</div>
            <div className="block feedback">
              <b>Controller</b>
              <span>Brainstem, gain {p.gain.toFixed(1)}, lag {p.tau.toFixed(0)} s</span>
              <i>{p.reflexOn ? `${end.sympathetic.toFixed(2)}× drive` : 'open loop'}</i>
            </div>
          </div>

          <LiveChart
            series={series}
            xLabel="Time (s)"
            yLabel={yLabel}
            height={330}
            yMin={0}
            rules={view === 'pressure' ? [{ at: p.setPoint, label: `set point ${p.setPoint}` }] : undefined}
            caption={
              view === 'pressure'
                ? 'The solid line is the pressure the reflex produces; the dashed one is what the same insult would have done with the loop cut. The gap between them is the reflex.'
                : view === 'output'
                  ? 'What the pressure is costing. Cardiac output falls long before the pressure does, which is why a normal blood pressure is not reassurance in a bleeding patient.'
                  : 'The signals inside the loop. Firing falls as pressure drops, and sympathetic drive rises to meet it — error in, correction out.'
            }
          />

          <div className="stats">
            {[
              ['Settled pressure', `${s.settled.toFixed(0)} mmHg`, `Defending a set point of ${p.setPoint}`],
              ['Nadir', `${s.nadir.toFixed(0)} mmHg at ${s.nadirAt.toFixed(0)} s`, 'The worst moment, which is when a patient faints'],
              ['Correction', `${(s.correction * 100).toFixed(0)}%`, 'How much of the fall the reflex recovered'],
              ['Recovery time', Number.isNaN(s.recoveryTime) ? '—' : `${s.recoveryTime.toFixed(0)} s`, 'To come back within 5 mmHg of the final value'],
              ['Peak heart rate', `${s.peakHeartRate.toFixed(0)} bpm`, 'What the correction costs'],
              ['Final cardiac output', `${end.cardiacOutput.toFixed(2)} L/min`, 'Normal is about 5. This is the number the pressure hides'],
              ['Residual swing', `${s.swing.toFixed(1)} mmHg`, 'Still oscillating at the end if this is large'],
              ['Loop stability', s.oscillating ? 'unstable' : 'stable', 'Gain and delay together decide this'],
            ].map(([k, v, hint]) => (
              <div key={k}>
                <span>{k}</span>
                <b>{v}</b>
                <small>{hint}</small>
              </div>
            ))}
          </div>

          <div className="verdict">
            <h3>Reading</h3>
            <p>{s.reading}</p>
          </div>

          <details className="math">
            <summary>Engineer mode: the model behind this loop</summary>
            <p>
              Sensor, controller and plant, wired into a closed loop and integrated forward in time. The
              sensor is a sigmoid centred on the set point, the controller is a first-order lag with pure dead
              time, and the plant is the circulation written as pressure = flow × resistance.
            </p>
            <pre>{`sensor      f(P) = ${2 * FIRING_AT_SETPOINT} / (1 + e^(−(P − setPoint)/20))     Hz
                   f = ${FIRING_AT_SETPOINT} Hz exactly at the set point

controller  error  = (${FIRING_AT_SETPOINT} − f(P(t − delay))) / 40
            target = 1 + gain · 1.8 · error
            dS/dt  = (target − S) / τ                 S = sympathetic drive

plant       HR  = ${72} + heartGain · (S − 1)
            SV  = ${70} · filling · fillPenalty(HR) · (1 + 0.1·(S − 1))
            CO  = HR · SV / 1000
            SVR = disturbance · (1 + vesselGain · (S − 1))
            MAP = k · CO · SVR                        k = ${RESTING_MAP} / 5.04

integrated with explicit Euler at dt = 20 ms; the delay is a ring buffer
of past pressures ${Math.round(p.delay / 0.02)} samples deep`}</pre>
            <p className="mute">
              This is a mean-pressure model: it has no heartbeat in it, and it says nothing about systolic
              versus diastolic. It also leaves out the slower defences — the kidney, and the hormones that take
              hours to act — so what you see here is strictly the first minute or two.
            </p>
          </details>

          <section className="learn">
            <h3>Try this</h3>
            <ol>
              <li>Load Haemorrhage, then switch to the Output view. The pressure holds within a few mmHg of normal while the cardiac output falls by well over half a litre a minute. Everything on the monitor looks acceptable and the patient is in trouble: this is the single most important thing on this page.</li>
              <li>Now untick the reflex. The same bleed drops the pressure to about 72. The gap between those two lines is what the reflex was worth — and what it was hiding.</li>
              <li>Load Standing up, then Standing up elderly. The only thing that changed is the gain, from 1 to 0.25, and the young patient recovers while the old one stays hypotensive. That is orthostatic hypotension in one slider.</li>
              <li>Open Nerve traffic and watch the two signals mirror each other. Firing falls, drive rises: error in, correction out. That is the whole loop in two lines.</li>
              <li>Load Unstable loop. Then lower the delay from 4 s to 0.5 s without touching the gain — it settles. Gain alone is not what makes a controller unstable; it is gain combined with lag, and a reflex that corrects too late makes things worse than one that barely corrects at all.</li>
            </ol>
          </section>
        </section>
      </div>
    </div>
  );
}
