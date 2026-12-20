import { describe, expect, it } from 'vitest';
import {
  HILL_A,
  MAX_LENGTH,
  MIN_LENGTH,
  OPTIMAL_LENGTH,
  activeTension,
  fatigueAt,
  forceVelocityCurve,
  hillForce,
  lengthTensionCurve,
  passiveTension,
  standardParams,
  summarize,
  summationAt,
  type MuscleParams,
} from './muscle';

describe('the length–tension curve', () => {
  it('peaks on the plateau, where every cross-bridge can reach a binding site', () => {
    expect(activeTension(OPTIMAL_LENGTH)).toBeCloseTo(1, 3);
    expect(activeTension(2.05)).toBeCloseTo(1, 3);
  });

  it('falls to nothing at both extremes', () => {
    // Too short and the thin filaments collide; too long and they no
    // longer overlap the thick filament at all.
    expect(activeTension(MIN_LENGTH)).toBeLessThan(0.02);
    expect(activeTension(MAX_LENGTH)).toBeLessThan(0.02);
    expect(activeTension(0.8)).toBe(0);
    expect(activeTension(4.2)).toBe(0);
  });

  it('matches the measured sarcomere points', () => {
    // Gordon, Huxley and Julian's frog fibres, to the nearest few percent.
    expect(activeTension(1.7)).toBeCloseTo(0.5, 1);
    expect(activeTension(2.0)).toBeCloseTo(1.0, 1);
    expect(activeTension(2.6)).toBeCloseTo(0.75, 1);
    expect(activeTension(3.0)).toBeCloseTo(0.46, 1);
  });

  it('rises monotonically up the ascending limb', () => {
    for (let l = 1.3; l < 2.0; l += 0.05) {
      expect(activeTension(l + 0.05)).toBeGreaterThan(activeTension(l));
    }
  });

  it('adds no passive force until the muscle is stretched past its optimum', () => {
    expect(passiveTension(1.8)).toBe(0);
    expect(passiveTension(OPTIMAL_LENGTH)).toBeCloseTo(0, 5);
    expect(passiveTension(3.2)).toBeGreaterThan(passiveTension(2.8));
  });

  it('eventually holds the muscle up by passive force alone', () => {
    // Past the descending limb the active curve is gone, so everything
    // left is connective tissue. This is why a stretched muscle resists.
    const c = lengthTensionCurve();
    const far = c[c.length - 1];
    expect(far.active).toBeLessThan(0.05);
    expect(far.passive).toBeGreaterThan(0.2);
    expect(far.total).toBeCloseTo(far.active + far.passive, 6);
  });
});

describe('the force–velocity curve', () => {
  it('gives maximum force when the muscle does not shorten', () => {
    expect(hillForce(0)).toBeCloseTo(1, 6);
  });

  it('gives no force at maximum shortening velocity', () => {
    expect(hillForce(1)).toBeCloseTo(0, 6);
  });

  it('is hyperbolic, not linear', () => {
    // Halfway in speed is far below halfway in force: that curvature is
    // the whole content of Hill's equation.
    expect(hillForce(0.5)).toBeLessThan(0.3);
  });

  it('peaks in power near a third of maximum velocity', () => {
    const curve = forceVelocityCurve();
    const best = curve.reduce((a, b) => (b.power > a.power ? b : a));
    const expected = Math.sqrt(HILL_A * HILL_A + HILL_A) - HILL_A;
    expect(best.velocity).toBeCloseTo(expected, 1);
    expect(best.velocity).toBeGreaterThan(0.25);
    expect(best.velocity).toBeLessThan(0.4);
  });

  it('does no work at either end', () => {
    const curve = forceVelocityCurve();
    expect(curve[0].power).toBeCloseTo(0, 6);
    expect(curve[curve.length - 1].power).toBeCloseTo(0, 6);
  });

  it('scales with the isometric force it is given', () => {
    expect(hillForce(0.3, 0.5)).toBeCloseTo(hillForce(0.3) * 0.5, 6);
  });
});

