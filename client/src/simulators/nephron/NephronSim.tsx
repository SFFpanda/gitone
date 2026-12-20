import { useEffect, useMemo, useState } from 'react';
import LiveChart, { type Series } from '../../components/LiveChart';
import ParamSlider from '../../components/ParamSlider';
import SaveExperiment from '../../components/SaveExperiment';
import { takePreload } from '../../api/preload';
import {
  GLUCOSE_TM,
  L_PER_DAY_PER_GFR,
  TAL_FLOOR,
  simulateNephron,
  summarize,
  type NephronParams,
} from '../../engine/models/nephron';
import { presets, standard } from './presets';
import '../pharmacokinetics/pk.css';
import './nephron.css';

export default function NephronSim() {
  const [p, setP] = useState<NephronParams>(standard);
  const [presetId, setPresetId] = useState('normal');
  const [view, setView] = useState<'osmolality' | 'volume'>('osmolality');
  const [compare, setCompare] = useState(true);

  useEffect(() => {
    const shared = takePreload('nephron');
    if (shared) {
      setP(shared as unknown as NephronParams);
      setPresetId('custom');
    }
  }, []);

  const set = <K extends keyof NephronParams>(k: K, v: NephronParams[K]) => {
    setP((prev) => ({ ...prev, [k]: v }));
    setPresetId('custom');
  };

  const path = useMemo(() => simulateNephron(p), [p]);
  const reference = useMemo(() => simulateNephron(standard), []);
  const s = useMemo(() => summarize(p), [p]);

  const series = useMemo<Series[]>(() => {
    const pos = path.map((x) => x.position);
    if (view === 'osmolality') {
      const out: Series[] = [
        { label: 'Tubular fluid', x: pos, y: path.map((x) => x.osmolality), color: 'var(--red)' },
        { label: 'Interstitium', x: pos, y: path.map((x) => x.interstitium), color: 'var(--blue)', dashed: true },
      ];
      if (compare) {
        out.push({
          label: 'Normal fluid',
          x: reference.map((x) => x.position),
          y: reference.map((x) => x.osmolality),
          color: 'var(--mute)',
          dashed: true,
        });
      }
      return out;
    }
    const out: Series[] = [{ label: 'Fluid remaining', x: pos, y: path.map((x) => x.volume), color: 'var(--red)' }];
    if (compare) {
      out.push({
        label: 'Normal',
        x: reference.map((x) => x.position),
        y: reference.map((x) => x.volume),
        color: 'var(--mute)',
        dashed: true,
      });
    }
    return out;
  }, [path, reference, view, compare]);

  function copyCsv() {
    const rows = [
      'segment,position,volume_L_per_day,osmolality_mOsm_per_kg,interstitium_mOsm_per_kg,fraction_remaining',
      ...path.map(
        (x) =>
          `${x.name},${x.position},${x.volume.toFixed(4)},${x.osmolality.toFixed(1)},` +
          `${x.interstitium.toFixed(1)},${x.fractionRemaining.toFixed(5)}`,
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
  const urineClass = s.urineVolume > 5 ? 'bad' : s.urineVolume > 2.5 || s.urineVolume < 0.5 ? 'warn' : 'ok';
  const glucoseThreshold = (GLUCOSE_TM / Math.max(1, p.gfr)) * 100;

  return (
    <div className="sim">
      <header className="simhead band">
        <div className="wrap">
          <p className="crumb"><a href="#/simulators">← All simulators</a></p>
          <h1>The nephron</h1>
          <p className="sub">
            A kidney does not decide how much urine to make. It filters 180 litres a day and then takes almost
            all of it back, and the urine is whatever each segment failed to reclaim. Follow one nephron's worth
            of fluid down the tubule and watch where the volume goes and what happens to its strength.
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

          <h3>Filtration</h3>
          <ParamSlider label="GFR" value={p.gfr} min={5} max={200} step={5} unit="mL/min" normal={[90, 140]} hint="Everything downstream works on what this delivers" onChange={(v) => set('gfr', v)} />
          <ParamSlider label="Plasma osmolality" value={p.plasmaOsm} min={250} max={330} step={1} unit="mOsm/kg" normal={[275, 295]} onChange={(v) => set('plasmaOsm', v)} />
          <ParamSlider label="Plasma glucose" value={p.plasmaGlucose} min={60} max={800} step={10} unit="mg/dL" normal={[70, 110]} hint={`Spills into the urine above ${glucoseThreshold.toFixed(0)} mg/dL at this GFR`} onChange={(v) => set('plasmaGlucose', v)} />

          <h3>The segments</h3>
          <ParamSlider label="Proximal reabsorption" value={p.proximalFunction} min={0.3} max={0.9} step={0.01} normal={[0.6, 0.72]} hint="Bulk work, salt and water together. Normally two thirds" onChange={(v) => set('proximalFunction', v)} />
          <ParamSlider label="Loop function" value={p.loopFunction} min={0} max={1} step={0.05} normal={[0.9, 1]} hint="Lowered by a loop diuretic. Also destroys the medullary gradient" onChange={(v) => set('loopFunction', v)} />
          <ParamSlider label="Distal function" value={p.distalFunction} min={0} max={1} step={0.05} normal={[0.9, 1]} hint="Lowered by a thiazide" onChange={(v) => set('distalFunction', v)} />
          <ParamSlider label="Medullary gradient" value={p.medullaryOsm} min={300} max={1400} step={25} unit="mOsm/kg" normal={[1000, 1300]} hint="The ceiling on how strong the urine can ever be" onChange={(v) => set('medullaryOsm', v)} />

          <h3>The hormones</h3>
          <ParamSlider label="ADH" value={p.adh} min={0} max={1} step={0.02} normal={[0.3, 0.7]} hint="Opens water channels in the collecting duct. Handles water, not salt" onChange={(v) => set('adh', v)} />
          <ParamSlider label="Aldosterone" value={p.aldosterone} min={0} max={1} step={0.05} normal={[0.4, 0.8]} hint="Reclaims the last of the sodium" onChange={(v) => set('aldosterone', v)} />

          <SaveExperiment
            simulatorId="nephron"
            params={p as unknown as Record<string, number | string | boolean>}
            onLoad={(loaded) => {
              setP(loaded as unknown as NephronParams);
              setPresetId('custom');
            }}
          />
        </section>

        <section className="stage">
          <div className="statusrow">
            <div className={`level ${urineClass}`}>
              <b>{s.urineVolume < 1 ? (s.urineVolume * 1000).toFixed(0) : s.urineVolume.toFixed(1)}</b>
              <span>{s.urineVolume < 1 ? 'mL/day' : 'L/day'}</span>
              <em>{s.urineOsmolality.toFixed(0)} mOsm/kg · {s.concentrating}</em>
            </div>
            <div className="playbar">
              <button aria-pressed={view === 'osmolality'} onClick={() => setView('osmolality')}>Strength</button>
              <button aria-pressed={view === 'volume'} onClick={() => setView('volume')}>Volume</button>
              <button aria-pressed={compare} onClick={() => setCompare((v) => !v)}>Compare</button>
              <span className="spacer" />
              <button onClick={copyCsv}>Copy CSV</button>
            </div>
          </div>

          <LiveChart
            series={series}
            xLabel="Distance along the nephron"
            yLabel={view === 'osmolality' ? 'Osmolality (mOsm/kg)' : 'Fluid remaining (L/day)'}
            height={320}
            yMin={0}
            xMin={0}
            xMax={1}
            xTickDecimals={2}
            rules={view === 'osmolality' ? [{ at: p.plasmaOsm, label: 'plasma' }] : undefined}
            caption={
              view === 'osmolality'
                ? 'The solid line is the fluid in the tubule, the dashed blue one is the interstitium outside it. Fluid can only be concentrated where the interstitium is stronger than it is, which is why everything depends on the medulla.'
                : 'Where the water goes. The proximal tubule takes two thirds of it before anything clever happens; the collecting duct makes the final decision. Note the vertical scale — the urine is a sliver of what was filtered.'
            }
          />

          <table className="tubule">
            <thead>
              <tr>
                <th>Segment</th>
                <th>Fluid left</th>
                <th>% of filtered</th>
                <th>Strength</th>
              </tr>
            </thead>
            <tbody>
              {path.map((x) => (
                <tr key={x.name}>
                  <td>
                    {x.name}
                    <small>{x.what}</small>
                  </td>
                  <td>{x.volume >= 1 ? `${x.volume.toFixed(1)} L` : `${(x.volume * 1000).toFixed(0)} mL`}</td>
                  <td>{(x.fractionRemaining * 100).toFixed(x.fractionRemaining < 0.01 ? 2 : 1)}%</td>
                  <td>{x.osmolality.toFixed(0)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className={`verdict ${s.urineVolume > 5 ? 'alert' : ''}`}>
            <h3>Reading</h3>
            <p>{s.reading}</p>
            {s.notes.length ? (
              <ul>
                {s.notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            ) : null}
          </div>

          <div className="stats">
            {[
              ['Filtered', `${s.filtered.toFixed(0)} L/day`, `GFR × ${L_PER_DAY_PER_GFR} — about 180 L normally`],
              ['Urine', s.urineVolume >= 1 ? `${s.urineVolume.toFixed(2)} L/day` : `${(s.urineVolume * 1000).toFixed(0)} mL/day`, 'Normal is 1 to 2 litres'],
              ['Urine osmolality', `${s.urineOsmolality.toFixed(0)} mOsm/kg`, 'Can range from 50 to 1200 in a healthy kidney'],
              ['Solute excreted', `${s.soluteExcreted.toFixed(0)} mOsm/day`, 'Normal is 600 to 900, and it is set by diet'],
              ['Fractional excretion', `${(s.fractionalExcretion * 100).toFixed(2)}%`, 'Of the water filtered. Over 99% is normally reclaimed'],
              ['Free water clearance', `${s.freeWaterClearance >= 0 ? '+' : ''}${s.freeWaterClearance.toFixed(2)} L/day`, 'Negative means water is being kept back'],
              ['Medullary gradient', `${s.effectiveMedullaryOsm.toFixed(0)} mOsm/kg`, 'What the loop actually managed to build'],
              ['Glucose lost', `${s.glucoseLost.toFixed(0)} g/day`, `Nothing until blood glucose passes ${glucoseThreshold.toFixed(0)} mg/dL`],
            ].map(([k, v, hint]) => (
              <div key={k}>
                <span>{k}</span>
                <b>{v}</b>
                <small>{hint}</small>
              </div>
            ))}
          </div>

          <details className="math">
            <summary>Engineer mode: the model behind this tubule</summary>
            <p>
              Each segment is a compartment, and the fluid is carried from one to the next. Two things are
              tracked separately the whole way down: the salt, which the tubule can pump, and the solute it
              cannot — glucose past the transport maximum. Keeping them apart is what makes osmotic diuresis
              fall out of the model instead of having to be written into it.
            </p>
            <pre>{`filtered     V = GFR · ${L_PER_DAY_PER_GFR}                               = ${s.filtered.toFixed(0)} L/day

proximal     salt ← salt · (1 − ${p.proximalFunction.toFixed(2)})          salt and water together,
             V ← (salt + other) / plasma            so the strength is unchanged

descending   V ← (salt + other) / medulla           water out, salt cannot follow

ascending    salt ← salt − loop · (salt − ${TAL_FLOOR}·V)      salt out, water cannot follow
             V unchanged                            the only diluting segment

distal       salt ← salt − 0.5 · distal · (salt − 50·V)

collecting   salt ← salt · (1 − 0.3 · aldosterone)
             osm  ← dilute + ADH · (medulla − dilute)
             V    ← (salt + other) / osm            = ${s.urineVolume.toFixed(2)} L/day

medulla      = plasma + (gradient − plasma) · loop · washout   = ${s.effectiveMedullaryOsm.toFixed(0)} mOsm/kg
glucose Tm   = ${GLUCOSE_TM} mg/min, so spilling starts at ${glucoseThreshold.toFixed(0)} mg/dL`}</pre>
            <p className="mute">
              Two honest limits. This is one nephron, so a low GFR here means one nephron filtering slowly,
              whereas a real diseased kidney has fewer nephrons each carrying more — which is why those
              patients pass a normal volume of urine stuck near plasma strength. And urea, which does about a
              third of the real medullary gradient's work, is rolled into the gradient rather than recycled.
            </p>
          </details>

          <section className="learn">
            <h3>Try this</h3>
            <ol>
              <li>Switch to the Volume view and look at the vertical scale. Two thirds of the water is gone before the loop is even reached. Every hormone in this simulator is arguing over the last few per cent.</li>
              <li>Drag ADH from 0 to 1 and watch the urine go from 14 litres to half a litre — while the solute excreted barely moves. ADH handles water, not salt, and that distinction is most of renal physiology.</li>
              <li>Set ADH to 1, then drag the medullary gradient down to 400. The urine gets dilute again. The kidney can never concentrate past the gradient it has built, however much hormone is shouting at it.</li>
              <li>Load Furosemide and watch two things fail at once: the ascending limb stops diluting, and the gradient it was building collapses. That double hit is why loop diuretics are the strongest ones there are.</li>
              <li>Load Uncontrolled diabetes and look at the ascending limb in the Strength view. Normally the fluid leaves there at 100 mOsm/kg; here it cannot get below about 150, because glucose cannot be pumped out. The water it holds is the polyuria.</li>
            </ol>
          </section>
        </section>
      </div>
    </div>
  );
}
