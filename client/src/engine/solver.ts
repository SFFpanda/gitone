/**
 * Numerical ODE solver used by every PhysioLab model.
 *
 * A model describes how its state changes: dy/dt = f(t, y).
 * The solver steps that forward in time with the classic
 * 4th-order Runge–Kutta method (RK4), which is accurate enough
 * for teaching models and fast enough to run live in the browser.
 */

export type State = number[];
export type Derivative = (t: number, y: State) => State;

export interface Trajectory {
  t: number[];
  y: State[];
}

function addScaled(y: State, k: State, h: number): State {
  return y.map((v, i) => v + h * k[i]);
}

/** One RK4 step of size h from (t, y). */
export function rk4Step(f: Derivative, t: number, y: State, h: number): State {
  const k1 = f(t, y);
  const k2 = f(t + h / 2, addScaled(y, k1, h / 2));
  const k3 = f(t + h / 2, addScaled(y, k2, h / 2));
  const k4 = f(t + h, addScaled(y, k3, h));
  return y.map((v, i) => v + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
}

/**
 * Integrate from t0 to t1 with step dt. The last step is shortened
 * so the trajectory ends exactly at t1. The first point is (t0, y0).
 */
export function integrate(f: Derivative, y0: State, t0: number, t1: number, dt: number): Trajectory {
  if (dt <= 0) throw new Error('dt must be positive');
  const t = [t0];
  const y = [y0.slice()];
  let tc = t0;
  let yc = y0.slice();
  while (tc < t1 - 1e-12) {
    const h = Math.min(dt, t1 - tc);
    yc = rk4Step(f, tc, yc, h);
    tc += h;
    t.push(tc);
    y.push(yc);
  }
  return { t, y };
}
