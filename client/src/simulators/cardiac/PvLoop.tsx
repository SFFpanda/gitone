import { useEffect, useRef, useState } from 'react';
import type { CardiacParams, CardiacResult } from '../../engine/models/cardiac';

interface Props {
  r: CardiacResult;
  baseline?: CardiacResult;
  p: CardiacParams;
  /** Index of the instant to mark on the loop. */
  at: number;
  height?: number;
}

const PAD = { l: 52, r: 14, t: 14, b: 40 };

/**
 * The pressure–volume loop: the single most useful picture in cardiac
 * physiology. Area inside the loop is the work the ventricle did.
 */
export default function PvLoop({ r, baseline, p, at, height = 300 }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(480);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth || 480));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const vols = [...r.volume, ...(baseline?.volume ?? [])];
  const pres = [...r.pLv, ...(baseline?.pLv ?? [])];
  const vMax = Math.max(...vols) * 1.15;
  const pMax = Math.max(...pres, 130) * 1.12;
  const h = height;

  const px = (v: number) => PAD.l + (v / vMax) * (w - PAD.l - PAD.r);
  const py = (v: number) => h - PAD.b - (v / pMax) * (h - PAD.t - PAD.b);

  const ticks = (max: number, count: number) => {
    const raw = max / count;
    const mag = 10 ** Math.floor(Math.log10(raw || 1));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? mag * 10;
    const out: number[] = [];
    for (let v = 0; v <= max + 1e-9; v += step) out.push(+v.toFixed(6));
    return out;
  };

  const loop = (res: CardiacResult) =>
    res.volume.map((v, i) => `${i ? 'L' : 'M'}${px(v).toFixed(1)},${py(res.pLv[i]).toFixed(1)}`).join('') + 'Z';

  // The two filling lines that frame the loop.
  const espvr = { from: p.v0, to: vMax };
  const edpvrY = (v: number) => Math.max(0, p.emin * (v - p.v0));

  return (
    <div className="chart" ref={box}>
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} role="img" aria-label="Pressure–volume loop of the left ventricle">
        {ticks(pMax, 5).map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={w - PAD.r} y1={py(v)} y2={py(v)} className="grid" />
            <text x={PAD.l - 8} y={py(v) + 4} textAnchor="end" className="tick">{v}</text>
          </g>
        ))}
        {ticks(vMax, 5).map((v) => (
          <text key={v} x={px(v)} y={h - PAD.b + 18} textAnchor="middle" className="tick">{v}</text>
        ))}

        <line x1={PAD.l} x2={w - PAD.r} y1={h - PAD.b} y2={h - PAD.b} className="axis" />
        <line x1={PAD.l} x2={PAD.l} y1={PAD.t} y2={h - PAD.b} className="axis" />
        <text x={(w + PAD.l) / 2} y={h - 6} textAnchor="middle" className="axislabel">Volume (mL)</text>
        <text x={13} y={(h - PAD.b + PAD.t) / 2} textAnchor="middle" className="axislabel" transform={`rotate(-90 13 ${(h - PAD.b + PAD.t) / 2})`}>
          Pressure (mmHg)
        </text>

        {/* End-systolic pressure–volume relationship: the contractility line */}
        <line
          x1={px(espvr.from)}
          y1={py(0)}
          x2={px(espvr.to)}
          y2={py(p.emax * (espvr.to - p.v0))}
          stroke="var(--ok)"
          strokeWidth="1.5"
          strokeDasharray="5 4"
        />
        <text x={w - PAD.r - 6} y={PAD.t + 12} textAnchor="end" className="bandlabel">ESPVR · contractility</text>

        {/* End-diastolic pressure–volume relationship: the stiffness line */}
        <path
          d={Array.from({ length: 40 }, (_, i) => {
            const v = (i / 39) * vMax;
            return `${i ? 'L' : 'M'}${px(v).toFixed(1)},${py(edpvrY(v)).toFixed(1)}`;
          }).join('')}
          fill="none"
          stroke="var(--mute)"
          strokeWidth="1.5"
          strokeDasharray="3 4"
        />

        {baseline ? <path d={loop(baseline)} fill="none" stroke="var(--blue)" strokeWidth="1.5" strokeDasharray="5 4" opacity="0.8" /> : null}
        <path d={loop(r)} fill="var(--red)" fillOpacity="0.1" stroke="var(--red)" strokeWidth="2" />

        <circle cx={px(r.volume[at])} cy={py(r.pLv[at])} r="5" fill="var(--red)" />
      </svg>

      <div className="legend">
        <span><i style={{ background: 'var(--red)' }} />This heart</span>
        {baseline ? <span><i style={{ background: 'var(--blue)' }} />Healthy adult</span> : null}
        <span><i style={{ background: 'var(--ok)' }} />ESPVR</span>
      </div>
      <p className="chartcap">
        The loop runs anticlockwise: fill along the bottom, contract up the right side, eject along the top, relax
        down the left. Its area is the work done in one beat.
      </p>
    </div>
  );
}
