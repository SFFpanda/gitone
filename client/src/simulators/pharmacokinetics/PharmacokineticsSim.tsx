import { useEffect, useMemo, useRef, useState } from 'react';
import LiveChart, { type Series } from '../../components/LiveChart';
import { takePreload } from '../../api/preload';
import SaveExperiment from '../../components/SaveExperiment';
import ParamSlider from '../../components/ParamSlider';
import PlayControls from '../../components/PlayControls';
import {
  concentrationAt,
  derived,
  simulatePK,
  summarize,
  type PKParams,
  type Route,
} from '../../engine/models/pharmacokinetics';
import { presets, standard } from './presets';
import './pk.css';

const COLORS = { main: 'var(--red)', compare: 'var(--blue)' };

export default function PharmacokineticsSim() {
  const [p, setP] = useState<PKParams>(standard);
  const [presetId, setPresetId] = useState('normal');

  // A shared link leaves its settings behind for us to pick up.
  useEffect(() => {
    const shared = takePreload('pharmacokinetics');
    if (shared) {
      setP(shared as unknown as PKParams);
      setPresetId('custom');
    }
  }, []);
  const [compare, setCompare] = useState(false);
  const [showMath, setShowMath] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [now, setNow] = useState(p.duration);
  const raf = useRef(0);

  const set = <K extends keyof PKParams>(k: K, v: PKParams[K]) => {
    setP((prev) => ({ ...prev, [k]: v }));
    setPresetId('custom');
  };

  const result = useMemo(() => simulatePK(p), [p]);
  const baseline = useMemo(() => simulatePK(standard), []);
  const stats = useMemo(() => summarize(result, p), [result, p]);
  const d = useMemo(() => derived(p), [p]);

  // Animate the "now" marker across the chart.
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    const tick = (ts: number) => {
      const dt = Math.max(0, ((ts - last) / 1000) * 6 * speed); // 6 simulated hours per real second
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

  const visible = useMemo(() => {
    if (now >= p.duration) return result;
    const cut = result.t.findIndex((t) => t > now);
    const end = cut === -1 ? result.t.length : cut;
    return { t: result.t.slice(0, end), c: result.c.slice(0, end) };
  }, [result, now, p.duration]);

  const series: Series[] = [
    { label: 'This patient', x: visible.t, y: visible.c, color: COLORS.main },
  ];
  if (compare) {
    series.push({ label: 'Healthy adult, standard dose', x: baseline.t, y: baseline.c, color: COLORS.compare, dashed: true });
  }

  const liveLevel = concentrationAt(result, Math.min(now, p.duration));
  const status =
    liveLevel > p.windowMax ? ['Toxic', 'bad'] : liveLevel < p.windowMin ? ['Below range', 'warn'] : ['In range', 'ok'];

  function applyPreset(id: string) {
    const preset = presets.find((x) => x.id === id);
    if (!preset) return;
    setPresetId(id);
    setP(preset.params);
  }

  function copyCsv() {
    const rows = ['hour,concentration_mg_per_L', ...result.t.map((t, i) => `${t.toFixed(2)},${result.c[i].toFixed(4)}`)];
    navigator.clipboard?.writeText(rows.join('\n')).catch(() => {});
  }

  const presetNote = presets.find((x) => x.id === presetId)?.note;

  return (
    <div className="sim">
      <header className="simhead band">
        <div className="wrap">
          <p className="crumb"><a href="#/simulators">← All simulators</a></p>
          <h1>Pharmacokinetics</h1>
          <p className="sub">
            Give a drug and watch its level in the blood rise and fall. The shaded band is the therapeutic range:
            below it the drug does nothing, above it the patient is at risk of toxicity.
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
          {presetNote ? <p className="note">{presetNote}</p> : <p className="note">Custom settings.</p>}

          <h3>Dosing</h3>
          <div className="segmented" role="group" aria-label="Route">
            {(['oral', 'iv'] as Route[]).map((r) => (
              <button key={r} aria-pressed={p.route === r} onClick={() => set('route', r)}>
                {r === 'oral' ? 'Oral' : 'IV bolus'}
              </button>
            ))}
          </div>
          <ParamSlider label="Dose" value={p.dose} min={50} max={1200} step={50} unit="mg" onChange={(v) => set('dose', v)} />
          <ParamSlider label="Interval" value={p.interval} min={2} max={24} step={1} unit="h" hint="Time between doses" onChange={(v) => set('interval', v)} />
          <ParamSlider label="First dose multiplier" value={p.loadingFactor} min={1} max={3} step={0.5} unit="×" hint="Above 1 is a loading dose" onChange={(v) => set('loadingFactor', v)} />
          {p.route === 'oral' ? (
            <>
              <ParamSlider label="Bioavailability" value={p.bioavailability} min={0.1} max={1} step={0.05} hint="Fraction of the dose that reaches the blood" onChange={(v) => set('bioavailability', v)} />
              <ParamSlider label="Absorption rate (ka)" value={p.ka} min={0.1} max={3} step={0.1} unit="/h" hint="Higher means a faster, sharper peak" onChange={(v) => set('ka', v)} />
            </>
          ) : null}

          <h3>Patient</h3>
          <ParamSlider label="Half-life" value={p.halfLife} min={1} max={24} step={0.5} unit="h" normal={[4, 9]} hint="Longer in liver or kidney disease" onChange={(v) => set('halfLife', v)} />
          <ParamSlider label="Volume of distribution" value={p.vd} min={5} max={120} step={5} unit="L" normal={[30, 50]} hint="Rises with body size and fat-soluble drugs" onChange={(v) => set('vd', v)} />

          <h3>Therapeutic range</h3>
          <ParamSlider label="Lower limit" value={p.windowMin} min={1} max={30} step={1} unit="mg/L" onChange={(v) => set('windowMin', Math.min(v, p.windowMax - 1))} />
          <ParamSlider label="Upper limit" value={p.windowMax} min={2} max={60} step={1} unit="mg/L" onChange={(v) => set('windowMax', Math.max(v, p.windowMin + 1))} />
          <ParamSlider label="Simulated time" value={p.duration} min={24} max={168} step={12} unit="h" onChange={(v) => set('duration', v)} />

          <SaveExperiment
            simulatorId="pharmacokinetics"
            params={p as unknown as Record<string, number | string | boolean>}
            onLoad={(loaded) => {
              setP(loaded as unknown as PKParams);
              setPresetId('custom');
            }}
          />
        </section>

        <section className="stage">
          <div className="statusrow">
            <div className={`level ${status[1]}`}>
              <b>{liveLevel.toFixed(1)}</b>
              <span>mg/L at hour {Math.min(now, p.duration).toFixed(0)}</span>
              <em>{status[0]}</em>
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
              <button aria-pressed={compare} onClick={() => setCompare((v) => !v)}>Compare</button>
              <button onClick={copyCsv}>Copy CSV</button>
            </PlayControls>
          </div>

          <LiveChart
            series={series}
            xLabel="Hours"
            yLabel="Plasma concentration (mg/L)"
            height={340}
            marker={now < p.duration ? now : undefined}
            yMax={Math.max(stats.peak, p.windowMax) * 1.15}
            bands={[
              { from: p.windowMin, to: p.windowMax, color: 'var(--blue-bg)', label: 'Therapeutic range' },
              { from: p.windowMax, to: Math.max(stats.peak, p.windowMax) * 1.15, color: 'var(--red-bg)', label: 'Toxic' },
            ]}
            caption="Hover the curve to read the level at any hour. Each sharp rise is a dose."
          />

          <div className="stats">
            {[
              ['Steady-state peak', `${stats.steadyPeak.toFixed(1)} mg/L`, 'Highest level in the last dosing interval'],
              ['Steady-state trough', `${stats.steadyTrough.toFixed(1)} mg/L`, 'Lowest level just before the next dose'],
              ['Time in range', `${stats.percentInRange.toFixed(0)}%`, 'Share of the whole period inside the window'],
              ['Time toxic', `${stats.percentToxic.toFixed(0)}%`, 'Share of the period above the upper limit'],
              ['Accumulation factor', `${d.accumulation.toFixed(2)}×`, 'How much repeated dosing builds up the level'],
              ['Reaches steady state', `~${d.timeToSteadyState.toFixed(0)} h`, 'About five half-lives, whatever the dose'],
            ].map(([k, v, note]) => (
              <div key={k}>
                <span>{k}</span>
                <b>{v}</b>
                <small>{note}</small>
              </div>
            ))}
          </div>

          <details className="math" open={showMath} onToggle={(e) => setShowMath((e.target as HTMLDetailsElement).open)}>
            <summary>Engineer mode: the model behind this graph</summary>
            <p>A one-compartment model. The body is treated as a single well-mixed volume that the drug enters and leaves.</p>
            <pre>{`ke = ln 2 / t½                      = ${d.ke.toFixed(4)} /h
Clearance = ke · Vd                 = ${d.clearance.toFixed(2)} L/h
d(gut)/dt  = −ka · gut              ${p.route === 'oral' ? '(oral absorption)' : '(not used for IV)'}
d(body)/dt = ka · gut − ke · body
C = body / Vd

Average level at steady state = F · dose / (clearance · interval)
                              = ${d.avgSteadyState.toFixed(1)} mg/L`}</pre>
            <p className="mute">Solved with 4th-order Runge–Kutta at 0.05 h steps, in the browser.</p>
          </details>

          <section className="learn">
            <h3>Try this</h3>
            <ol>
              <li>Set the half-life to 18 hours (kidney impairment). Watch the level climb into the toxic band, then find a dose and interval that bring it back into range.</li>
              <li>Turn the first-dose multiplier up to 2. Notice the therapeutic range is reached in minutes rather than hours, but steady state arrives at the same time.</li>
              <li>Switch between oral and IV. The IV peak is immediate and higher; the oral curve is smoothed by absorption.</li>
              <li>Double the dose and double the interval. Time in range barely changes, but the peaks and troughs get much further apart.</li>
            </ol>
          </section>
        </section>
      </div>
    </div>
  );
}
