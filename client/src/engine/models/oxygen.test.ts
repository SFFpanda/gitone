import { describe, expect, it } from 'vitest';
import {
  alveolarPo2,
  p50,
  P50_REFERENCE,
  po2ForSaturation,
  saturation,
  summarize,
  type OxygenParams,
} from './oxygen';

const normal: OxygenParams = {
  ph: 7.4,
  pco2: 40,
  temp: 37,
  bpg: 5,
  hemoglobin: 15,
  fio2: 0.21,
  barometric: 760,
  rq: 0.8,
  carboxy: 0,
};

const at = (p: Partial<OxygenParams> = {}) => summarize({ ...normal, ...p });

describe('oxyhaemoglobin dissociation curve', () => {
  it('matches the three landmark points on the standard curve', () => {
    const standard = p50(normal);
    // The textbook trio: 27 mmHg → 50%, 40 → 75%, 60 → 90%, each within
    // a percentage point of the remembered value.
    const near = (got: number, want: number) => expect(Math.abs(got - want)).toBeLessThan(1);
    near(saturation(27, standard), 50);
    near(saturation(40, standard), 75);
    near(saturation(60, standard), 90);
  });

  it('has a P50 of about 27 mmHg under standard conditions', () => {
    expect(p50(normal)).toBeCloseTo(P50_REFERENCE, 1);
    expect(po2ForSaturation(50, p50(normal))).toBeCloseTo(P50_REFERENCE, 0);
  });

  it('is sigmoid: steep in the middle, flat at the top', () => {
    const s = p50(normal);
    const slope = (a: number, b: number) => (saturation(b, s) - saturation(a, s)) / (b - a);
    expect(slope(20, 40)).toBeGreaterThan(slope(80, 100) * 10);
  });

  it('shifts right with acid, CO2, heat and 2,3-BPG', () => {
    expect(p50({ ...normal, ph: 7.2 })).toBeGreaterThan(P50_REFERENCE);
    expect(p50({ ...normal, pco2: 60 })).toBeGreaterThan(P50_REFERENCE);
    expect(p50({ ...normal, temp: 40 })).toBeGreaterThan(P50_REFERENCE);
    expect(p50({ ...normal, bpg: 8 })).toBeGreaterThan(P50_REFERENCE);
  });

  it('shifts left with alkalosis and with stored blood low in 2,3-BPG', () => {
    expect(p50({ ...normal, ph: 7.6 })).toBeLessThan(P50_REFERENCE);
    expect(p50({ ...normal, bpg: 1 })).toBeLessThan(P50_REFERENCE);
  });

  it('gives normal arterial and venous values for a healthy adult', () => {
    const s = at();
    expect(s.arterialSat).toBeGreaterThan(95);
    expect(s.arterialContent).toBeGreaterThan(18);
    expect(s.arterialContent).toBeLessThan(21);
    expect(s.venousSat).toBeGreaterThan(65);
    expect(s.venousSat).toBeLessThan(78);
    expect(s.venousPo2).toBeGreaterThan(33);
    expect(s.venousPo2).toBeLessThan(45);
    expect(s.deliveryPerMinute).toBeGreaterThan(900);
    expect(s.deliveryPerMinute).toBeLessThan(1100);
  });

  it('computes an alveolar PO2 of about 100 mmHg in room air', () => {
    expect(alveolarPo2(normal)).toBeCloseTo(100, 0);
  });

  it('drops alveolar oxygen at altitude', () => {
    expect(alveolarPo2({ ...normal, barometric: 400 })).toBeLessThan(50);
  });

  it('halves oxygen content in anaemia while saturation looks normal', () => {
    const anaemic = at({ hemoglobin: 7.5 });
    const healthy = at();
    expect(anaemic.arterialSat).toBeCloseTo(healthy.arterialSat, 1);
    expect(anaemic.arterialContent).toBeLessThan(healthy.arterialContent * 0.6);
  });

  it('shows carbon monoxide stealing content without touching saturation', () => {
    const poisoned = at({ carboxy: 0.4 });
    const healthy = at();
    // This is why a pulse oximeter is dangerously reassuring in CO poisoning.
    expect(poisoned.arterialSat).toBeCloseTo(healthy.arterialSat, 1);
    expect(poisoned.arterialContent).toBeLessThan(healthy.arterialContent * 0.7);
  });

  it('lets exercising muscle unload more oxygen at a higher venous PO2', () => {
    const exercising = at({ ph: 7.25, temp: 40, pco2: 55, bpg: 7 });
    expect(exercising.shift).toBe('right');
    expect(exercising.venousPo2).toBeGreaterThan(at().venousPo2);
  });

  it('traps oxygen on the haemoglobin when the curve shifts far left', () => {
    const stored = at({ bpg: 1 });
    expect(stored.shift).toBe('left');
    expect(stored.venousPo2).toBeLessThan(at().venousPo2);
  });
});