describe('summation', () => {
  it('gives a single twitch a fraction of tetanic force', () => {
    expect(summationAt(1)).toBeLessThan(0.35);
  });

  it('climbs with frequency and then saturates', () => {
    expect(summationAt(20)).toBeGreaterThan(summationAt(10));
    expect(summationAt(50)).toBeCloseTo(1, 2);
    expect(summationAt(120)).toBeCloseTo(1, 6);
  });
});

describe('fatigue', () => {
  it('costs nothing at the start', () => {
    expect(fatigueAt(0, 0.5)).toBeCloseTo(1, 6);
  });

  it('hits fast fibres harder than slow ones', () => {
    // A sprinter's muscle is more powerful and gives out sooner.
    const sprinter = fatigueAt(60, 0.9);
    const marathoner = fatigueAt(60, 0.1);
    expect(sprinter).toBeLessThan(marathoner);
    expect(sprinter).toBeLessThan(0.6);
    expect(marathoner).toBeGreaterThan(0.8);
  });

  it('only ever falls', () => {
    for (let s = 0; s < 180; s += 10) {
      expect(fatigueAt(s + 10, 0.5)).toBeLessThanOrEqual(fatigueAt(s, 0.5));
    }
  });
});

describe('the whole muscle', () => {
  it('makes full force at optimal length, fully recruited, fully tetanised, holding still', () => {
    const s = summarize(standardParams);
    expect(s.force).toBeCloseTo(1, 2);
    expect(s.contraction).toBe('fused tetanus');
    expect(s.region).toBe('plateau');
    expect(s.power).toBeCloseTo(0, 6);
  });

  it('names the limb it is standing on', () => {
    expect(summarize({ ...standardParams, sarcomereLength: 1.7 }).region).toBe('ascending limb');
    expect(summarize({ ...standardParams, sarcomereLength: 2.9 }).region).toBe('descending limb');
  });

  it('names the kind of contraction', () => {
    expect(summarize({ ...standardParams, frequency: 2 }).contraction).toBe('twitches');
    expect(summarize({ ...standardParams, frequency: 20 }).contraction).toBe('unfused tetanus');
    expect(summarize({ ...standardParams, velocity: 0.3 }).contraction).toBe('concentric');
  });

  it('trades force for speed', () => {
    const still = summarize(standardParams);
    const moving = summarize({ ...standardParams, velocity: 0.5 });
    expect(moving.activeForce).toBeLessThan(still.activeForce);
    expect(moving.power).toBeGreaterThan(0);
  });

  it('loses force to partial recruitment', () => {
    const half = summarize({ ...standardParams, recruitment: 0.5 });
    expect(half.force).toBeCloseTo(summarize(standardParams).force * 0.5, 2);
  });

  it('loses force over a long contraction', () => {
    const tired = summarize({ ...standardParams, activityDuration: 90, fastTwitchFraction: 0.9 });
    expect(tired.fatigue).toBeLessThan(0.6);
    expect(tired.force).toBeLessThan(summarize(standardParams).force * 0.7);
  });

  it('is finite and non-negative across the whole parameter space', () => {
    let bad = 0;
    for (const sarcomereLength of [1.0, 1.6, 2.2, 3.0, 4.0]) {
      for (const velocity of [0, 0.5, 1, 1.5]) {
        for (const frequency of [0.5, 20, 200]) {
          for (const recruitment of [0, 0.5, 1]) {
            const p: MuscleParams = { ...standardParams, sarcomereLength, velocity, frequency, recruitment };
            const s = summarize(p);
            for (const v of [s.force, s.activeForce, s.passiveForce, s.power, s.summation, s.fatigue]) {
              if (!Number.isFinite(v) || v < 0) bad++;
            }
          }
        }
      }
    }
    expect(bad).toBe(0);
  });
});
