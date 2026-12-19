/**
 * Oxyhaemoglobin dissociation curve, plus the alveolar gas equation.
 *
 * Saturation follows a Hill curve whose P50 shifts with the four classic
 * modifiers: pH, CO₂, temperature and 2,3-BPG. A right shift (higher P50)
 * means haemoglobin lets oxygen go more easily, which is what working or
 * acidotic tissue needs.
 */

export interface OxygenParams {
  /** Arterial pH. Normal 7.40. */
  ph: number;
  /** Arterial CO₂ tension, mmHg. Normal 40. */
  pco2: number;
  /** Body temperature, °C. Normal 37. */
  temp: number;
  /** 2,3-BPG concentration, mmol/L. Normal 5.0. */
  bpg: number;
  /** Haemoglobin concentration, g/dL. Normal 15. */
  hemoglobin: number;
  /** Fraction of inspired oxygen, 0.21 in room air. */
  fio2: number;
  /** Barometric pressure, mmHg. 760 at sea level. */
  barometric: number;
  /** Respiratory quotient. Normal 0.8. */
  rq: number;
  /** Fraction of haemoglobin bound to carbon monoxide, 0–1. */
  carboxy: number;
}

export interface OxygenResult {
  /** Partial pressures, mmHg */
  po2: number[];
  /** Saturation at each po2, % */
  sat: number[];
  /** Total oxygen content at each po2, mL O₂ per dL blood */
  content: number[];
}

export interface OxygenSummary {
  p50: number;
  /** Alveolar oxygen tension from the gas equation, mmHg */
  pAo2: number;
  arterialPo2: number;
  arterialSat: number;
  arterialContent: number;
  venousPo2: number;
  venousSat: number;
  venousContent: number;
  /** Oxygen handed over per dL of blood */
  delivered: number;
  /** Oxygen carried to the tissues per minute at a 5 L/min output, mL/min */
  deliveryPerMinute: number;
  shift: 'left' | 'none' | 'right';
}

/** Reference P50 of adult haemoglobin at pH 7.40, 37 °C, PCO₂ 40. */
export const P50_REFERENCE = 26.8;
/** Hill coefficient for adult haemoglobin. */
export const HILL_N = 2.7;
/** mL of O₂ carried by 1 g of fully saturated haemoglobin. */
export const HUFNER = 1.34;
/** mL of O₂ dissolved per dL of plasma per mmHg. */
export const SOLUBILITY = 0.003;

/**
 * P50 shifted by the four modifiers. The exponents are the standard
 * Severinghaus corrections, applied multiplicatively.
 */
export function p50(p: OxygenParams): number {
  const fromPh = 10 ** (-0.48 * (p.ph - 7.4));
  const fromCo2 = 10 ** (0.06 * Math.log10(p.pco2 / 40));
  const fromTemp = 10 ** (0.024 * (p.temp - 37));
  const fromBpg = 10 ** (0.075 * (p.bpg - 5));
  return P50_REFERENCE * fromPh * fromCo2 * fromTemp * fromBpg;
}

/** Hill equation: fraction of haemoglobin saturated at a given PO₂. */
export function saturation(po2: number, shiftedP50: number): number {
  if (po2 <= 0) return 0;
  const x = (po2 / shiftedP50) ** HILL_N;
  return (100 * x) / (1 + x);
}

/**
 * Oxygen content of blood: what is bound to haemoglobin plus the small
 * amount dissolved in plasma. Carbon monoxide takes binding sites away.
 */
export function content(po2: number, sat: number, p: OxygenParams): number {
  const available = p.hemoglobin * (1 - p.carboxy);
  return HUFNER * available * (sat / 100) + SOLUBILITY * po2;
}

/**
 * Alveolar gas equation: the oxygen tension actually reaching the alveoli.
 * 47 mmHg is the water vapour pressure at body temperature.
 */
export function alveolarPo2(p: OxygenParams): number {
  return p.fio2 * (p.barometric - 47) - p.pco2 / p.rq;
}

/** PO₂ that gives a particular saturation, by bisection. */
export function po2ForSaturation(target: number, shiftedP50: number): number {
  let lo = 0;
  let hi = 700;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (saturation(mid, shiftedP50) < target) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export function simulateOxygen(p: OxygenParams, points = 240): OxygenResult {
  const shifted = p50(p);
  const out: OxygenResult = { po2: [], sat: [], content: [] };
  for (let i = 0; i <= points; i++) {
    const po2 = (i / points) * 120;
    const sat = saturation(po2, shifted);
    out.po2.push(po2);
    out.sat.push(sat);
    out.content.push(content(po2, sat, p));
  }
  return out;
}

export function summarize(p: OxygenParams): OxygenSummary {
  const shifted = p50(p);
  const pAo2 = alveolarPo2(p);

  // Arterial PO₂ sits a few mmHg below alveolar because of normal shunt.
  const arterialPo2 = Math.max(0, pAo2 - 8);
  const arterialSat = saturation(arterialPo2, shifted);
  const arterialContent = content(arterialPo2, arterialSat, p);

  // Mixed venous blood: resting tissue takes about 5 mL O₂ per dL.
  const targetVenous = Math.max(0.5, arterialContent - 5);
  let lo = 0;
  let hi = arterialPo2 || 1;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (content(mid, saturation(mid, shifted), p) < targetVenous) lo = mid;
    else hi = mid;
  }
  const venousPo2 = (lo + hi) / 2;
  const venousSat = saturation(venousPo2, shifted);
  const venousContent = content(venousPo2, venousSat, p);

  const diff = shifted - P50_REFERENCE;
  return {
    p50: shifted,
    pAo2,
    arterialPo2,
    arterialSat,
    arterialContent,
    venousPo2,
    venousSat,
    venousContent,
    delivered: arterialContent - venousContent,
    // Content is per dL, cardiac output 5 L/min = 50 dL/min.
    deliveryPerMinute: arterialContent * 50,
    shift: diff > 0.6 ? 'right' : diff < -0.6 ? 'left' : 'none',
  };
}
