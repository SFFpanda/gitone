import { useEffect, useMemo, useState } from 'react';
import LiveChart, { type Series } from '../../components/LiveChart';
import ParamSlider from '../../components/ParamSlider';
import SaveExperiment from '../../components/SaveExperiment';
import { takePreload } from '../../api/preload';
import {
  CO2_SOLUBILITY,
  ISOBARS,
  NORMAL_BICARBONATE,
  NORMAL_PCO2,
  PK_CARBONIC,
  isobar,
  summarize,
  type AcidBaseParams,
} from '../../engine/models/acidBase';
import { presets, standard } from './presets';
import '../pharmacokinetics/pk.css';
import './acidbase.css';

export default function AcidBaseSim() {
  const [p, setP] = useState<AcidBaseParams>(standard);
  const [presetId, setPresetId] = useState('normal');
  const [showDiagram, setShowDiagram] = useState(true);

  useEffect(() => {
    const shared = takePreload('acid-base');
    if (shared) {
      setP(shared as unknown as AcidBaseParams);
      setPresetId('custom');
    }
  }, []);

  const set = <K extends keyof AcidBaseParams>(k: K, v: AcidBaseParams[K]) => {
    setP((prev) => ({ ...prev, [k]: v }));
    setPresetId('custom');
  };

  const s = useMemo(() => summarize(p), [p]);

  // The Davenport diagram: bicarbonate against pH, with one line per PCO₂.
  const diagram = useMemo<Series[]>(() => {
    const lines = ISOBARS.map((pco2, i) => {
      const line = isobar(pco2);
      return {
        label: `PCO₂ ${pco2}`,
        x: line.ph,
        y: line.bicarbonate,
        color: pco2 === NORMAL_PCO2 ? 'var(--blue)' : 'var(--line)',
        dashed: pco2 !== NORMAL_PCO2,
        key: i,
      } as Series;
    });
    return lines;
  }, []);

  function copyCsv() {
    const rows = [
      'measure,value,unit',
      `pH,${s.ph.toFixed(3)},`,
      `PCO2,${p.pco2},mmHg`,
      `bicarbonate,${p.bicarbonate},mmol/L`,
      `base_excess,${s.baseExcess.toFixed(1)},mmol/L`,
      `anion_gap,${s.anionGap.toFixed(1)},mmol/L`,
      `corrected_anion_gap,${s.correctedAnionGap.toFixed(1)},mmol/L`,
      `sodium,${p.sodium},mmol/L`,
      `chloride,${p.chloride},mmol/L`,
      `albumin,${p.albumin},g/dL`,
      `primary,${s.primary},`,
      `compensation,${s.compensation},`,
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
  const phClass = s.ph < 7.25 || s.ph > 7.55 ? 'bad' : s.ph < 7.35 || s.ph > 7.45 ? 'warn' : 'ok';

  return (
    <div className="sim">
      <header className="simhead band">
        <div className="wrap">
          <p className="crumb"><a href="#/simulators">← All simulators</a></p>
          <h1>Acid–base balance</h1>
          <p className="sub">
            Four numbers from a blood gas, and a method for reading them. Set the CO₂ and the bicarbonate and
            this will name the disorder, work out whether the compensation is what it ought to be, and tell you
            when a normal-looking value is hiding a second problem.
          </p>
        </div>
      </header>

      <div className="wrap simbody">
        <section className="panel">
          <h3>Blood gas</h3>
          <div className="segmented">
            {presets.map((x) => (
              <button key={x.id} aria-pressed={presetId === x.id} onClick={() => applyPreset(x.id)}>
                {x.name}
              </button>
            ))}
          </div>
          <p className="note">{note ?? 'Custom settings.'}</p>

          <h3>The two levers</h3>
          <ParamSlider label="PCO₂" value={p.pco2} min={10} max={100} step={1} unit="mmHg" normal={[35, 45]} hint="The lungs set this, within minutes" onChange={(v) => set('pco2', v)} />
          <ParamSlider label="Bicarbonate" value={p.bicarbonate} min={4} max={48} step={1} unit="mmol/L" normal={[22, 26]} hint="The kidneys set this, over days" onChange={(v) => set('bicarbonate', v)} />

          <h3>Electrolytes</h3>
          <ParamSlider label="Sodium" value={p.sodium} min={115} max={160} step={1} unit="mmol/L" normal={[135, 145]} onChange={(v) => set('sodium', v)} />
          <ParamSlider label="Chloride" value={p.chloride} min={80} max={125} step={1} unit="mmol/L" normal={[98, 107]} hint="Rises as bicarbonate falls when the gap is normal" onChange={(v) => set('chloride', v)} />
          <ParamSlider label="Albumin" value={p.albumin} min={1} max={5.5} step={0.1} unit="g/dL" normal={[3.5, 5]} hint="Most of the anion gap is albumin. A low one hides a raised gap" onChange={(v) => set('albumin', v)} />

          <label className="check">
            <input type="checkbox" checked={p.chronic} onChange={(e) => set('chronic', e.target.checked)} />
            <span>Chronic — the kidney has had days to respond</span>
          </label>

          <SaveExperiment
            simulatorId="acid-base"
            params={p as unknown as Record<string, number | string | boolean>}
            onLoad={(loaded) => {
              setP(loaded as unknown as AcidBaseParams);
              setPresetId('custom');
            }}
          />
        </section>

        <section className="stage">
          <div className="statusrow">
            <div className={`level ${phClass}`}>
              <b>{s.ph.toFixed(2)}</b>
              <span>pH</span>
              <em>{s.primary === 'normal' ? 'within range' : s.primary}</em>
            </div>
            <div className="playbar">
              <button aria-pressed={showDiagram} onClick={() => setShowDiagram((v) => !v)}>Davenport diagram</button>
              <span className="spacer" />
              <button onClick={copyCsv}>Copy CSV</button>
            </div>
          </div>

          <div className={`verdict ${s.compensation === 'a second disorder' ? 'alert' : ''}`}>
            <h3>{s.primary === 'normal' ? 'No disorder' : s.primary}</h3>
            <p>{s.reading}</p>
            {s.expected ? (
              <p className="expected">
                Expected {s.expected.label}: <b>{s.expected.low.toFixed(0)}–{s.expected.high.toFixed(0)}</b>.
                Actual: <b>{s.expected.actual.toFixed(0)}</b>.{' '}
                {s.compensation === 'appropriate'
                  ? 'That is where it should be, so this is a single disorder with a normal response.'
                  : 'That is outside the predicted range, so something else is going on as well.'}
              </p>
            ) : null}
            {s.notes.length ? (
              <ul>
                {s.notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            ) : null}
          </div>

          {showDiagram ? (
            <LiveChart
              series={[
                ...diagram,
                {
                  // A short cross-hair, so one point is actually visible.
                  label: 'This patient',
                  x: [s.ph - 0.012, s.ph + 0.012],
                  y: [p.bicarbonate, p.bicarbonate],
                  color: 'var(--red)',
                },
              ]}
              xLabel="pH"
              yLabel="Bicarbonate (mmol/L)"
              height={330}
              yMin={0}
              yMax={48}
              xMin={6.85}
              xMax={7.75}
              xTickDecimals={2}
              marker={s.ph}
              caption="Each sloping line is one fixed PCO₂; the solid one is normal at 40. Where the patient sits relative to those lines says which way the problem runs: move along a line and only the metabolic side has changed, move across them and the lungs have."
            />
          ) : null}

          <div className="stats">
            {[
              ['pH', s.ph.toFixed(3), 'Normal 7.35–7.45. Life stops outside about 6.8–7.8'],
              ['PCO₂', `${p.pco2} mmHg`, 'The respiratory half. Normal 35–45'],
              ['Bicarbonate', `${p.bicarbonate} mmol/L`, 'The metabolic half. Normal 22–26'],
              ['Base excess', `${s.baseExcess >= 0 ? '+' : ''}${s.baseExcess.toFixed(1)} mmol/L`, 'The metabolic problem with the CO₂ stripped out. Normal ±2'],
              ['Anion gap', `${s.anionGap.toFixed(1)} mmol/L`, 'Na − (Cl + HCO₃). Normal about 12'],
              ['Corrected gap', `${s.correctedAnionGap.toFixed(1)} mmol/L`, 'Adjusted for albumin. Use this one in a sick patient'],
              ['Delta ratio', s.deltaRatio === null ? '—' : s.deltaRatio.toFixed(2), 'Gap risen ÷ bicarbonate fallen. Near 1 means one acid and nothing else'],
              ['Compensation', s.compensation, 'Whether the other system has responded as predicted'],
            ].map(([k, v, hint]) => (
              <div key={k}>
                <span>{k}</span>
                <b>{v}</b>
                <small>{hint}</small>
              </div>
            ))}
          </div>

          <details className="math">
            <summary>Engineer mode: the model behind this reading</summary>
            <p>
              Henderson–Hasselbalch for the pH, the Van Slyke equation for base excess, and the standard set of
              compensation rules — each one a straight line fitted to what real patients do.
            </p>
            <pre>{`pH   = ${PK_CARBONIC} + log₁₀( HCO₃⁻ / (${CO2_SOLUBILITY} · PCO₂) )        = ${s.ph.toFixed(3)}

BE   = (HCO₃⁻ − ${NORMAL_BICARBONATE}) − 14.8 · (${(7.4).toFixed(2)} − pH)            = ${s.baseExcess.toFixed(1)} mmol/L
AG   = Na⁺ − (Cl⁻ + HCO₃⁻)                            = ${s.anionGap.toFixed(1)} mmol/L
AGc  = AG + 2.5 · (4.0 − albumin)                     = ${s.correctedAnionGap.toFixed(1)} mmol/L

compensation rules
  metabolic acidosis    PCO₂ = 1.5 · HCO₃⁻ + 8 ± 2        (Winter's)
  metabolic alkalosis   PCO₂ = 0.7 · HCO₃⁻ + 20 ± 5
  respiratory acidosis  HCO₃⁻ + 1 per 10 PCO₂  acute
                        HCO₃⁻ + 4 per 10 PCO₂  chronic
  respiratory alkalosis HCO₃⁻ − 2 per 10 PCO₂  acute
                        HCO₃⁻ − 5 per 10 PCO₂  chronic`}</pre>
            <p className="mute">
              One warning the equations cannot give you: the body never overcompensates past neutral. If the pH
              has gone the wrong way for the compensation you are assuming, you are not looking at compensation
              at all — you are looking at a second disorder.
            </p>
          </details>

          <section className="learn">
            <h3>Try this</h3>
            <ol>
              <li>Load Ketoacidosis, then drag the PCO₂ from 22 up to 40 without touching anything else. The verdict flips from “appropriate” to “a second disorder”. A normal CO₂ in a severe metabolic acidosis means the patient is tiring, and it is the sign that they need a ventilator.</li>
              <li>Compare Ketoacidosis with Diarrhoea. Nearly the same pH, but one has a wide anion gap and the other does not — and that single difference is what tells you which one is which.</li>
              <li>Load COPD chronic, then untick “chronic”. Nothing about the patient changed, but the expected bicarbonate does, and so does the verdict. The same gas means different things depending on how long it took to get there.</li>
              <li>Load Hidden anion gap and watch the corrected gap. Then drag albumin back up to 4.0 and see the measured gap become believable again.</li>
              <li>Hold the ratio: set PCO₂ to 80 and bicarbonate to 48. The pH is exactly 7.40 on two deeply abnormal numbers. It is the ratio that is defended, not either value.</li>
            </ol>
          </section>
        </section>
      </div>
    </div>
  );
}
