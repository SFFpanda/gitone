import type { SpirometryParams } from '../../engine/models/spirometry';

export interface Preset {
  id: string;
  name: string;
  note: string;
  params: SpirometryParams;
}

export const standard: SpirometryParams = {
  tlc: 6.0,
  rv: 1.2,
  airwayResistance: 1,
  collapsibility: 0.25,
  recoil: 1,
  upperAirway: 1,
  effort: 1,
};

export const presets: Preset[] = [
  {
    id: 'normal',
    name: 'Healthy adult',
    note: 'A sharp peak within the first fifth of the breath, then an almost straight line down to the axis. Ratio about 0.80.',
    params: standard,
  },
  {
    id: 'asthma',
    name: 'Asthma, acute',
    note: 'The airways are narrowed and twitchy, and they narrow further as the lung empties. The limb is scooped out and the ratio falls well below 0.70. Residual volume climbs because air is trapped behind closing airways.',
    params: { ...standard, airwayResistance: 2.6, collapsibility: 0.45, rv: 2.2, tlc: 6.3 },
  },
  {
    id: 'reversed',
    name: 'Asthma after salbutamol',
    note: 'The same patient fifteen minutes later. A rise in FEV1 of more than 12% and 200 mL is what defines reversibility, and it is what separates asthma from COPD on a lung function report.',
    params: { ...standard, airwayResistance: 1.5, collapsibility: 0.3, rv: 1.6, tlc: 6.1 },
  },
  {
    id: 'copd',
    name: 'COPD / emphysema',
    note: 'Elastic tissue has been destroyed, so there is less recoil to drive the air out and less tethering to hold the airways open. Hyperinflated lungs, a deeply scooped loop and a residual volume approaching half the total.',
    params: { ...standard, airwayResistance: 2.2, collapsibility: 0.8, recoil: 0.5, rv: 3.4, tlc: 7.4 },
  },
  {
    id: 'fibrosis',
    name: 'Pulmonary fibrosis',
    note: 'A small, stiff lung. The whole loop shrinks but keeps its shape, and the ratio is normal or even high — the stiff lung recoils hard, so the flows can be supranormal for the volume.',
    params: { ...standard, tlc: 3.6, rv: 0.9, recoil: 2.2 },
  },
  {
    id: 'obesity',
    name: 'Obesity',
    note: 'Restriction from outside the lung rather than inside it. The chest simply cannot expand as far, so volumes fall while the airways are untouched.',
    params: { ...standard, tlc: 4.4, rv: 1.1 },
  },
  {
    id: 'stenosis',
    name: 'Tracheal stenosis',
    note: 'A fixed narrowing above the chest. Both limbs flatten against a ceiling, giving a box-shaped loop. No bronchodilator reaches this, and the ratio can look almost normal — the shape is the diagnosis.',
    params: { ...standard, upperAirway: 3.5 },
  },
  {
    id: 'effort',
    name: 'Poor effort',
    note: 'The same healthy lung, blown half-heartedly. The peak collapses but FEV1 barely moves, because most of the breath is effort-independent. This is how a technician knows a test is unreliable.',
    params: { ...standard, effort: 0.45 },
  },
];
