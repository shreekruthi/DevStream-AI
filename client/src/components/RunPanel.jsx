export default function RunPanel({ state, execution, busy }) {
  const statusColor = {
    completed: 'var(--ok)',
    failed: 'var(--danger)',
    timeout: 'var(--warn)',
    running: 'var(--signal)',
  }[execution?.status] || 'var(--text-lo)';

  return (
    <div className="run-panel">
      <div className="run-head">
        <div className="eyebrow">Output</div>
        {execution && (
          <div className="run-status mono" style={{ color: statusColor }}>
            {execution.status}
            {execution.durationMs ? ` · ${execution.durationMs}ms` : ''}
            {execution.engine ? ` · ${execution.engine}` : ''}
          </div>
        )}
      </div>

      <div className="run-body mono">
        {state === 'idle' && !execution && (
          <div className="run-empty">// press Run to execute in a sandboxed container</div>
        )}
        {(state === 'running' || busy) && (
          <div className="run-running"><span className="pulse" /> executing in isolated container…</div>
        )}
        {execution && state !== 'running' && (
          <>
            {execution.stdout && <pre className="run-out">{execution.stdout}</pre>}
            {execution.stderr && <pre className="run-err">{execution.stderr}</pre>}
            {execution.timedOut && (
              <div className="run-note run-warn">⏱ Killed after timeout — possible infinite loop.</div>
            )}
            {!execution.stdout && !execution.stderr && !execution.timedOut && (
              <div className="run-empty">// (no output)</div>
            )}
          </>
        )}
      </div>

      <style>{`
        .run-panel { display: flex; flex-direction: column; height: 100%; border-top: 1px solid var(--line); }
        .run-head { display: flex; justify-content: space-between; align-items: center; padding: 8px 16px; border-bottom: 1px solid var(--line); background: var(--ink-800); }
        .run-status { font-size: 11px; }
        .run-body { flex: 1; overflow-y: auto; padding: 12px 16px; font-size: 12.5px; line-height: 1.6; }
        .run-empty { color: var(--text-lo); }
        .run-running { display: flex; align-items: center; gap: 10px; color: var(--signal); }
        .run-out { color: var(--text-hi); white-space: pre-wrap; word-break: break-word; }
        .run-err { color: var(--danger); white-space: pre-wrap; word-break: break-word; margin-top: 8px; }
        .run-note { margin-top: 10px; padding: 8px 10px; border-radius: var(--radius-sm); font-size: 12px; }
        .run-warn { background: rgba(251,191,36,0.1); border: 1px solid rgba(251,191,36,0.3); color: var(--warn); }
      `}</style>
    </div>
  );
}
