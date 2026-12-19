import { useEffect, useMemo, useState } from 'react';
import LiveChart, { type Series } from '../../components/LiveChart';
import { takePreload } from '../../api/preload';
import SaveExperiment from '../../components/SaveExperiment';
import ParamSlider from '../../components/ParamSlider';
import {
  HILL_N,
  HUFNER,
  P50_REFERENCE,
  SOLUBILITY,
  alveolarPo2,
  simulateOxygen,
  summarize,
  type OxygenParams,
} from '../../engine/models/oxygen';
import { presets, standard } from './presets';
import '../pharmacokinetics/pk.css';
import './oxygen.css';

export default function OxygenSim() {
  const [p, setP] = useState<OxygenParams>(standard);
  const [presetId, setPresetId] = useState('normal');

  // A shared link leaves its settings behind for us to pick up.
  useEffect(() => {
    const shared = takePreload('oxygen-curve');
    if (shared) {
      setP(shared as unknown as OxygenParams);
      setPresetId('custom');
    }
  }, []);
  const [compare, setCompare] = useState(true);
  const [showContent, setShowContent] = useState(false);

  const set = <K extends keyof OxygenParams>(k: K, v: OxygenParams[K]) => {
    setP((prev) => ({ ...prev, [k]: v }));
    setPresetId('custom');
  };

  const curve = useMemo(() => simulateOxygen(p), [p]);
  const reference = useMemo(() => simulateOxygen(standard), []);
  const s = useMemo(() => summarize(p), [p]);

  const satSeries: Series[] = [{ label: 'This blood', x: curve.po2, y: curve.sat, color: 'var(--red)' }];
  if (compare) satSeries.push({ label: 'Standard curve', x: reference.po2, y: reference.sat, color: 'var(--blue)', dashed: true });

  const contentSeries: Series[] = [{ label: 'This blood', x: curve.po2, y: curve.content, color: 'var(--red)' }];
  if (compare) contentSeries.push({ label: 'Standard', x: reference.po2, y: reference.content, color: 'var(--blue)', dashed: true });

  function copyCsv() {
    const rows = [
      'po2_mmHg,saturation_percent,content_mL_per_dL',
      ...curve.po2.map((x, i) => `${x.toFixed(2)},${curve.sat[i].toFixed(3)},${curve.content[i].toFixed(4)}`),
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
  const shiftWord = s.shift === 'none' ? 'No shift' : `Shifted ${s.shift}`;
  const satClass = s.arterialSat < 90 ? 'bad' : s.arterialSat < 95 ? 'warn' : 'ok';

  return (
    <div className="sim">
      <header className="simhead band">
        <div className="wrap">
          <p className="crumb"><a href="#/simulators">← All simulators</a></p>
          <h1>Oxygen dissociation curve</h1>
          <p className="sub">
            How tightly haemoglobin holds oxygen, and what makes it let go. Shift the curve with pH, CO₂,
            temperature and 2,3-BPG, then watch what that does to the oxygen actually delivered to the tissues.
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

          <h3>The four shifters</h3>
          <ParamSlider label="pH" value={p.ph} min={6.9} max={7.8} step={0.01} normal={[7.35, 7.45]} hint="Acid shifts the curve right (Bohr effect)" onChange={(v) => set('ph', v)} />
          <ParamSlider label="PCO₂" value={p.pco2} min={15} max={90} step={1} unit="mmHg" normal={[35, 45]} hint="Also lowers alveolar oxygen" onChange={(v) => set('pco2', v)} />
          <ParamSlider label="Temperature" value={p.temp} min={30} max={42} step={0.5} unit="°C" normal={[36.5, 37.5]} onChange={(v) => set('temp', v)} />
          <ParamSlider label="2,3-BPG" value={p.bpg} min={0} max={10} step={0.5} unit="mmol/L" normal={[4, 6]} hint="Rises at altitude, falls in stored blood" onChange={(v) => set('bpg', v)} />

          <h3>The blood</h3>
          <ParamSlider label="Haemoglobin" value={p.hemoglobin} min={3} max={20} step={0.5} unit="g/dL" normal={[12, 17]} hint="Sets how much oxygen can be carried at all" onChange={(v) => set('hemoglobin', v)} />
          <ParamSlider label="Carbon monoxide bound" value={p.carboxy * 100} min={0} max={60} step={1} unit="%" hint="Blocks binding sites without changing saturation" onChange={(v) => set('carboxy', v / 100)} />

          <h3>The air</h3>
          <ParamSlider label="Inspired oxygen" value={p.fio2 * 100} min={10} max={100} step={1} unit="%" normal={[20, 22]} hint="21% is room air" onChange={(v) => set('fio2', v / 100)} />
          <ParamSlider label="Barometric pressure" value={p.barometric} min={250} max={790} step={10} unit="mmHg" normal={[700, 780]} hint="760 at sea level, about 400 at 5000 m" onChange={(v) => set('barometric', v)} />

          <SaveExperiment
            simulatorId="oxygen-curve"
            params={p as unknown as Record<string, number | string | boolean>}
            onLoad={(loaded) => {
              setP(loaded as unknown as OxygenParams);
              setPresetId('custom');
            }}
          />
        </section>

        <section className="stage">
          <div className="statusrow">
            <div className={`level ${satClass}`}>
              <b>{s.p50.toFixed(1)}</b>
              <span>mmHg P50</span>
              <em>{shiftWord} · arterial {s.arterialSat.toFixed(0)}%</em>
            </div>
            <div className="playbar">
              <button aria-pressed={compare} onClick={() => setCompare((v) => !v)}>Compare</button>
              <button aria-pressed={showContent} onClick={() => setShowContent((v) => !v)}>Content curve</button>
              <span className="spacer" />
              <button onClick={copyCsv}>Copy CSV</button>
            </div>
          </div>

          <LiveChart
            series={satSeries}
            xLabel="PO₂ (mmHg)"
            yLabel="Saturation (%)"
            height={330}
            yMin={0}
            yMax={100}
            rules={[
              { at: s.arterialSat, label: `arterial ${s.arterialSat.toFixed(0)}%` },
              { at: s.venousSat, label: `venous ${s.venousSat.toFixed(0)}%` },
            ]}
            caption="Hover anywhere on the curve to read the saturation at that oxygen tension. The two dashed lines are where arterial and mixed venous blood sit."
          />

          {showContent ? (
            <LiveChart
              series={contentSeries}
              xLabel="PO₂ (mmHg)"
              yLabel="Oxygen content (mL/dL)"
              height={240}
              yMin={0}
              caption="The same curve in the units that matter. Anaemia and carbon monoxide flatten this one while leaving the saturation curve untouched."
            />
          ) : null}

          <div className="stats">
            {[
              ['P50', `${s.p50.toFixed(1)} mmHg`, `Standard is ${P50_REFERENCE}. Higher means oxygen is released more easily`],
              ['Alveolar PO₂', `${s.pAo2.toFixed(0)} mmHg`, 'From the alveolar gas equation'],
              ['Arterial PO₂', `${s.arterialPo2.toFixed(0)} mmHg`, 'A few mmHg below alveolar, from normal shunt'],
              ['Arterial saturation', `${s.arterialSat.toFixed(1)}%`, 'What a pulse oximeter would show'],
              ['Arterial content', `${s.arterialContent.toFixed(1)} mL/dL`, 'Oxygen actually carried. Normal is about 20'],
              ['Venous PO₂', `${s.venousPo2.toFixed(0)} mmHg`, 'Normal is about 40. Higher means easier unloading'],
              ['Venous saturation', `${s.venousSat.toFixed(0)}%`, 'Normal is about 75%'],
              ['Oxygen delivery', `${s.deliveryPerMinute.toFixed(0)} mL/min`, 'At a cardiac output of 5 L/min. Normal is about 1000'],
            ].map(([k, v, hint]) => (
              <div key={k}>
                <span>{k}</span>
                <b>{v}</b>
                <small>{hint}</small>
              </div>
            ))}
          </div>

          <details className="math">
            <summary>Engineer mode: the model behind this curve</summary>
            <p>
              A Hill equation for the binding, with the four modifiers applied to P50 as multiplicative
              Severinghaus corrections, and the alveolar gas equation for what reaches the lung.
            </p>
            <pre>{`SO₂  = 100 · (PO₂/P50)^n / (1 + (PO₂/P50)^n)          n = ${HILL_N}

P50  = ${P50_REFERENCE} · 10^(−0.48·(pH − 7.40))
          · 10^(0.06·log₁₀(PCO₂/40))
          · 10^(0.024·(T − 37))
          · 10^(0.075·(BPG − 5))                      = ${s.p50.toFixed(2)} mmHg

CaO₂ = ${HUFNER} · Hb · (1 − HbCO) · SO₂/100 + ${SOLUBILITY} · PO₂   = ${s.arterialContent.toFixed(2)} mL/dL
PAO₂ = FiO₂·(Pb − 47) − PCO₂/RQ                       = ${alveolarPo2(p).toFixed(1)} mmHg`}</pre>
            <p className="mute">
              The curve is evaluated at 241 points from 0 to 120 mmHg. No numerical integration is needed:
              this one is a closed-form equation, unlike the other simulators.
            </p>
          </details>

          <section className="learn">
            <h3>Try this</h3>
            <ol>
              <li>Set haemoglobin to 7.5 g/dL. The curve does not move and saturation still reads 97%, but content halves. A pulse oximeter cannot see anaemia at all.</li>
              <li>Set carbon monoxide to 40%. Same story, and worse: the oximeter reads normal while a third of the carrying capacity has gone. Turn on the content curve to see what is really happening.</li>
              <li>Build an exercising muscle by hand: pH 7.25, PCO₂ 55, temperature 40, BPG 7. Watch venous PO₂ rise, which means more oxygen was handed over.</li>
              <li>Drop barometric pressure to 400 mmHg, about 5000 m. Then raise BPG towards 8, the way the body adapts over days at altitude, and see how much it helps.</li>
              <li>Raise inspired oxygen from 21% to 100%. Saturation barely improves past 95%: the top of the curve is flat, so extra oxygen mostly ends up dissolved.</li>
            </ol>
          </section>
        </section>
      </div>
    </div>
  );
}
