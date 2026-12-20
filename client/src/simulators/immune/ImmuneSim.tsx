import { useEffect, useMemo, useState } from 'react';
import LiveChart, { type Series } from '../../components/LiveChart';
import ParamSlider from '../../components/ParamSlider';
import SaveExperiment from '../../components/SaveExperiment';
import { takePreload } from '../../api/preload';
import {
  DETECTION_LIMIT,
  simulateImmune,
  summarize,
  type ImmuneParams,
} from '../../engine/models/immune';
import { presets } from './presets';
import '../pharmacokinetics/pk.css';
import './immune.css';

export default function ImmuneSim() {
  const [p, setP] = useState<ImmuneParams>(presets.find((x) => x.id === 'secondary')!.params);
  const [presetId, setPresetId] = useState('secondary');
  const [compare, setCompare] = useState(true);
  const [logPathogen, setLogPathogen] = useState(true);

  useEffect(() => {
    const shared = takePreload('immune');
    if (shared) {
      setP(shared as unknown as ImmuneParams);
      setPresetId('custom');
    }
  }, []);

  const set = <K extends keyof ImmuneParams>(k: K, v: ImmuneParams[K]) => {
    setP((prev) => ({ ...prev, [k]: v }));
    setPresetId('custom');
  };

  const trace = useMemo(() => simulateImmune(p), [p]);
  const s = useMemo(() => summarize(p), [p]);
  // The same challenge in a host with no memory at all, for comparison.
  const naive = useMemo(() => simulateImmune({ ...p, priorMemory: 0 }), [p]);
  const naiveSummary = useMemo(() => summarize({ ...p, priorMemory: 0 }), [p]);

  const t = trace.map((x) => x.t);
  const lg = (v: number) => Math.log10(Math.max(0.1, v));

  const pathogenSeries = useMemo<Series[]>(() => {
    const out: Series[] = [
      {
        label: logPathogen ? 'Pathogen (log₁₀)' : 'Pathogen',
        x: t,
        y: trace.map((x) => (logPathogen ? lg(x.pathogen) : x.pathogen)),
        color: 'var(--red)',
      },
    ];
    if (compare && p.priorMemory > 0) {
      out.push({
        label: 'Pathogen in a naive host',
        x: naive.map((x) => x.t),
        y: naive.map((x) => (logPathogen ? lg(x.pathogen) : x.pathogen)),
        color: 'var(--mute)',
        dashed: true,
      });
    }
    return out;
  }, [trace, naive, t, compare, logPathogen, p.priorMemory]);

  const antibodySeries = useMemo<Series[]>(() => {
    const out: Series[] = [
      { label: 'Antibody', x: t, y: trace.map((x) => x.antibody), color: 'var(--blue)' },
    ];
    if (compare && p.priorMemory > 0) {
      out.push({
        label: 'Antibody in a naive host',
        x: naive.map((x) => x.t),
        y: naive.map((x) => x.antibody),
        color: 'var(--mute)',
        dashed: true,
      });
    }
    return out;
  }, [trace, naive, t, compare, p.priorMemory]);

  // Lymphocytes are counted in tens and antibody in thousands, so they get
  // separate charts rather than one that buries the cells along the axis.
  const cellSeries = useMemo<Series[]>(() => {
    const out: Series[] = [
      { label: 'Effector lymphocytes', x: t, y: trace.map((x) => x.effector), color: 'var(--red)' },
      { label: 'Memory cells', x: t, y: trace.map((x) => x.memory), color: 'var(--ok)', dashed: true },
    ];
    if (compare && p.priorMemory > 0) {
      out.push({
        label: 'Effectors in a naive host',
        x: naive.map((x) => x.t),
        y: naive.map((x) => x.effector),
        color: 'var(--mute)',
        dashed: true,
      });
    }
    return out;
  }, [trace, naive, t, compare, p.priorMemory]);

  const symptomSeries = useMemo<Series[]>(
    () => [{ label: 'How ill', x: t, y: trace.map((x) => x.symptoms), color: 'var(--warn)' }],
    [trace, t],
  );

  function copyCsv() {
    const rows = [
      'day,pathogen,innate,effector,memory,antibody,symptoms',
      ...trace
        .filter((_, i) => i % 5 === 0)
        .map(
          (x) =>
            `${x.t.toFixed(2)},${x.pathogen.toFixed(2)},${x.innate.toFixed(3)},${x.effector.toFixed(3)},` +
            `${x.memory.toFixed(3)},${x.antibody.toFixed(2)},${x.symptoms.toFixed(4)}`,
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
  const level = s.outcome === 'cleared' ? 'ok' : s.outcome === 'cleared late' ? 'warn' : 'bad';
  const day = (v: number) => (Number.isNaN(v) ? 'never' : `day ${v.toFixed(1)}`);

  return (
    <div className="sim">
      <header className="simhead band">
        <div className="wrap">
          <p className="crumb"><a href="#/simulators">← All simulators</a></p>
          <h1>The immune response</h1>
          <p className="sub">
            An infection is a race between two things that both grow exponentially. The pathogen starts first
            and the specific response has to be built from a handful of cells that happen to recognise it — so
            the first time, the pathogen gets several days of nearly free growth, and that delay is the illness.
            Memory does not make the response stronger so much as earlier, and earlier is what matters.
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

          <h3>The pathogen</h3>
          <ParamSlider label="Growth rate" value={p.growthRate} min={0.4} max={5} step={0.05} unit="/day" normal={[1.8, 2.6]} hint="How fast it doubles with nothing stopping it" onChange={(v) => set('growthRate', v)} />
          <ParamSlider label="Infecting dose" value={p.inoculum} min={1} max={5000} step={10} hint="How many organisms got in. A bigger dose steals time, not strength" onChange={(v) => set('inoculum', v)} />

          <h3>The host</h3>
          <ParamSlider label="Innate strength" value={p.innateStrength} min={0} max={3} step={0.05} unit="×" normal={[0.8, 1.3]} hint="First on the scene. Buys time; rarely wins alone" onChange={(v) => set('innateStrength', v)} />
          <ParamSlider label="Adaptive speed" value={p.adaptiveSpeed} min={0} max={2} step={0.05} unit="×" normal={[0.8, 1.2]} hint="How fast the recognising lymphocytes multiply" onChange={(v) => set('adaptiveSpeed', v)} />
          <ParamSlider label="T cell help" value={p.tCellHelp} min={0} max={2} step={0.05} unit="×" normal={[0.8, 1.2]} hint="HIV takes this. Without it the antibody response never happens" onChange={(v) => set('tCellHelp', v)} />
          <ParamSlider label="Prior memory" value={p.priorMemory} min={0} max={4} step={0.1} normal={[0, 0]} hint="From an earlier infection or a vaccine. Zero is a naive host" onChange={(v) => set('priorMemory', v)} />
          <ParamSlider label="Antibody match" value={p.antibodyEfficacy} min={0} max={2} step={0.05} unit="×" normal={[0.8, 1.2]} hint="How well the antibody fits. A drifted strain lowers it" onChange={(v) => set('antibodyEfficacy', v)} />
          <ParamSlider label="Days to follow" value={p.days} min={10} max={90} step={5} unit="days" hint="How long to watch for" onChange={(v) => set('days', v)} />

          <SaveExperiment
            simulatorId="immune"
            params={p as unknown as Record<string, number | string | boolean>}
            onLoad={(loaded) => {
              setP(loaded as unknown as ImmuneParams);
              setPresetId('custom');
            }}
          />
        </section>

        <section className="stage">
          <div className="statusrow">
            <div className={`level ${level}`}>
              <b>{Number.isNaN(s.clearedOn) ? '—' : s.clearedOn.toFixed(1)}</b>
              <span>days to clear</span>
              <em>{s.outcome}</em>
            </div>
            <div className="playbar">
              <button aria-pressed={compare} onClick={() => setCompare((v) => !v)}>Compare with naive</button>
              <button aria-pressed={logPathogen} onClick={() => setLogPathogen((v) => !v)}>Log pathogen</button>
              <span className="spacer" />
              <button onClick={copyCsv}>Copy CSV</button>
            </div>
          </div>

          <div className={`verdict ${level === 'bad' ? 'alert' : ''}`}>
            <h3>{s.outcome}</h3>
            <p>{s.reading}</p>
            {s.notes.length ? (
              <ul>
                {s.notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            ) : null}
          </div>

          <div className="phases">
            {[
              ['Pathogen peaks', day(s.peakDay), `at ${s.peakPathogen.toExponential(1)} organisms`, s.peakDay <= 2],
              ['Antibody detectable', day(s.antibodyOn), 'the lag that makes you ill', false],
              ['Pathogen cleared', day(s.clearedOn), `below ${DETECTION_LIMIT} organisms`, false],
              ['Memory left', s.finalMemory.toFixed(1), 'what protects you next time', false],
            ].map(([k, v, hint, now]) => (
              <div key={k as string} className={now ? 'now' : undefined}>
                <span>{k as string}</span>
                <b>{v as string}</b>
                <small>{hint as string}</small>
              </div>
            ))}
          </div>

          {p.priorMemory > 0 ? (
            <>
              <div className="versus">
                <div>
                  <span>Illness burden</span>
                  <b>{s.illnessBurden.toFixed(1)}</b>
                  <small>against {naiveSummary.illnessBurden.toFixed(1)} with no memory</small>
                </div>
                <div>
                  <span>Peak pathogen</span>
                  <b>{s.peakPathogen.toExponential(1)}</b>
                  <small>against {naiveSummary.peakPathogen.toExponential(1)}</small>
                </div>
                <div>
                  <span>Antibody on day 5</span>
                  <b>{(trace.find((x) => x.t >= 5)?.antibody ?? 0).toFixed(0)}</b>
                  <small>against {(naive.find((x) => x.t >= 5)?.antibody ?? 0).toFixed(0)}</small>
                </div>
                <div>
                  <span>Days ill</span>
                  <b>{Number.isNaN(s.clearedOn) ? 'ongoing' : s.clearedOn.toFixed(1)}</b>
                  <small>against {Number.isNaN(naiveSummary.clearedOn) ? 'ongoing' : naiveSummary.clearedOn.toFixed(1)}</small>
                </div>
              </div>
              <p className="versuscap">
                This host against the same challenge in someone who has never seen it. Nothing about the
                pathogen changed between the two columns.
              </p>
            </>
          ) : null}

          <LiveChart
            series={pathogenSeries}
            xLabel="Days"
            yLabel={logPathogen ? 'log₁₀ organisms' : 'Organisms'}
            height={240}
            xMin={0}
            xMax={p.days}
            xTickDecimals={0}
            yMin={logPathogen ? Math.log10(0.1) : 0}
            rules={logPathogen ? [{ at: Math.log10(DETECTION_LIMIT), label: 'limit of detection' }] : []}
            caption="Log scale, because the pathogen covers six orders of magnitude and a linear axis hides everything but the peak. The straight early climb is unopposed exponential growth; the floor is where the model stops counting."
          />

          <LiveChart
            series={antibodySeries}
            xLabel="Days"
            yLabel="Antibody titre"
            height={230}
            xMin={0}
            xMax={p.days}
            xTickDecimals={0}
            yMin={0}
            caption="Antibody is the output of the response, and it arrives days after the infection starts because the cells that make it have to be built first."
          />

          <LiveChart
            series={cellSeries}
            xLabel="Days"
            yLabel="Cells"
            height={230}
            xMin={0}
            xMax={p.days}
            xTickDecimals={0}
            yMin={0}
            caption="The cells themselves, on their own axis — a hundred-fold smaller than the titre they produce. The climb is clonal expansion, and that climb is the lag. Memory cells start the count higher, which is the whole mechanism."
          />

          <LiveChart
            series={symptomSeries}
            xLabel="Days"
            yLabel="How ill"
            height={190}
            xMin={0}
            xMax={p.days}
            xTickDecimals={0}
            yMin={0}
            yMax={1}
            caption="Damage from the pathogen and from the response to it. The area under this curve is the illness burden — what the patient actually experiences."
          />

          <div className="stats">
            {[
              ['Peak pathogen', s.peakPathogen.toExponential(2), `Reached on ${day(s.peakDay)}`],
              ['Cleared on', day(s.clearedOn), `Below ${DETECTION_LIMIT} organisms`],
              ['Antibody detectable', day(s.antibodyOn), 'The gap before this is why you feel ill'],
              ['Peak antibody', s.peakAntibody.toFixed(0), 'Titre at its highest'],
              ['Memory left', s.finalMemory.toFixed(2), 'What a second exposure would start from'],
              ['Illness burden', s.illnessBurden.toFixed(1), 'Area under the symptom curve: how ill, for how long'],
              ['Outcome', s.outcome, 'Cleared, cleared late, overwhelmed or chronic'],
              ['Against naive', `${(s.illnessBurden / Math.max(0.01, naiveSummary.illnessBurden)).toFixed(2)}×`, 'This host’s illness as a fraction of a naive one’s'],
            ].map(([k, v, hint]) => (
              <div key={k}>
                <span>{k}</span>
                <b>{v}</b>
                <small>{hint}</small>
              </div>
            ))}
          </div>

          <details className="math">
            <summary>Engineer mode: the model behind this response</summary>
            <p>
              Six coupled equations, stepped at about fifteen minutes. The one thing that matters structurally
              is that effector lymphocytes are seeded tiny and have to multiply: that is where the lag comes
              from, and it is why memory — which seeds them a hundred times higher — changes the timing rather
              than the mechanism.
            </p>
            <pre>{`pathogen   dP/dt = r·P·(1 − P/10⁶)
                   − (kI·I + kE·E + kA·A·match)·P

innate     dI/dt = 0.55·strength·P/(P+100) − 0.35·I

effector   E(0)  = 0.02 + 2.2·memory        ← the whole story
           signal = P/(P + 120)
           dE/dt = 2.1·speed·help·signal·E − 0.35·E

memory     dM/dt = 0.008·E − 0.0012·M       outlasts everything

antibody   primed = 1 + 1.9·memory
           dA/dt = 0.9·primed·E·help − 0.033·A

symptoms   from pathogen load and from the size of the
           response itself — some of being ill is the immune
           system, not the organism

forward Euler, dt = 0.01 day`}</pre>
            <p className="mute">
              What this leaves out: no distinction between B and T cells beyond the help term, no affinity
              maturation, no class switching, no tissue compartments, and one pathogen with one antigen. The
              shapes and the timings are right; the numbers are not titres in any real unit. A chronic outcome
              here means “this model never clears it”, which is not the same as a clinical course.
            </p>
          </details>

          <section className="learn">
            <h3>Try this</h3>
            <ol>
              <li>Load First infection, then Second infection, watching only the day antibody becomes detectable. The second response is not mainly bigger, it is earlier — and earlier is what stops the pathogen before it can climb.</li>
              <li>With Second infection loaded, keep “Compare with naive” on and look at the two pathogen curves. Same organism, same dose, same host machinery. The only difference is that some cells had met it before.</li>
              <li>Drag the infecting dose from 1 up to 5000 on a naive host. The peak barely changes and the timing moves. A big dose steals days from you, it does not overpower you.</li>
              <li>Load Advanced HIV. Innate immunity holds the pathogen in check for a week and never finishes it, and no antibody is made at all. One missing cell type takes the whole response down.</li>
              <li>Load Slow adaptive response. The lymphocytes do arrive — three weeks late — and the illness burden is four times higher. Arriving is not enough.</li>
              <li>Load Poorly matched antibody. The titre looks reassuring and does much less work than it should. This is a drifted influenza strain against last season’s vaccine.</li>
            </ol>
          </section>
        </section>
      </div>
    </div>
  );
}
