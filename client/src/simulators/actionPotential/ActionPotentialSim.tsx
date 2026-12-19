import { useEffect, useMemo, useRef, useState } from 'react';
import LiveChart, { type Series } from '../../components/LiveChart';
import { takePreload } from '../../api/preload';
import SaveExperiment from '../../components/SaveExperiment';
import ParamSlider from '../../components/ParamSlider';
import PlayControls from '../../components/PlayControls';
import {
  E_K,
  E_NA,
  findThreshold,
  G_K,
  G_NA,
  phi,
  simulateHH,
  summarize,
  V_REST,
  type HHParams,
  type HHResult,
} from '../../engine/models/hodgkinHuxley';
import { presets, standard } from './presets';
import '../pharmacokinetics/pk.css';
import './ap.css';

function slice(r: HHResult, upto: number): HHResult {
  const cut = r.t.findIndex((t) => t > upto);
  const end = cut === -1 ? r.t.length : cut;
  const take = <T,>(a: T[]) => a.slice(0, end);
  return { t: take(r.t), v: take(r.v), m: take(r.m), h: take(r.h), n: take(r.n), gNa: take(r.gNa), gK: take(r.gK), stim: take(r.stim) };
}

export default function ActionPotentialSim() {
  const [p, setP] = useState<HHParams>(standard);
  const [presetId, setPresetId] = useState('normal');

  // A shared link leaves its settings behind for us to pick up.
  useEffect(() => {
    const shared = takePreload('action-potential');
    if (shared) {
      setP(shared as unknown as HHParams);
      setPresetId('custom');
    }
  }, []);
  const [showGates, setShowGates] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [now, setNow] = useState(standard.duration);
  const raf = useRef(0);

  const set = <K extends keyof HHParams>(k: K, v: HHParams[K]) => {
    setP((prev) => ({ ...prev, [k]: v }));
    setPresetId('custom');
  };

  const full = useMemo(() => simulateHH(p), [p]);
  const stats = useMemo(() => summarize(full), [full]);
  const threshold = useMemo(
    () => findThreshold({ ...p, pulses: 1, stimDur: p.stimDur, duration: Math.max(30, p.stimStart + 25) }),
    [p],
  );

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    const tick = (ts: number) => {
      const dt = Math.max(0, ((ts - last) / 1000) * 12 * speed); // 12 simulated ms per real second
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

  const r = useMemo(() => (now >= p.duration ? full : slice(full, now)), [full, now, p.duration]);

  const vSeries: Series[] = [{ label: 'Membrane potential', x: r.t, y: r.v, color: 'var(--red)' }];
  const gateSeries: Series[] = [
    { label: 'm — sodium activation', x: r.t, y: r.m, color: 'var(--red)' },
    { label: 'h — sodium inactivation', x: r.t, y: r.h, color: 'var(--warn)' },
    { label: 'n — potassium activation', x: r.t, y: r.n, color: 'var(--blue)' },
  ];
  const condSeries: Series[] = [
    { label: 'gNa — sodium', x: r.t, y: r.gNa, color: 'var(--red)' },
    { label: 'gK — potassium', x: r.t, y: r.gK, color: 'var(--blue)' },
  ];

  const vNow = r.v[r.v.length - 1] ?? V_REST;
  const fired = stats.spikes > 0;
  const stimNow = r.stim[r.stim.length - 1] ?? 0;

  function copyCsv() {
    const rows = [
      'time_ms,Vm_mV,m,h,n,gNa_mS_cm2,gK_mS_cm2,stim_uA_cm2',
      ...full.t.map((t, i) =>
        [t, full.v[i], full.m[i], full.h[i], full.n[i], full.gNa[i], full.gK[i], full.stim[i]]
          .map((x) => x.toFixed(4))
          .join(','),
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

  return (
    <div className="sim">
      <header className="simhead band">
        <div className="wrap">
          <p className="crumb"><a href="#/simulators">← All simulators</a></p>
          <h1>Action potential</h1>
          <p className="sub">
            Shock a neuron and watch it fire. This is the Hodgkin–Huxley model, the equations that won the
            1963 Nobel Prize, solved live in your browser. Block a channel and the spike changes exactly as
            it does under anaesthetic.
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

          <h3>Stimulus</h3>
          <ParamSlider label="Amplitude" value={p.stimAmp} min={0} max={50} step={0.5} unit="µA/cm²" hint={threshold ? `Threshold is about ${threshold.toFixed(1)}` : 'No amplitude fires at these settings'} onChange={(v) => set('stimAmp', v)} />
          <ParamSlider label="Duration" value={p.stimDur} min={0.1} max={40} step={0.1} unit="ms" hint="Long pulses give a train of spikes" onChange={(v) => set('stimDur', v)} />
          <ParamSlider label="Pulses" value={p.pulses} min={1} max={2} step={1} hint="Two pulses test the refractory period" onChange={(v) => set('pulses', v)} />
          {p.pulses > 1 ? (
            <ParamSlider label="Gap between pulses" value={p.pulseGap} min={1} max={40} step={0.5} unit="ms" onChange={(v) => set('pulseGap', v)} />
          ) : null}

          <h3>Channels and conditions</h3>
          <ParamSlider label="Sodium blocked" value={p.naBlock * 100} min={0} max={100} step={5} unit="%" hint="TTX, or lidocaine at the dentist" onChange={(v) => set('naBlock', v / 100)} />
          <ParamSlider label="Potassium blocked" value={p.kBlock * 100} min={0} max={100} step={5} unit="%" hint="TEA. Widens the spike" onChange={(v) => set('kBlock', v / 100)} />
          <ParamSlider label="Temperature" value={p.temp} min={0} max={25} step={0.5} unit="°C" normal={[5, 20]} hint="Warmer gates move faster" onChange={(v) => set('temp', v)} />
          <ParamSlider label="Simulated time" value={p.duration} min={20} max={120} step={10} unit="ms" onChange={(v) => set('duration', v)} />

          <SaveExperiment
            simulatorId="action-potential"
            params={p as unknown as Record<string, number | string | boolean>}
            onLoad={(loaded) => {
              setP(loaded as unknown as HHParams);
              setPresetId('custom');
            }}
          />
        </section>

        <section className="stage">
          <div className="statusrow">
            <div className={`level ${fired ? 'ok' : 'warn'}`}>
              <b>{vNow.toFixed(0)}</b>
              <span>mV at {Math.min(now, p.duration).toFixed(1)} ms</span>
              <em>{stats.spikes === 0 ? 'No spike' : stats.spikes === 1 ? '1 spike' : `${stats.spikes} spikes`}{stimNow > 0 ? ' · stimulating' : ''}</em>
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
              <button aria-pressed={showGates} onClick={() => setShowGates((v) => !v)}>Gates</button>
              <button onClick={copyCsv}>Copy CSV</button>
            </PlayControls>
          </div>

          <LiveChart
            series={vSeries}
            xLabel="Milliseconds"
            yLabel="Membrane potential (mV)"
            height={320}
            yMin={-90}
            yMax={60}
            marker={now < p.duration ? now : undefined}
            rules={[
              { at: V_REST, label: 'rest −65' },
              { at: 0, label: '0' },
            ]}
            bands={[{ from: -90, to: V_REST, color: 'var(--blue-bg)', label: 'hyperpolarized' }]}
            caption="Hover to read the voltage at any instant. The dip below the resting line after a spike is the after-hyperpolarization."
          />

          {showGates ? (
            <div className="twochart">
              <LiveChart
                series={gateSeries}
                xLabel="Milliseconds"
                yLabel="Gate open (0–1)"
                height={200}
                yMin={0}
                yMax={1}
                marker={now < p.duration ? now : undefined}
                caption="m opens sodium fast, h shuts it a moment later, and n opens potassium slowly. The spike is the race between them."
              />
              <LiveChart
                series={condSeries}
                xLabel="Milliseconds"
                yLabel="Conductance (mS/cm²)"
                height={200}
                yMin={0}
                marker={now < p.duration ? now : undefined}
                caption="The resulting membrane conductances. Sodium peaks first and briefly; potassium follows and lasts longer."
              />
            </div>
          ) : null}

          <div className="stats">
            {[
              ['Peak', `${stats.peak.toFixed(0)} mV`, 'Overshoot above zero, towards the sodium reversal potential'],
              ['Threshold', threshold ? `${threshold.toFixed(1)} µA/cm²` : 'none fires', 'Smallest stimulus that still fires, found by bisection'],
              ['Spikes fired', `${stats.spikes}`, 'Upward crossings of 0 mV'],
              ['After-hyperpolarization', stats.afterHyperpolarization !== null ? `${stats.afterHyperpolarization.toFixed(0)} mV` : '—', 'Potassium overshoots the resting potential'],
              ['Spike width', stats.spikeWidth !== null ? `${stats.spikeWidth.toFixed(1)} ms` : '—', 'Peak to the lowest point after it'],
              ['Temperature factor', `${phi(p.temp).toFixed(2)}×`, 'Q₁₀ = 3, measured from 6.3 °C'],
            ].map(([k, v, hint]) => (
              <div key={k}>
                <span>{k}</span>
                <b>{v}</b>
                <small>{hint}</small>
              </div>
            ))}
          </div>

          <details className="math">
            <summary>Engineer mode: the model behind this graph</summary>
            <p>
              Four coupled differential equations. The membrane is a capacitor; each ion channel is a
              conductance in series with its own battery (the reversal potential).
            </p>
            <pre>{`C dV/dt = I_stim − gNa·m³·h·(V − ENa) − gK·n⁴·(V − EK) − gL·(V − EL)
dx/dt   = φ·( αx(V)·(1 − x) − βx(V)·x )        for x = m, h, n

αm = 0.1(V+40)/(1 − e^−(V+40)/10)     βm = 4·e^−(V+65)/18
αh = 0.07·e^−(V+65)/20                βh = 1/(1 + e^−(V+35)/10)
αn = 0.01(V+55)/(1 − e^−(V+55)/10)    βn = 0.125·e^−(V+65)/80

Now:  gNa max = ${(G_NA * (1 - p.naBlock)).toFixed(1)} mS/cm²   (${(p.naBlock * 100).toFixed(0)}% blocked)
      gK  max = ${(G_K * (1 - p.kBlock)).toFixed(1)} mS/cm²   (${(p.kBlock * 100).toFixed(0)}% blocked)
      ENa = ${E_NA} mV,  EK = ${E_K} mV,  φ = ${phi(p.temp).toFixed(2)}`}</pre>
            <p className="mute">Solved with 4th-order Runge–Kutta at 0.01 ms steps, in the browser.</p>
          </details>

          <section className="learn">
            <h3>Try this</h3>
            <ol>
              <li>Raise the amplitude slowly from 0. Nothing happens, nothing happens, then a full spike appears. The spike does not get bigger as you keep raising it: that is the all-or-none law.</li>
              <li>Block 90% of sodium. No shock, however strong, fires a spike. That is how a dental anaesthetic silences the nerve.</li>
              <li>Block 80% of potassium and watch the spike widen and repeat. Repolarization is potassium's job.</li>
              <li>Set two pulses 6 ms apart, then drag the gap wider. Find the point where the second spike appears: that is the end of the refractory period.</li>
              <li>Turn the stimulus duration up to 40 ms. The neuron fires a train, and a stronger current fires it faster. That is how a neuron codes how hard you were poked.</li>
            </ol>
          </section>
        </section>
      </div>
    </div>
  );
}
