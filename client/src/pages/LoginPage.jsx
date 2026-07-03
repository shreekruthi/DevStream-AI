import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function LoginPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'login') {
        await login(form.email, form.password);
      } else {
        await register(form.name, form.email, form.password);
      }
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <div className="auth-wrap">
      <div className="auth-visual">
        <div className="auth-brand">
          <span className="pulse" />
          <span className="mono auth-logo">DevStream<span style={{ color: 'var(--signal)' }}>AI</span></span>
        </div>
        <h1 className="auth-headline">
          Write code together.<br />
          Ship it reviewed.
        </h1>
        <p className="auth-sub">
          A collaborative editor with an AI reviewer and a sandboxed runtime —
          all real-time, all in one workspace.
        </p>
        <div className="auth-feature-list mono">
          <div><span className="af-tick">01</span> Live multi-user editing</div>
          <div><span className="af-tick">02</span> Async AI code review</div>
          <div><span className="af-tick">03</span> Sandboxed execution</div>
        </div>
      </div>

      <div className="auth-panel">
        <form className="auth-form" onSubmit={submit}>
          <div className="eyebrow">{mode === 'login' ? 'Welcome back' : 'Create account'}</div>
          <h2 className="auth-form-title">
            {mode === 'login' ? 'Sign in to DevStream' : 'Get started'}
          </h2>

          {mode === 'register' && (
            <div className="fg">
              <label className="field-label">Name</label>
              <input className="field" value={form.name} onChange={set('name')} placeholder="Ada Lovelace" required />
            </div>
          )}
          <div className="fg">
            <label className="field-label">Email</label>
            <input className="field" type="email" value={form.email} onChange={set('email')} placeholder="you@example.com" required />
          </div>
          <div className="fg">
            <label className="field-label">Password</label>
            <input className="field" type="password" value={form.password} onChange={set('password')} placeholder="••••••••" minLength={8} required />
          </div>

          {error && <div className="auth-error mono">{error}</div>}

          <button className="btn btn-signal auth-submit" disabled={busy}>
            {busy ? 'Working…' : mode === 'login' ? 'Sign in' : 'Create account'}
          </button>

          <div className="auth-switch">
            {mode === 'login' ? "No account yet?" : 'Already have one?'}{' '}
            <button type="button" className="link-btn" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}>
              {mode === 'login' ? 'Create one' : 'Sign in'}
            </button>
          </div>
        </form>
      </div>

      <style>{`
        .auth-wrap { display: grid; grid-template-columns: 1.1fr 0.9fr; min-height: 100vh; position: relative; z-index: 1; }
        .auth-visual { padding: 64px 56px; display: flex; flex-direction: column; justify-content: center;
          background: radial-gradient(120% 80% at 0% 0%, #14213d 0%, var(--ink-900) 60%); border-right: 1px solid var(--line); }
        .auth-brand { display: flex; align-items: center; gap: 10px; margin-bottom: 48px; }
        .auth-logo { font-size: 18px; font-weight: 700; letter-spacing: -0.01em; }
        .auth-headline { font-size: 44px; line-height: 1.08; font-weight: 700; letter-spacing: -0.02em; margin-bottom: 20px; }
        .auth-sub { color: var(--text-mid); font-size: 16px; max-width: 420px; margin-bottom: 40px; }
        .auth-feature-list { display: flex; flex-direction: column; gap: 14px; color: var(--text-mid); font-size: 13px; }
        .af-tick { color: var(--signal); margin-right: 12px; }
        .auth-panel { display: flex; align-items: center; justify-content: center; padding: 40px; }
        .auth-form { width: 100%; max-width: 360px; }
        .auth-form-title { font-size: 24px; font-weight: 700; margin: 6px 0 28px; letter-spacing: -0.01em; }
        .fg { margin-bottom: 16px; }
        .auth-error { color: var(--danger); font-size: 12px; margin: 4px 0 12px; padding: 8px 10px; background: rgba(248,113,113,0.08);
          border: 1px solid rgba(248,113,113,0.25); border-radius: var(--radius-sm); }
        .auth-submit { width: 100%; justify-content: center; margin-top: 8px; padding: 11px; }
        .auth-switch { margin-top: 20px; font-size: 13px; color: var(--text-mid); text-align: center; }
        .link-btn { color: var(--cool); font-size: 13px; }
        .link-btn:hover { text-decoration: underline; }
        @media (max-width: 860px) {
          .auth-wrap { grid-template-columns: 1fr; }
          .auth-visual { display: none; }
        }
      `}</style>
    </div>
  );
}
