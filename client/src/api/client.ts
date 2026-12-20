/**
 * Thin wrapper around the PhysioLab API.
 *
 * The token lives in localStorage. That is the usual choice for a project
 * of this size; a production deployment would prefer an httpOnly cookie,
 * which a browser script cannot read at all.
 */

export const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';
const TOKEN_KEY = 'physiolab.token';

export type Role = 'student' | 'instructor' | 'admin';

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
  createdAt: string;
}

export interface Experiment {
  id: number;
  simulatorId: string;
  title: string;
  params: Record<string, number | string | boolean>;
  notes: string | null;
  shareId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SharedExperiment {
  simulatorId: string;
  title: string;
  params: Record<string, number | string | boolean>;
  notes: string | null;
  sharedBy: string;
  createdAt: string;
}

/** One answered lesson step, as the server stores it. */
export interface ProgressRecord {
  given: string;
  verdict: 'right' | 'close' | 'wrong';
  attempts: number;
  at: string;
}

export type ProgressMap = Record<string, Record<string, ProgressRecord>>;

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export const getToken = () => {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};

export const setToken = (token: string | null) => {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Private browsing can refuse storage. Staying signed in for this tab
    // only is better than crashing.
  }
};

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: {
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...init.headers,
      },
    });
  } catch {
    throw new ApiError('Cannot reach the server. Is the API running on port 4000?', 0);
  }

  if (res.status === 204) return undefined as T;

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError((body as { error?: string }).error ?? `Request failed (${res.status})`, res.status);
  }
  return body as T;
}

export const api = {
  register: (name: string, email: string, password: string, role: 'student' | 'instructor') =>
    call<{ user: User; token: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password, role }),
    }),

  login: (email: string, password: string) =>
    call<{ user: User; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  me: () => call<{ user: User }>('/api/auth/me'),

  listExperiments: (simulatorId?: string) =>
    call<{ experiments: Experiment[] }>(
      `/api/experiments${simulatorId ? `?simulatorId=${encodeURIComponent(simulatorId)}` : ''}`,
    ),

  saveExperiment: (body: { simulatorId: string; title: string; params: Record<string, unknown>; notes?: string }) =>
    call<{ experiment: Experiment }>('/api/experiments', { method: 'POST', body: JSON.stringify(body) }),

  updateExperiment: (
    id: number,
    body: { simulatorId: string; title: string; params: Record<string, unknown>; notes?: string },
  ) => call<{ experiment: Experiment }>(`/api/experiments/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  deleteExperiment: (id: number) => call<void>(`/api/experiments/${id}`, { method: 'DELETE' }),

  setShared: (id: number, shared: boolean) =>
    call<{ shareId: string | null }>(`/api/experiments/${id}/share`, {
      method: 'POST',
      body: JSON.stringify({ shared }),
    }),

  openShared: (shareId: string) => call<{ experiment: SharedExperiment }>(`/api/share/${shareId}`),

  getProgress: () => call<{ progress: ProgressMap }>('/api/progress'),

  putProgress: (progress: ProgressMap) =>
    call<{ progress: ProgressMap }>('/api/progress', { method: 'PUT', body: JSON.stringify({ progress }) }),

  clearProgress: (lessonId?: string) =>
    call<void>(`/api/progress${lessonId ? `?lessonId=${encodeURIComponent(lessonId)}` : ''}`, {
      method: 'DELETE',
    }),

  instructorOverview: () =>
    call<{ viewer: string; users: Record<string, number>; experiments: number }>('/api/instructor/overview'),
};
