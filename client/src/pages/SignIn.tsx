import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import './auth.css';

interface Props {
  mode: 'signin' | 'signup';
}

export default function SignIn({ mode }: Props) {
  const { signIn, signUp } = useAuth();
  const navigate = useNavigate();
  const isSignUp = mode === 'signup';

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'student' | 'instructor'>('student');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (isSignUp) await signUp(name, email, password, role);
      else await signIn(email, password);
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="band authpage">
      <form className="authcard" onSubmit={submit}>
        <h1>{isSignUp ? 'Create an account' : 'Sign in'}</h1>
        <p className="sub">
          {isSignUp
            ? 'An account lets you save simulator setups, share them by link and track what you have worked through.'
            : 'Welcome back. Your saved experiments are waiting.'}
        </p>

        {error ? <p className="formerror" role="alert">{error}</p> : null}

        {isSignUp ? (
          <label>
            Full name
            <input
              id="name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              minLength={2}
              autoComplete="name"
            />
          </label>
        ) : null}

        <label>
          Email
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
          />
        </label>

        <label>
          Password
          <input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={isSignUp ? 8 : 1}
            autoComplete={isSignUp ? 'new-password' : 'current-password'}
          />
          {isSignUp ? <small>At least 8 characters.</small> : null}
        </label>

        {isSignUp ? (
          <fieldset className="roles">
            <legend>I am a</legend>
            {(['student', 'instructor'] as const).map((r) => (
              <button type="button" key={r} aria-pressed={role === r} onClick={() => setRole(r)}>
                {r === 'student' ? 'Student' : 'Instructor'}
              </button>
            ))}
            <small>Instructors can see class-wide pages. You can change this later.</small>
          </fieldset>
        ) : null}

        <button className="primary wide" type="submit" disabled={busy}>
          {busy ? 'Working…' : isSignUp ? 'Create account' : 'Sign in'}
        </button>

        <p className="swap">
          {isSignUp ? (
            <>Already have an account? <a href="#/signin">Sign in</a></>
          ) : (
            <>New here? <a href="#/signup">Create an account</a></>
          )}
        </p>
      </form>
    </div>
  );
}
