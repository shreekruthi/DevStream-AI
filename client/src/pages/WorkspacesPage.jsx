import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function WorkspacesPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [workspaces, setWorkspaces] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  const load = () => {
    api.listWorkspaces()
      .then(({ workspaces }) => setWorkspaces(workspaces))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const create = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      const { workspace } = await api.createWorkspace(name.trim());
      setName('');
      setCreating(false);
      navigate(`/w/${workspace._id}`);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="ws-page">
      <header className="ws-header">
        <div className="ws-brand mono">
          <span className="pulse" /> DevStream<span style={{ color: 'var(--signal)' }}>AI</span>
        </div>
        <div className="ws-user">
          <span className="ws-user-name">{user?.name}</span>
          <button className="btn btn-ghost" onClick={logout}>Sign out</button>
        </div>
      </header>

      <main className="ws-main">
        <div className="ws-title-row">
          <div>
            <div className="eyebrow">Your workspaces</div>
            <h1 className="ws-title">Pick up where you left off</h1>
          </div>
          <button className="btn btn-signal" onClick={() => setCreating(true)}>+ New workspace</button>
        </div>

        {error && <div className="ws-error mono">{error}</div>}

        {creating && (
          <form className="card ws-create" onSubmit={create}>
            <input
              autoFocus
              className="field"
              placeholder="Workspace name…"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <button className="btn btn-signal">Create</button>
            <button type="button" className="btn btn-ghost" onClick={() => setCreating(false)}>Cancel</button>
          </form>
        )}

        {loading ? (
          <div className="ws-empty mono">Loading…</div>
        ) : workspaces.length === 0 ? (
          <div className="card ws-empty">
            <div className="mono" style={{ color: 'var(--text-lo)', marginBottom: 8 }}>// no workspaces yet</div>
            Create your first workspace to start coding together.
          </div>
        ) : (
          <div className="ws-grid">
            {workspaces.map((w) => (
              <button key={w._id} className="card ws-card" onClick={() => navigate(`/w/${w._id}`)}>
                <div className="ws-card-name">{w.name}</div>
                <div className="ws-card-meta mono">
                  {w.members?.length || 1} member{(w.members?.length || 1) > 1 ? 's' : ''}
                </div>
                <div className="ws-card-arrow">→</div>
              </button>
            ))}
          </div>
        )}
      </main>

      <style>{`
        .ws-page { min-height: 100vh; position: relative; z-index: 1; }
        .ws-header { display: flex; justify-content: space-between; align-items: center;
          padding: 16px 32px; border-bottom: 1px solid var(--line); background: var(--ink-800); }
        .ws-brand { display: flex; align-items: center; gap: 10px; font-weight: 700; font-size: 15px; }
        .ws-user { display: flex; align-items: center; gap: 14px; }
        .ws-user-name { color: var(--text-mid); font-size: 13px; }
        .ws-main { max-width: 960px; margin: 0 auto; padding: 48px 32px; }
        .ws-title-row { display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 32px; }
        .ws-title { font-size: 30px; font-weight: 700; letter-spacing: -0.02em; margin-top: 6px; }
        .ws-error { color: var(--danger); margin-bottom: 16px; font-size: 13px; }
        .ws-create { display: flex; gap: 10px; padding: 16px; margin-bottom: 24px; align-items: center; }
        .ws-create .field { flex: 1; }
        .ws-empty { padding: 40px; text-align: center; color: var(--text-mid); }
        .ws-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 16px; }
        .ws-card { text-align: left; padding: 20px; transition: border-color 0.15s, transform 0.1s; position: relative; }
        .ws-card:hover { border-color: var(--signal-dim); transform: translateY(-2px); }
        .ws-card-name { font-size: 16px; font-weight: 600; margin-bottom: 6px; }
        .ws-card-meta { font-size: 12px; color: var(--text-lo); }
        .ws-card-arrow { position: absolute; top: 20px; right: 20px; color: var(--text-lo); font-size: 18px; }
        .ws-card:hover .ws-card-arrow { color: var(--signal); }
      `}</style>
    </div>
  );
}
