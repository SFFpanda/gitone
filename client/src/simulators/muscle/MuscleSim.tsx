import { useEffect, useMemo, useState } from 'react';
import LiveChart, { type Series } from '../../components/LiveChart';
import ParamSlider from '../../components/ParamSlider';
import SaveExperiment from '../../components/SaveExperiment';
import { takePreload } from '../../api/preload';
import {
  HILL_A,
  MAX_LENGTH,
  MIN_LENGTH,
  OPTIMAL_LENGTH,
  PLATEAU,
  forceVelocityCurve,
  lengthTensionCurve,
  summarize,
  type MuscleParams,
} from '../../engine/models/muscle';
import { presets } from './presets';
import '../pharmacokinetics/pk.css';
import './muscle.css';

/** Filament lengths in micrometres, which set where the curve bends. */
const THICK = 1.6;
const THIN = 1.0;

type View = 'length' | 'velocity';

export default function MuscleSim() {
  const [p, setP] = useState<MuscleParams>(presets.find((x) => x.id === 'stretched')!.params);
  const [presetId, setPresetId] = useState('stretched');
  const [view, setView] = useState<View>('length');

  useEffect(() => {
    const shared = takePreload('muscle');
    if (shared) {
      setP(shared as unknown as MuscleParams);
      setPresetId('custom');
    }
  }, []);

  const set = <K extends keyof MuscleParams>(k: K, v: MuscleParams[K]) => {
    setP((prev) => ({ ...prev, [k]: v }));
    setPresetId('custom');
  };

  const lt = useMemo(() => lengthTensionCurve(), []);
  const s = useMemo(() => summarize(p), [p]);
  // The force–velocity curve is drawn at this muscle's own isometric force,
  // so the two charts agree with each other at v = 0.
  const isometric = useMemo(() => summarize({ ...p, velocity: 0 }).activeForce, [p]);
  const fv = useMemo(() => forceVelocityCurve(isometric), [isometric]);

  const lengthSeries = useMemo<Series[]>(
    () => [
      { label: 'Active', x: lt.map((x) => x.length), y: lt.map((x) => x.active), color: 'var(--red)' },
      { label: 'Passive', x: lt.map((x) => x.length), y: lt.map((x) => x.passive), color: 'var(--blue)', dashed: true },
      { label: 'Total', x: lt.map((x) => x.length), y: lt.map((x) => x.total), color: 'var(--mute)' },
    ],
    [lt],
  );

  const velocitySeries = useMemo<Series[]>(
    () => [
      { label: 'Force', x: fv.map((x) => x.velocity), y: fv.map((x) => x.force), color: 'var(--red)' },
      { label: 'Power', x: fv.map((x) => x.velocity), y: fv.map((x) => x.power), color: 'var(--blue)', dashed: true },
    ],
    [fv],
  );

  function copyCsv() {
    const rows =
      view === 'length'
        ? [
            'sarcomere_length_um,active,passive,total',
            ...lt.map((x) => `${x.length.toFixed(3)},${x.active.toFixed(4)},${x.passive.toFixed(4)},${x.total.toFixed(4)}`),
          ]
        : [
            'velocity_fraction_of_vmax,force,power',
            ...fv.map((x) => `${x.velocity.toFixed(4)},${x.force.toFixed(4)},${x.power.toFixed(4)}`),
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
  const level = s.force > 0.8 ? 'ok' : s.force > 0.4 ? 'warn' : 'bad';

  // Draw the sarcomere at its actual length. The thick filament is fixed
  // in the middle; the Z discs move, dragging the thin filaments with them.
  const half = p.sarcomereLength / 2;
  const scale = 100 / (MAX_LENGTH / 2);
  // One thin filament runs inwards from the Z disc at −half; the thick one
  // spans ±THICK/2. The overlap is where those two intervals meet.
  const thinInner = -half + THIN;
  const overlap = Math.max(0, Math.min(thinInner, THICK / 2) - Math.max(-half, -THICK / 2));

  return (
    <div className="sim">
      <header className="simhead band">
        <div className="wrap">
          <p className="crumb"><a href="#/simulators">← All simulators</a></p>
          <h1>Muscle contraction</h1>
          <p className="sub">
            A muscle's strength is not a single number. It depends on how long it is, because that decides how
            many myosin heads can reach a binding site; on how fast it is shortening, because a head pulling
            on a moving filament makes less force; and on how often it is told to fire. Every one of those is
            geometry, and the famous curves of muscle physiology are the geometry drawn out.
          </p>
        </div>
      </header>

      <div className="wrap simbody">
        <section className="panel">
          <h3>Condition</h3>
          <div className="segmented">
            {presets.map((x) => (
              <button key={x.id} aria-pressed={presetId === x.id} onClick={() => applyPreset(x.id)}>
                {x.name}
              </button>
            ))}
          </div>
          <p className="note">{note ?? 'Custom settings.'}</p>

          <h3>Geometry</h3>
          <ParamSlider label="Sarcomere length" value={p.sarcomereLength} min={1.2} max={3.8} step={0.02} unit="µm" normal={[PLATEAU[0], PLATEAU[1]]} hint={`Optimum is ${OPTIMAL_LENGTH} µm, where overlap is complete`} onChange={(v) => set('sarcomereLength', v)} />
          <ParamSlider label="Shortening velocity" value={p.velocity} min={0} max={1} step={0.01} unit="× vmax" normal={[0, 0]} hint="Zero is an isometric hold. Power peaks near 0.31" onChange={(v) => set('velocity', v)} />

          <h3>Neural drive</h3>
          <ParamSlider label="Firing frequency" value={p.frequency} min={0.5} max={100} step={0.5} unit="Hz" normal={[45, 60]} hint="Below 8 Hz you get separate twitches; by 45 the tetanus is fused" onChange={(v) => set('frequency', v)} />
          <ParamSlider label="Motor units recruited" value={p.recruitment} min={0} max={1} step={0.02} normal={[0.9, 1]} hint="The other way the nervous system grades force" onChange={(v) => set('recruitment', v)} />

          <h3>The muscle itself</h3>
          <ParamSlider label="Fast-twitch fraction" value={p.fastTwitchFraction} min={0} max={1} step={0.02} normal={[0.4, 0.6]} hint="More force per unit area, and it fatigues far sooner" onChange={(v) => set('fastTwitchFraction', v)} />
          <ParamSlider label="Time under load" value={p.activityDuration} min={0} max={300} step={5} unit="s" normal={[0, 10]} hint="How long this contraction has been held" onChange={(v) => set('activityDuration', v)} />
          <ParamSlider label="Maximum velocity" value={p.vmax} min={1} max={12} step={0.5} unit="L/s" hint="Sets the power scale. Fast fibres shorten several times faster" onChange={(v) => set('vmax', v)} />

          <SaveExperiment
            simulatorId="muscle"
            params={p as unknown as Record<string, number | string | boolean>}
            onLoad={(loaded) => {
              setP(loaded as unknown as MuscleParams);
              setPresetId('custom');
            }}
          />
        </section>

        <section className="stage">
          <div className="statusrow">
            <div className={`level ${level}`}>
              <b>{(s.force * 100).toFixed(0)}%</b>
              <span>of maximum force</span>
              <em>{s.contraction}</em>
            </div>
            <div className="playbar">
              <button aria-pressed={view === 'length'} onClick={() => setView('length')}>Length–tension</button>
              <button aria-pressed={view === 'velocity'} onClick={() => setView('velocity')}>Force–velocity</button>
              <span className="spacer" />
              <button onClick={copyCsv}>Copy CSV</button>
            </div>
          </div>

          <div className={`verdict ${level === 'bad' ? 'alert' : ''}`}>
            <h3>{s.region}</h3>
            <p>{s.reading}</p>
          </div>

          <div className="sarcomere">
            <svg viewBox="0 0 400 86" role="img" aria-label={`A sarcomere at ${p.sarcomereLength.toFixed(2)} micrometres`}>
              {/* Z discs, placed at the current half-length either side of centre. */}
              <line className="zdisc" x1={200 - half * scale} y1={10} x2={200 - half * scale} y2={62} />
              <line className="zdisc" x1={200 + half * scale} y1={10} x2={200 + half * scale} y2={62} />
              {/* Thin filaments, anchored to the Z discs and pointing inwards. */}
              <rect className="thin" x={200 - half * scale} y={24} width={THIN * scale} height={6} rx={3} />
              <rect className="thin" x={200 + half * scale - THIN * scale} y={24} width={THIN * scale} height={6} rx={3} />
              <rect className="thin" x={200 - half * scale} y={42} width={THIN * scale} height={6} rx={3} />
              <rect className="thin" x={200 + half * scale - THIN * scale} y={42} width={THIN * scale} height={6} rx={3} />
              {/* The thick filament sits in the middle and never moves. */}
              <rect className="thick" x={200 - (THICK / 2) * scale} y={32} width={THICK * scale} height={8} rx={4} />
              {overlap > 0 ? (
                <>
                  <rect className="overlap" x={200 - (THICK / 2) * scale} y={20} width={overlap * scale} height={32} />
                  <rect className="overlap" x={200 + (THICK / 2) * scale - overlap * scale} y={20} width={overlap * scale} height={32} />
                </>
              ) : null}
              <text x={200} y={78} textAnchor="middle">
                {p.sarcomereLength.toFixed(2)} µm between Z discs · {(s.activeForce * 100).toFixed(0)}% active force
              </text>
            </svg>
          </div>
          <p className="sarcap">
            Red is the thick filament, blue the thin ones, and the shaded bands are where they overlap — the
            only places a cross-bridge can form. Drag the length slider and watch the shading, not the numbers.
          </p>

          <div className="regions">
            {['ascending limb', 'plateau', 'descending limb'].map((r) => (
              <div key={r} className={r === s.region ? 'on' : undefined}>{r}</div>
            ))}
          </div>

          {view === 'length' ? (
            <LiveChart
              series={lengthSeries}
              xLabel="Sarcomere length (µm)"
              yLabel="Tension (fraction of maximum)"
              height={260}
              xMin={MIN_LENGTH - 0.05}
              xMax={MAX_LENGTH + 0.05}
              xTickDecimals={1}
              yMin={0}
              marker={p.sarcomereLength}
              caption="Gordon, Huxley and Julian's curve, and the shape of the sarcomere above explains every corner of it. The plateau is where overlap is complete; both limbs are overlap running out, for opposite reasons."
            />
          ) : (
            <LiveChart
              series={velocitySeries}
              xLabel="Shortening velocity (fraction of maximum)"
              yLabel="Force and power"
              height={260}
              xMin={0}
              xMax={1}
              xTickDecimals={1}
              yMin={0}
              marker={p.velocity}
              caption="Hill's hyperbola. Force falls away faster than speed rises, so power — their product — peaks about a third of the way along and is zero at both ends."
            />
          )}

          <div className="stats">
            {[
              ['Total force', `${(s.force * 100).toFixed(0)}%`, 'Active plus passive, as a fraction of maximum'],
              ['Active force', `${(s.activeForce * 100).toFixed(0)}%`, 'From the cross-bridges, which is the part that costs ATP'],
              ['Passive force', `${(s.passiveForce * 100).toFixed(0)}%`, 'From connective tissue. Free, and only appears when stretched'],
              ['Power', s.power.toFixed(2), `Force × velocity. Greatest at ${(s.optimalVelocity * 100).toFixed(0)}% of top speed`],
              ['Summation', `${(s.summation * 100).toFixed(0)}%`, 'How much of full tetanic force this firing rate reaches'],
              ['Force remaining', `${(s.fatigue * 100).toFixed(0)}%`, `After ${p.activityDuration} s under load. 100% means not yet fatigued`],
              ['Region', s.region, 'Which part of the length–tension curve you are standing on'],
              ['Contraction', s.contraction, 'Named from the firing rate and whether the muscle is moving'],
            ].map(([k, v, hint]) => (
              <div key={k}>
                <span>{k}</span>
                <b>{v}</b>
                <small>{hint}</small>
              </div>
            ))}
          </div>

          <details className="math">
            <summary>Engineer mode: the model behind these curves</summary>
            <p>
              The length–tension curve is drawn from filament lengths rather than fitted: a thick filament of
              1.6 µm and thin filaments of 1.0 µm put the plateau between 2.0 and 2.25 µm and zero overlap at
              3.65 µm, which is where the measured curve has them. The force–velocity curve is Hill's equation
              with a = b = 0.25·P₀. Everything else multiplies.
            </p>
            <pre>{`active(L)   trapezoid from filament geometry:
            0     at L ≤ ${MIN_LENGTH}          thin filaments collide
            rises to 1 at L = ${PLATEAU[0]}
            1     on ${PLATEAU[0]}–${PLATEAU[1]} µm        full overlap
            falls to 0 at L = ${MAX_LENGTH}      no overlap left

passive(L)  = 0.52 · (e^(1.9·(L−${OPTIMAL_LENGTH})) − 1),  zero below the optimum

Hill        F(v) = F₀ · (1 − v) / (1 + v/a),   a = ${HILL_A}
            P(v) = F(v) · v · vmax
            peak power at v = √(a² + a) − a ≈ ${(Math.sqrt(HILL_A * HILL_A + HILL_A) - HILL_A).toFixed(2)}

summation   saturating from ${8} Hz to ${45} Hz, twitch ≈ ${0.28} of tetanus
fatigue     fast fibres decay with τ ≈ 95 s, slow fibres far slower

force = active(L)·summation·recruitment·fatigue·fibreStrength
        · Hill(v)  +  passive(L)`}</pre>
            <p className="mute">
              What this leaves out: no calcium kinetics, no series elastic element, and the whole muscle is one
              sarcomere repeated. A real muscle's fibres are at slightly different lengths, which smooths the
              corners of the length–tension curve; a real tendon stretches, which is why a countermovement jump
              beats a standing one. Neither is here.
            </p>
          </details>

          <section className="learn">
            <h3>Try this</h3>
            <ol>
              <li>Drag sarcomere length from 1.3 up to 3.6 and watch the overlap shading in the diagram rather than the numbers. Force is highest exactly where the shaded bands are widest, and zero at both ends for two completely different reasons.</li>
              <li>Load Over-stretched. Active force has halved and the total has barely moved, because passive force is taking over. A stretched muscle feels strong and is doing almost no work.</li>
              <li>Switch to Force–velocity and drag the velocity slider from 0 to 1. Force falls away faster than speed climbs, so power peaks near 0.31 and is zero at both ends — the reason gears exist.</li>
              <li>Go from Single twitches to Unfused tetanus to Optimal length, watching only the summation figure. Frequency is a volume control from about a quarter of maximum force up to all of it.</li>
              <li>Compare Sprinter and Marathoner. The sprinter starts stronger and has given most of it away inside a minute. Then drag time under load out to 300 seconds on each.</li>
            </ol>
          </section>
        </section>
      </div>
    </div>
  );
}
