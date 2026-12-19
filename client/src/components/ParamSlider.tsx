import { useId } from 'react';
import './controls.css';

interface Props {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  /** Short note shown under the slider, e.g. what it means clinically. */
  hint?: string;
  normal?: [number, number];
  onChange: (v: number) => void;
}

/** A labelled slider with a live value, used by every simulator. */
export default function ParamSlider({ label, value, min, max, step, unit, hint, normal, onChange }: Props) {
  const id = useId();
  const outOfNormal = normal ? value < normal[0] || value > normal[1] : false;
  const decimals = step < 1 ? String(step).split('.')[1].length : 0;

  return (
    <div className="pslider">
      <label htmlFor={id}>
        <span>{label}</span>
        <output htmlFor={id} className={outOfNormal ? 'flag' : undefined}>
          {value.toFixed(decimals)}
          {unit ? <i> {unit}</i> : null}
        </output>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {hint ? <small>{hint}</small> : null}
    </div>
  );
}
