import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { useSocket } from '../hooks/useSocket.js';
import CollaborativeEditor from '../components/CollaborativeEditor.jsx';
import ReviewPanel from '../components/ReviewPanel.jsx';
import RunPanel from '../components/RunPanel.jsx';

const LANGS = ['javascript', 'python'];

export default function EditorPage() {
  const { workspaceId } = useParams();
  const navigate = useNavigate();
  const { socket, connected } = useSocket();

  const [workspace, setWorkspace] = useState(null);
  const [files, setFiles] = useState([]);
  const [activeFile, setActiveFile] = useState(null);
  const [presence, setPresence] = useState([]);

  // review + run state
  const [reviewState, setReviewState] = useState('idle');
  const [review, setReview] = useState(null);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [runState, setRunState] = useState('idle');
  const [execution, setExecution] = useState(null);
  const [runBusy, setRunBusy] = useState(false);

  const [newFileName, setNewFileName] = useState('');
  const [showNewFile, setShowNewFile] = useState(false);
  const [newFileLang, setNewFileLang] = useState('javascript');

  // invite dialog
  const [showInvite, setShowInvite] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteMsg, setInviteMsg] = useState(null); // { ok, text }
  const [inviteBusy, setInviteBusy] = useState(false);

  const invite = async (e) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setInviteBusy(true);
    setInviteMsg(null);
    try {
      await api.addMember(workspaceId, inviteEmail.trim(), 'editor');
      setInviteMsg({ ok: true, text: `${inviteEmail.trim()} can now open this workspace.` });
      setInviteEmail('');
      // refresh member avatars/count
      api.getWorkspace(workspaceId).then(({ workspace }) => setWorkspace(workspace)).catch(() => {});
    } catch (err) {
      setInviteMsg({ ok: false, text: err.message });
    } finally {
      setInviteBusy(false);
    }
  };

  // Load workspace + files
  useEffect(() => {
    api.getWorkspace(workspaceId).then(({ workspace }) => setWorkspace(workspace)).catch(() => navigate('/'));
    api.listFiles(workspaceId).then(({ files }) => {
      setFiles(files);
      if (files.length) setActiveFile(files[0]);
    });
  }, [workspaceId, navigate]);

  // Join workspace room + wire socket events
  useEffect(() => {
    if (!socket || !connected) return;
    socket.emit('workspace:join', workspaceId, () => {});

    const onPresenceJoin = (p) => setPresence((cur) => [...cur.filter((x) => x.userId !== p.userId), p]);
    const onPresenceLeave = (p) => setPresence((cur) => cur.filter((x) => x.userId !== p.userId));

    const onReviewProcessing = () => setReviewState('processing');
    const onReviewCompleted = ({ review }) => { setReview(review); setReviewState('done'); setReviewBusy(false); };
    const onReviewFailed = () => { setReviewState('done'); setReviewBusy(false); };

    const onExecRunning = () => setRunState('running');
    const onExecCompleted = ({ execution }) => { setExecution(execution); setRunState('done'); setRunBusy(false); };
    const onExecFailed = ({ error }) => { setExecution({ status: 'failed', stderr: error }); setRunState('done'); setRunBusy(false); };

    socket.on('presence:join', onPresenceJoin);
    socket.on('presence:leave', onPresenceLeave);
    socket.on('review:processing', onReviewProcessing);
    socket.on('review:completed', onReviewCompleted);
    socket.on('review:failed', onReviewFailed);
    socket.on('exec:running', onExecRunning);
    socket.on('exec:completed', onExecCompleted);
    socket.on('exec:failed', onExecFailed);

    return () => {
      socket.emit('workspace:leave', workspaceId, () => {});
      socket.off('presence:join', onPresenceJoin);
      socket.off('presence:leave', onPresenceLeave);
      socket.off('review:processing', onReviewProcessing);
      socket.off('review:completed', onReviewCompleted);
      socket.off('review:failed', onReviewFailed);
      socket.off('exec:running', onExecRunning);
      socket.off('exec:completed', onExecCompleted);
      socket.off('exec:failed', onExecFailed);
    };
  }, [socket, connected, workspaceId]);

  // Reset panels when switching files
  useEffect(() => {
    setReview(null); setReviewState('idle');
    setExecution(null); setRunState('idle');
  }, [activeFile?._id]);

  const requestReview = useCallback(async () => {
    if (!activeFile) return;
    setReviewBusy(true); setReviewState('processing'); setReview(null);
    try {
      await api.requestReview(workspaceId, activeFile._id);
      // result arrives via socket
    } catch (e) {
      setReviewBusy(false); setReviewState('idle');
      alert(e.message);
    }
  }, [activeFile, workspaceId]);

  const requestRun = useCallback(async () => {
    if (!activeFile) return;
    setRunBusy(true); setRunState('running'); setExecution(null);
    try {
      await api.requestRun(workspaceId, activeFile._id);
    } catch (e) {
      setRunBusy(false); setRunState('idle');
      alert(e.message);
    }
  }, [activeFile, workspaceId]);

  const createFile = async (e) => {
    e.preventDefault();
    if (!newFileName.trim()) return;
    try {
      const { file } = await api.createFile(workspaceId, {
        name: newFileName.trim(),
        language: newFileLang,
        content: newFileLang === 'python' ? '# new file\n' : '// new file\n',
      });
      setFiles((f) => [...f, file].sort((a, b) => a.name.localeCompare(b.name)));
      setActiveFile(file);
      setNewFileName(''); setShowNewFile(false);
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div className="ed-page">
      <header className="ed-header">
        <div className="ed-left">
          <button className="btn btn-ghost" onClick={() => navigate('/')}>←</button>
          <span className="ed-ws-name">{workspace?.name || '…'}</span>
          <span className={`ed-conn mono ${connected ? 'on' : ''}`}>
            {connected ? '● connected' : '○ offline'}
          </span>
        </div>
        <div className="ed-right">
          <div className="ed-presence">
            {presence.map((p) => (
              <span key={p.userId} className="ed-avatar" title={p.email}>
                {(p.email || '?')[0].toUpperCase()}
              </span>
            ))}
          </div>
          <button className="btn btn-ghost" onClick={() => { setShowInvite(true); setInviteMsg(null); }}>
            + Invite
          </button>
        </div>
      </header>

      {showInvite && (
        <div className="invite-overlay" onClick={() => setShowInvite(false)}>
          <div className="card invite-modal" onClick={(e) => e.stopPropagation()}>
            <div className="eyebrow">Invite to workspace</div>
            <h3 className="invite-title">Add a collaborator</h3>
            <p className="invite-sub">
              They need a DevStream account already. Enter the email they signed up with.
            </p>
            <form onSubmit={invite}>
              <input
                autoFocus
                className="field"
                type="email"
                placeholder="teammate@example.com"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
              />
              {inviteMsg && (
                <div className={`invite-msg mono ${inviteMsg.ok ? 'ok' : 'err'}`}>
                  {inviteMsg.text}
                </div>
              )}
              <div className="invite-actions">
                <button type="button" className="btn btn-ghost" onClick={() => setShowInvite(false)}>
                  Close
                </button>
                <button className="btn btn-signal" disabled={inviteBusy}>
                  {inviteBusy ? 'Adding…' : 'Add collaborator'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="ed-body">
        <aside className="ed-sidebar">
          <div className="ed-sb-head">
            <span className="eyebrow">Files</span>
            <button className="btn btn-ghost btn-sm" onClick={() => setShowNewFile(!showNewFile)}>+</button>
          </div>
          {showNewFile && (
            <form className="ed-newfile" onSubmit={createFile}>
              <input autoFocus className="field" placeholder="name.js" value={newFileName} onChange={(e) => setNewFileName(e.target.value)} />
              <select className="field" value={newFileLang} onChange={(e) => setNewFileLang(e.target.value)}>
                {LANGS.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
              <button className="btn btn-signal btn-sm">Add</button>
            </form>
          )}
          <div className="ed-filelist">
            {files.map((f) => (
              <button
                key={f._id}
                className={`ed-file mono ${activeFile?._id === f._id ? 'active' : ''}`}
                onClick={() => setActiveFile(f)}
              >
                <span className="ed-file-dot" style={{ background: f.language === 'python' ? '#3b82f6' : '#eab308' }} />
                {f.name}
              </button>
            ))}
            {files.length === 0 && <div className="ed-nofiles mono">// no files</div>}
          </div>
        </aside>

        <main className="ed-center">
          {activeFile ? (
            <>
              <div className="ed-toolbar">
                <span className="ed-filename mono">{activeFile.name}</span>
                <div className="ed-actions">
                  <button className="btn" onClick={requestReview} disabled={reviewBusy}>Review</button>
                  <button className="btn btn-signal" onClick={requestRun} disabled={runBusy}>▶ Run</button>
                </div>
              </div>
              <div className="ed-editor">
                {socket && (
                  <CollaborativeEditor socket={socket} fileId={activeFile._id} language={activeFile.language} />
                )}
              </div>
              <div className="ed-run">
                <RunPanel state={runState} execution={execution} busy={runBusy} />
              </div>
            </>
          ) : (
            <div className="ed-noselect mono">// select or create a file to begin</div>
          )}
        </main>

        <aside className="ed-review">
          <ReviewPanel state={reviewState} review={review} onRequest={requestReview} busy={reviewBusy} />
        </aside>
      </div>

      <style>{`
        .ed-page { display: flex; flex-direction: column; height: 100vh; position: relative; z-index: 1; }
        .ed-header { display: flex; justify-content: space-between; align-items: center; padding: 10px 16px;
          border-bottom: 1px solid var(--line); background: var(--ink-800); }
        .ed-left { display: flex; align-items: center; gap: 12px; }
        .ed-ws-name { font-weight: 600; font-size: 14px; }
        .ed-conn { font-size: 11px; color: var(--text-lo); }
        .ed-conn.on { color: var(--ok); }
        .ed-right { display: flex; align-items: center; gap: 14px; }
        .ed-presence { display: flex; }
        .ed-avatar { width: 28px; height: 28px; border-radius: 50%; background: var(--ink-600); color: var(--text-hi);
          display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 600;
          border: 2px solid var(--ink-800); margin-left: -6px; }
        .invite-overlay { position: fixed; inset: 0; background: rgba(4,8,16,0.7); backdrop-filter: blur(2px);
          display: flex; align-items: center; justify-content: center; z-index: 50; }
        .invite-modal { width: 100%; max-width: 420px; padding: 28px; }
        .invite-title { font-size: 20px; font-weight: 700; margin: 6px 0 8px; letter-spacing: -0.01em; }
        .invite-sub { color: var(--text-mid); font-size: 13px; margin-bottom: 18px; }
        .invite-msg { font-size: 12px; margin-top: 12px; padding: 8px 10px; border-radius: var(--radius-sm); }
        .invite-msg.ok { color: var(--ok); background: rgba(74,222,128,0.08); border: 1px solid rgba(74,222,128,0.25); }
        .invite-msg.err { color: var(--danger); background: rgba(248,113,113,0.08); border: 1px solid rgba(248,113,113,0.25); }
        .invite-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 20px; }
        .ed-body { flex: 1; display: grid; grid-template-columns: 220px 1fr 320px; min-height: 0; }
        .ed-sidebar { border-right: 1px solid var(--line); background: var(--ink-800); display: flex; flex-direction: column; }
        .ed-sb-head { display: flex; justify-content: space-between; align-items: center; padding: 14px 16px; }
        .btn-sm { padding: 4px 10px; font-size: 12px; }
        .ed-newfile { display: flex; flex-direction: column; gap: 6px; padding: 0 12px 12px; }
        .ed-filelist { flex: 1; overflow-y: auto; padding: 0 8px; }
        .ed-file { display: flex; align-items: center; gap: 8px; width: 100%; text-align: left; padding: 7px 10px;
          border-radius: var(--radius-sm); font-size: 13px; color: var(--text-mid); margin-bottom: 2px; }
        .ed-file:hover { background: var(--ink-700); color: var(--text-hi); }
        .ed-file.active { background: var(--ink-700); color: var(--text-hi); }
        .ed-file-dot { width: 7px; height: 7px; border-radius: 2px; flex-shrink: 0; }
        .ed-nofiles, .ed-noselect { color: var(--text-lo); font-size: 12px; padding: 16px; }
        .ed-noselect { display: flex; align-items: center; justify-content: center; height: 100%; }
        .ed-center { display: flex; flex-direction: column; min-width: 0; }
        .ed-toolbar { display: flex; justify-content: space-between; align-items: center; padding: 8px 16px;
          border-bottom: 1px solid var(--line); }
        .ed-filename { font-size: 13px; color: var(--text-mid); }
        .ed-actions { display: flex; gap: 8px; }
        .ed-editor { flex: 1; min-height: 0; }
        .ed-run { height: 200px; }
        .ed-review { border-left: 1px solid var(--line); background: var(--ink-800); min-width: 0; }
        @media (max-width: 1100px) {
          .ed-body { grid-template-columns: 180px 1fr; }
          .ed-review { display: none; }
        }
      `}</style>
    </div>
  );
}
