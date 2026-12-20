import { useEffect, useRef, useState } from 'react';
import './chart.css';

export interface Series {
  label: string;
  x: number[];
  y: number[];
  color: string;
  dashed?: boolean;
}

export interface Band {
  from: number;
  to: number;
  color: string;
  label?: string;
}

interface Props {
  series: Series[];
  xLabel: string;
  yLabel: string;
  /** Shaded horizontal bands, e.g. the therapeutic window. */
  bands?: Band[];
  /** Vertical marker, e.g. "now" while the simulation plays. */
  marker?: number;
  yMin?: number;
  yMax?: number;
  /**
   * Left and right edges of the x axis. Default is 0 to the largest x.
   * A chart whose x never goes near zero, such as pH, needs these.
   */
  xMin?: number;
  xMax?: number;
  /** Decimal places on the x tick labels. Default 0 unless the range is small. */
  xTickDecimals?: number;
  /** Horizontal reference lines, e.g. the resting potential. */
  rules?: { at: number; label: string }[];
  height?: number;
  caption?: string;
}

const PAD = { l: 56, r: 16, t: 16, b: 40 };

/**
 * A small dependency-free SVG line chart that redraws on resize.
 * Shared by every simulator so the graphs look alike across the app.
 */
export default function LiveChart({ series, xLabel, yLabel, bands = [], marker, yMin, yMax, xMin, xMax, xTickDecimals, rules = [], height = 300, caption }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(720);
  const [hover, setHover] = useState<{ x: number; y: number; vx: number; vy: number } | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth || 720));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const allX = series.flatMap((s) => s.x);
  const allY = series.flatMap((s) => s.y);
  const x0 = xMin ?? 0;
  const x1 = xMax ?? (allX.length ? Math.max(...allX) : 1);
  const topData = allY.length ? Math.max(...allY) : 1;
  const bandTop = bands.length ? Math.max(...bands.map((b) => b.to)) : 0;
  const y1 = (yMax ?? Math.max(topData, bandTop) * 1.12) || 1;
  // Default the floor to zero, but never clip a series that goes negative:
  // a flow-volume loop spends half its life below the axis.
  const lowData = allY.length ? Math.min(...allY) : 0;
  const y0 = yMin ?? (lowData < 0 ? lowData * 1.12 : 0);

  const xSpan = x1 - x0 || 1;
  const decimals = xTickDecimals ?? (xSpan <= 2 ? 2 : xSpan <= 10 ? 1 : 0);

  const h = height;
  const px = (v: number) => PAD.l + ((v - x0) / xSpan) * (w - PAD.l - PAD.r);
  const py = (v: number) => h - PAD.b - ((v - y0) / (y1 - y0 || 1)) * (h - PAD.t - PAD.b);

  /** Round tick values covering [lo, hi]. */
  const ticks = (lo: number, hi: number, count: number) => {
    const raw = (hi - lo) / count;
    const mag = 10 ** Math.floor(Math.log10(raw || 1));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? mag * 10;
    const out: number[] = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(6));
    return out;
  };

  const path = (s: Series) =>
    s.x.map((xi, i) => `${i ? 'L' : 'M'}${px(xi).toFixed(1)},${py(s.y[i]).toFixed(1)}`).join('');

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * w;
    if (sx < PAD.l || sx > w - PAD.r || !series[0]?.x.length) return setHover(null);
    const vx = x0 + ((sx - PAD.l) / (w - PAD.l - PAD.r)) * xSpan;
    const s = series[0];
    let lo = 0;
    let hi = s.x.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (s.x[mid] <= vx) lo = mid;
      else hi = mid;
    }
    setHover({ x: px(s.x[lo]), y: py(s.y[lo]), vx: s.x[lo], vy: s.y[lo] });
  }

  return (
    <div className="chart" ref={box}>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        width="100%"
        height={h}
        role="img"
        aria-label={`${yLabel} against ${xLabel}`}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
      >
        {bands.map((b, i) => (
          <g key={i}>
            <rect x={PAD.l} y={py(b.to)} width={Math.max(0, w - PAD.l - PAD.r)} height={Math.max(0, py(b.from) - py(b.to))} fill={b.color} />
            {b.label ? (
              <text x={w - PAD.r - 6} y={py(b.to) + 14} textAnchor="end" className="bandlabel">{b.label}</text>
            ) : null}
          </g>
        ))}

        {ticks(y0, y1, 5).map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={w - PAD.r} y1={py(v)} y2={py(v)} className="grid" />
            <text x={PAD.l - 8} y={py(v) + 4} textAnchor="end" className="tick">{v}</text>
          </g>
        ))}
        {ticks(x0, x1, 6).map((v) => (
          <text key={v} x={px(v)} y={h - PAD.b + 18} textAnchor="middle" className="tick">{v.toFixed(decimals)}</text>
        ))}

        {rules
          .filter((r) => r.at >= y0 && r.at <= y1)
          .map((r) => (
          <g key={r.label}>
            <line x1={PAD.l} x2={w - PAD.r} y1={py(r.at)} y2={py(r.at)} className="rule" />
            <text x={w - PAD.r - 6} y={py(r.at) - 5} textAnchor="end" className="bandlabel">{r.label}</text>
          </g>
        ))}

        <line x1={PAD.l} x2={w - PAD.r} y1={py(Math.max(y0, Math.min(0, y1)))} y2={py(Math.max(y0, Math.min(0, y1)))} className="axis" />
        <line x1={PAD.l} x2={PAD.l} y1={PAD.t} y2={h - PAD.b} className="axis" />
        <text x={(w + PAD.l) / 2} y={h - 6} textAnchor="middle" className="axislabel">{xLabel}</text>
        <text x={14} y={(h - PAD.b + PAD.t) / 2} textAnchor="middle" className="axislabel" transform={`rotate(-90 14 ${(h - PAD.b + PAD.t) / 2})`}>{yLabel}</text>

        {series.map((s) => (
          <path key={s.label} d={path(s)} fill="none" stroke={s.color} strokeWidth={2} strokeDasharray={s.dashed ? '5 4' : undefined} />
        ))}

        {marker !== undefined && marker >= x0 && marker <= x1 ? (
          <line x1={px(marker)} x2={px(marker)} y1={PAD.t} y2={h - PAD.b} className="marker" />
        ) : null}

        {hover ? (
          <g>
            <line x1={hover.x} x2={hover.x} y1={PAD.t} y2={h - PAD.b} className="grid" />
            <circle cx={hover.x} cy={hover.y} r={4} fill={series[0].color} />
            <text x={Math.min(hover.x + 8, w - PAD.r - 90)} y={Math.max(hover.y - 10, PAD.t + 12)} className="readout">
              {hover.vx.toFixed(decimals)} {xLabel.split(' ')[0]} · {hover.vy.toFixed(1)}
            </text>
          </g>
        ) : null}
      </svg>

      <div className="legend">
        {series.map((s) => (
          <span key={s.label}><i style={{ background: s.color }} />{s.label}</span>
        ))}
      </div>
      {caption ? <p className="chartcap">{caption}</p> : null}
    </div>
  );
}
