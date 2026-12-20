import { useEffect, useMemo, useState } from 'react';
import LiveChart, { type Series } from '../../components/LiveChart';
import ParamSlider from '../../components/ParamSlider';
import SaveExperiment from '../../components/SaveExperiment';
import { takePreload } from '../../api/preload';
import {
  THRESHOLD,
  simulateSynapse,
  summarize,
  type SynapseParams,
} from '../../engine/models/synapse';
import { presets } from './presets';
import '../pharmacokinetics/pk.css';
import './synapse.css';

export default function SynapseSim() {
  const [p, setP] = useState<SynapseParams>(presets.find((x) => x.id === 'myasthenia')!.params);
  const [presetId, setPresetId] = useState('myasthenia');
  const [showAch, setShowAch] = useState(false);

  useEffect(() => {
    const shared = takePreload('synapse');
    if (shared) {
      setP(shared as unknown as SynapseParams);
      setPresetId('custom');
    }
  }, []);

  const set = <K extends keyof SynapseParams>(k: K, v: SynapseParams[K]) => {
    setP((prev) => ({ ...prev, [k]: v }));
    setPresetId('custom');
  };

  const trace = useMemo(() => simulateSynapse(p), [p]);
  const s = useMemo(() => summarize(p), [p]);

  const t = trace.map((x) => x.t);
  const duration = t.length ? t[t.length - 1] : 1;

  const series = useMemo<Series[]>(() => {
    const out: Series[] = [
      { label: 'Endplate potential (mV)', x: t, y: trace.map((x) => x.epp), color: 'var(--red)' },
    ];
    if (showAch) {
      // Scaled onto the same axis so the two can be compared by eye: the
      // point is the shape, not the units.
      const peak = Math.max(1, ...trace.map((x) => x.acetylcholine));
      out.push({
        label: 'Acetylcholine (scaled)',
        x: t,
        y: trace.map((x) => (x.acetylcholine / peak) * Math.max(THRESHOLD * 2, s.firstEpp)),
        color: 'var(--blue)',
        dashed: true,
      });
    }
    return out;
  }, [trace, t, showAch, s.firstEpp]);

  // The twitch of each impulse, which is what a train-of-four actually
  // measures. Anything the model marked as released is one impulse.
  const twitches = useMemo(() => {
    const out: { epp: number; twitch: number; fired: boolean }[] = [];
    let armed = true;
    let best = { epp: 0, twitch: 0, fired: false };
    for (const x of trace) {
      if (x.released > 0.01) armed = true;
      if (armed && x.epp > best.epp) best = { epp: x.epp, twitch: x.twitch, fired: x.fired };
      if (armed && best.epp > 0 && x.epp < best.epp * 0.4) {
        out.push(best);
        best = { epp: 0, twitch: 0, fired: false };
        armed = false;
      }
    }
    if (best.epp > 0) out.push(best);
    return out.slice(0, 12);
  }, [trace]);

  function copyCsv() {
    const rows = [
      'time_ms,calcium,pool,acetylcholine,occupancy,epp_mV,twitch,fired',
      ...trace
        .filter((_, i) => i % 4 === 0)
        .map(
          (x) =>
            `${x.t.toFixed(2)},${x.calcium.toFixed(3)},${x.pool.toFixed(3)},${x.acetylcholine.toFixed(2)},` +
            `${x.occupancy.toFixed(4)},${x.epp.toFixed(3)},${x.twitch.toFixed(4)},${x.fired ? 1 : 0}`,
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
  const level = s.pattern === 'normal' ? 'ok' : s.pattern === 'block' ? 'bad' : 'warn';
  const ratioLabel =
    s.pattern === 'block' ? 'blocked' : s.trainOfFourRatio >= 1.1 ? 'facilitation' : s.trainOfFourRatio < 0.9 ? 'fade' : 'no fade';

  return (
    <div className="sim">
      <header className="simhead band">
        <div className="wrap">
          <p className="crumb"><a href="#/simulators">← All simulators</a></p>
          <h1>The neuromuscular junction</h1>
          <p className="sub">
            Every impulse that reaches this synapse releases about four times the transmitter needed to fire
            the muscle. That margin is the safety factor, and almost every disease and drug here is a different
            way of eating into it. Nothing fails until the margin is gone — which is why a myasthenic patient is
            fine at breakfast and cannot hold their eyes open by dinner. Run a train through it and the fade
            appears on its own.
          </p>
        </div>
      </header>

      <div className="wrap simbody">
        <section className="panel">
          <h3>Patient and drug</h3>
          <div className="segmented">
            {presets.map((x) => (
              <button key={x.id} aria-pressed={presetId === x.id} onClick={() => applyPreset(x.id)}>
                {x.name}
              </button>
            ))}
          </div>
          <p className="note">{note ?? 'Custom settings.'}</p>

          <h3>Stimulus</h3>
          <ParamSlider label="Frequency" value={p.frequency} min={0.5} max={100} step={0.5} unit="Hz" normal={[2, 2]} hint="Train-of-four is 2 Hz; tetanic testing is 50" onChange={(v) => set('frequency', v)} />
          <ParamSlider label="Impulses" value={p.impulses} min={1} max={60} step={1} normal={[4, 4]} hint="Four is the standard train" onChange={(v) => set('impulses', v)} />

          <h3>Before the cleft</h3>
          <ParamSlider label="Calcium entry" value={p.calciumEntry} min={0} max={2} step={0.05} unit="×" normal={[0.8, 1.2]} hint="Lambert–Eaton and magnesium lower it" onChange={(v) => set('calciumEntry', v)} />
          <ParamSlider label="Release machinery" value={p.releaseMachinery} min={0} max={1.5} step={0.02} unit="×" normal={[0.9, 1.1]} hint="Botulinum toxin cuts the proteins that let a vesicle fuse" onChange={(v) => set('releaseMachinery', v)} />

          <h3>After the cleft</h3>
          <ParamSlider label="Receptor density" value={p.receptorDensity} min={0} max={1.5} step={0.02} unit="×" normal={[0.85, 1.15]} hint="Myasthenia gravis destroys them. Under about 0.3 the margin is gone" onChange={(v) => set('receptorDensity', v)} />
          <ParamSlider label="Competitive blocker" value={p.competitiveBlocker} min={0} max={6} step={0.1} unit="× Ki" normal={[0, 0.05]} hint="Curare, rocuronium. Sits on the receptor and can be out-competed" onChange={(v) => set('competitiveBlocker', v)} />
          <ParamSlider label="Esterase activity" value={p.esterase} min={0.02} max={3} step={0.02} unit="×" normal={[0.8, 1.2]} hint="Neostigmine lowers it to about 0.2; a nerve agent to nearly nothing" onChange={(v) => set('esterase', v)} />

          <SaveExperiment
            simulatorId="synapse"
            params={p as unknown as Record<string, number | string | boolean>}
            onLoad={(loaded) => {
              setP(loaded as unknown as SynapseParams);
              setPresetId('custom');
            }}
          />
        </section>

        <section className="stage">
          <div className="statusrow">
            <div className={`level ${level}`}>
              <b>{s.trainOfFourRatio.toFixed(2)}</b>
              <span>train-of-four ratio</span>
              <em>{ratioLabel}</em>
            </div>
            <div className="playbar">
              <button aria-pressed={showAch} onClick={() => setShowAch((v) => !v)}>Show transmitter</button>
              <span className="spacer" />
              <button onClick={copyCsv}>Copy CSV</button>
            </div>
          </div>

          <div className={`verdict ${level === 'bad' ? 'alert' : ''}`}>
            <h3>{s.pattern === 'normal' ? 'no fade' : s.pattern}</h3>
            <p>{s.reading}</p>
            {s.notes.length ? (
              <ul>
                {s.notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            ) : null}
          </div>

          <div className="twitches">
            {twitches.map((x, i) => (
              <div key={i}>
                <span>{(x.twitch * 100).toFixed(0)}%</span>
                <i className={x.fired ? undefined : 'failed'} style={{ height: `${Math.max(1, x.twitch * 100)}%` }} />
                <span>{i + 1}</span>
              </div>
            ))}
          </div>
          <p className="twitchcap">
            The twitch of each impulse in the train — what a nerve stimulator shows you. Red means the endplate
            potential cleared threshold for the average fibre; grey means it did not, and only the most
            excitable fibres answered. The ratio above compares the fourth with the first.
          </p>

          <div className="chain">
            {[
              ['Calcium', `${Math.max(...trace.map((x) => x.calcium)).toFixed(2)}×`, 'Peak residual in the terminal', p.calciumEntry < 0.6],
              ['Vesicle pool', `${(Math.min(...trace.map((x) => x.pool)) * 100).toFixed(0)}%`, 'Lowest the store fell to', p.releaseMachinery < 0.5],
              ['Receptors', `${(p.receptorDensity * 100).toFixed(0)}%`, 'Of a normal endplate', p.receptorDensity < 0.5],
              ['Occupancy', `${(Math.max(...trace.map((x) => x.occupancy)) * 100).toFixed(0)}%`, 'Peak bound at any moment', false],
              ['Endplate potential', `${s.firstEpp.toFixed(1)} mV`, `Threshold is ${THRESHOLD} mV`, s.firstEpp < THRESHOLD * 1.5],
              ['Safety factor', `${s.safetyFactor.toFixed(2)}×`, 'Normally about four', s.safetyFactor < 1.6],
            ].map(([k, v, hint, weak]) => (
              <div key={k as string} className={weak ? 'weak' : undefined}>
                <span>{k as string}</span>
                <b>{v as string}</b>
                <small>{hint as string}</small>
              </div>
            ))}
          </div>

          <LiveChart
            series={series}
            xLabel="Time (ms)"
            yLabel="Endplate potential (mV)"
            height={260}
            xMin={0}
            xMax={duration}
            xTickDecimals={0}
            yMin={0}
            rules={[{ at: THRESHOLD, label: `threshold ${THRESHOLD} mV` }]}
            caption="Each spike is one impulse. What matters is not how far they fall but whether they stay above the line: a healthy junction runs down just as much and never crosses it."
          />

          <div className="stats">
            {[
              ['First twitch', `${(s.firstTwitch * 100).toFixed(0)}%`, 'Share of the muscle that fired on the first impulse'],
              ['Fourth twitch', `${(s.fourthTwitch * 100).toFixed(0)}%`, 'And on the fourth. The pair a clinic compares'],
              ['Train-of-four ratio', s.trainOfFourRatio.toFixed(2), 'Under 0.9 is fade. Over 1.1 is facilitation'],
              ['First endplate potential', `${s.firstEpp.toFixed(1)} mV`, `Threshold is ${THRESHOLD} mV`],
              ['Fourth endplate potential', `${s.fourthEpp.toFixed(1)} mV`, 'Lower in everyone — the question is whether it still clears'],
              ['Safety factor', `${s.safetyFactor.toFixed(2)}×`, 'First endplate potential over threshold. Normally about four'],
              ['Above threshold', `${s.firedCount} of ${p.impulses}`, 'Impulses that cleared threshold for the average fibre'],
              ['Pattern', s.pattern === 'normal' ? 'no fade' : s.pattern, 'Read from the twitches, not from the endplate potentials'],
            ].map(([k, v, hint]) => (
              <div key={k}>
                <span>{k}</span>
                <b>{v}</b>
                <small>{hint}</small>
              </div>
            ))}
          </div>

          <details className="math">
            <summary>Engineer mode: the model behind this junction</summary>
            <p>
              A chain of four stages, stepped at 0.05 ms. Calcium accumulates and decays; it sets how many
              vesicles of a finite pool go; the transmitter they dump binds receptors and is hydrolysed; the
              occupancy becomes a depolarisation, and the depolarisation becomes a twitch. Fade is not written
              in anywhere. It falls out of a depleting pool meeting a threshold.
            </p>
            <pre>{`calcium:     dCa/dt = −Ca/${120} ,  Ca += entry on each impulse
release:     p = ${0.25} · machinery · Ca · (1 + ${1.1}·residual)
             quanta = p · pool · ${300}
pool:        dpool/dt = (1 − pool)/${900} − quanta/${300}

cleft:       dACh/dt = pending/${0.35} − ${1.4}·esterase·ACh
occupancy:   ACh / (ACh + Kd·(1 + blocker))          competitive
             Kd = ${22}
desensitise: dD/dt = ${0.02}·occupancy·(1−D) − ${0.0024}·D

endplate:    EPP = ${0.62} · occupancy · (1−D) · receptors · quanta
twitch:      share of fibres whose threshold is cleared,
             a logistic over a ${18}% spread about ${10} mV`}</pre>
            <p className="mute">
              What this leaves out: one endplate stands in for a whole muscle, the fibres differ only in
              threshold, and the pool refills from an infinite reserve. It will not give you a real
              train-of-four number for a real dose of rocuronium. It will tell you why a blocked receptor can
              be reversed and an empty cleft cannot.
            </p>
          </details>

          <section className="learn">
            <h3>Try this</h3>
            <ol>
              <li>Start on Healthy junction and watch the endplate potentials fall by about a quarter across the train while every twitch stays at 100%. Now load Myasthenia gravis: the same rundown, and the muscle fades. The disease did not add fade, it removed the margin.</li>
              <li>With Myasthenia loaded, drag esterase activity down towards 0.2. The receptors are still gone and the twitch comes back anyway — that is pyridostigmine, and it is why the treatment works without touching the cause.</li>
              <li>Load Lambert–Eaton, slow, then Lambert–Eaton, tetanic. The same patient gets stronger through a fast train. Try 50 Hz on the myasthenic patient and you get the opposite. One test, two diseases, opposite answers.</li>
              <li>Load Curare and then Curare, reversed. Now load Botulinum toxin and try the same esterase trick: nothing. A blocked receptor can be out-competed; an empty cleft has nothing to compete with.</li>
              <li>Load Nerve agent and look at the first few impulses against the last. Too much transmitter paralyses as surely as too little, because receptors held open stop answering.</li>
            </ol>
          </section>
        </section>
      </div>
    </div>
  );
}
