import { useEffect, useRef, useState } from 'react';
import { ecgAt } from '../engine/models/cardiac';
import type { Vitals } from '../engine/patient/model';
import './monitor.css';

interface Props {
  vitals: Vitals;
  /** Paused monitors freeze the trace, as they do when you hit standby. */
  running: boolean;
  /** How many simulated seconds pass per real second. */
  speed: number;
}

/** Conventional bedside colours: ECG green, oxygen cyan, pressure red. */
const TRACE_WIDTH = 520;
const TRACE_HEIGHT = 74;
/** Seconds of trace across the window, as a real monitor sweeps. */
const SWEEP_SECONDS = 6;
const POINTS = 320;

type Alarm = 'none' | 'warn' | 'critical';

function alarmFor(value: number, warn: [number, number], critical: [number, number]): Alarm {
  if (value < critical[0] || value > critical[1]) return 'critical';
  if (value < warn[0] || value > warn[1]) return 'warn';
  return 'none';
}

/**
 * The patient's monitor.
 *
 * The waveforms are generated from the same numbers the model produced, not
 * drawn from a stored picture: the ECG rate follows the heart rate, the
 * plethysmograph's height follows the stroke volume, and the breathing trace
 * follows the respiratory rate. If the model says the heart has slowed, the
 * trace slows with it.
 */
export default function BedsideMonitor({ vitals, running, speed }: Props) {
  const [phase, setPhase] = useState(0);
  const frame = useRef(0);
  const last = useRef<number | null>(null);

  useEffect(() => {
    if (!running) {
      last.current = null;
      return;
    }
    const tick = (now: number) => {
      // The first frame's timestamp can predate this effect, so a raw
      // difference can be negative. Clamp before using it.
      const dt = last.current === null ? 0 : Math.max(0, (now - last.current) / 1000);
      last.current = now;
      setPhase((p) => p + dt * speed);
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame.current);
  }, [running, speed]);

  const beatPeriod = 60 / Math.max(20, vitals.heartRate);
  const breathPeriod = 60 / Math.max(2, vitals.respRate);

  // --- ECG, from the same waveform the cardiac simulator draws
  const ecgPath: string[] = [];
  for (let i = 0; i < POINTS; i++) {
    const t = phase - SWEEP_SECONDS + (i / (POINTS - 1)) * SWEEP_SECONDS;
    const inBeat = ((t % beatPeriod) + beatPeriod) % beatPeriod;
    const mv = ecgAt(inBeat, beatPeriod);
    const x = (i / (POINTS - 1)) * TRACE_WIDTH;
    const y = TRACE_HEIGHT / 2 - mv * 20;
    ecgPath.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`);
  }

  // --- pulse oximeter: a pulse wave whose height follows the stroke volume
  const pulseHeight = Math.min(1, vitals.strokeVolume / 70);
  const plethPath: string[] = [];
  for (let i = 0; i < POINTS; i++) {
    const t = phase - SWEEP_SECONDS + (i / (POINTS - 1)) * SWEEP_SECONDS;
    const u = (((t % beatPeriod) + beatPeriod) % beatPeriod) / beatPeriod;
    // Sharp upstroke, slow decay, with the dicrotic notch a real trace shows.
    const wave =
      Math.exp(-((u - 0.12) ** 2) / 0.004) + 0.35 * Math.exp(-((u - 0.34) ** 2) / 0.012);
    const x = (i / (POINTS - 1)) * TRACE_WIDTH;
    const y = TRACE_HEIGHT - 6 - wave * pulseHeight * (TRACE_HEIGHT - 16);
    plethPath.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`);
  }

  // --- breathing, a plain sine at the respiratory rate
  const respPath: string[] = [];
  for (let i = 0; i < POINTS; i++) {
    const t = phase - SWEEP_SECONDS + (i / (POINTS - 1)) * SWEEP_SECONDS;
    const depth = Math.min(1, vitals.respRate > 0 ? 1 : 0);
    const y = TRACE_HEIGHT / 2 - Math.sin((t / breathPeriod) * Math.PI * 2) * 22 * depth;
    const x = (i / (POINTS - 1)) * TRACE_WIDTH;
    respPath.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`);
  }

  const hrAlarm = alarmFor(vitals.heartRate, [50, 110], [40, 150]);
  const bpAlarm = alarmFor(vitals.map, [65, 110], [55, 130]);
  const spo2Alarm = alarmFor(vitals.spo2, [94, 101], [88, 101]);
  const rrAlarm = alarmFor(vitals.respRate, [10, 22], [8, 32]);

  return (
    <section className="monitor" aria-label="Bedside monitor">
      <div className="mrow">
        <div className="mtrace">
          <svg viewBox={`0 0 ${TRACE_WIDTH} ${TRACE_HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
            <path d={ecgPath.join(' ')} className="wave ecg" />
          </svg>
        </div>
        <div className={`mvalue ecg ${hrAlarm}`}>
          <span className="mlabel">HR</span>
          <b>{Math.round(vitals.heartRate)}</b>
          <span className="munit">bpm</span>
        </div>
      </div>

      <div className="mrow">
        <div className="mtrace">
          <svg viewBox={`0 0 ${TRACE_WIDTH} ${TRACE_HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
            <path d={plethPath.join(' ')} className="wave spo2" />
          </svg>
        </div>
        <div className={`mvalue spo2 ${spo2Alarm}`}>
          <span className="mlabel">SpO₂</span>
          <b>{Math.round(vitals.spo2)}</b>
          <span className="munit">%</span>
        </div>
      </div>

      <div className="mrow">
        <div className="mtrace">
          <svg viewBox={`0 0 ${TRACE_WIDTH} ${TRACE_HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
            <path d={respPath.join(' ')} className="wave resp" />
          </svg>
        </div>
        <div className={`mvalue resp ${rrAlarm}`}>
          <span className="mlabel">RR</span>
          <b>{Math.round(vitals.respRate)}</b>
          <span className="munit">/min</span>
        </div>
      </div>

      <div className="mrow nowave">
        <div className={`mvalue bp wide ${bpAlarm}`}>
          <span className="mlabel">NIBP</span>
          <b>
            {Math.round(vitals.systolic)}/{Math.round(vitals.diastolic)}
          </b>
          <span className="munit">({Math.round(vitals.map)}) mmHg</span>
        </div>
        <div className="mvalue temp">
          <span className="mlabel">Temp</span>
          <b>{vitals.temperature.toFixed(1)}</b>
          <span className="munit">°C</span>
        </div>
      </div>

      <dl className="mstrip">
        <div>
          <dt>Glucose</dt>
          <dd>{Math.round(vitals.glucose)} mg/dL</dd>
        </div>
        <div>
          <dt>Urine</dt>
          <dd>{vitals.urineRate.toFixed(1)} mL/kg/h</dd>
        </div>
        <div>
          <dt>GCS</dt>
          <dd>{Math.round(vitals.consciousness)}</dd>
        </div>
        <div title="Heart rate over systolic pressure. Above 0.9 means a shocked patient.">
          <dt>Shock index</dt>
          <dd>{vitals.shockIndex.toFixed(2)}</dd>
        </div>
      </dl>
    </section>
  );
}
