const SEV_ORDER = { high: 0, medium: 1, low: 2, info: 3 };

export default function ReviewPanel({ state, review, onRequest, busy }) {
  return (
    <div className="review-panel">
      <div className="rp-head">
        <div className="eyebrow">AI Reviewer</div>
        <button className="btn btn-signal btn-sm" onClick={onRequest} disabled={busy}>
          {busy ? 'Analyzing…' : 'Review code'}
        </button>
      </div>

      {state === 'idle' && !review && (
        <div className="rp-empty mono">
          // run a review to see findings<br />
          The reviewer checks correctness, performance, security &amp; style.
        </div>
      )}

      {(state === 'processing' || busy) && (
        <div className="rp-processing">
          <span className="pulse" />
          <span>Senior engineer is reviewing… <span className="mono rp-dim">(runs in a background worker)</span></span>
        </div>
      )}

      {review && state !== 'processing' && (
        <div className="rp-result">
          <div className="rp-summary">{review.summary}</div>
          <div className="rp-meta mono">
            {review.findings.length} finding{review.findings.length !== 1 ? 's' : ''}
            {review.durationMs ? ` · ${review.durationMs}ms` : ''}
          </div>
          <div className="rp-findings">
            {[...review.findings]
              .sort((a, b) => (SEV_ORDER[a.severity] ?? 9) - (SEV_ORDER[b.severity] ?? 9))
              .map((f, i) => (
                <div key={i} className={`finding sev-${f.severity}`}>
                  <div className="finding-top">
                    <span className={`sev-badge sev-badge-${f.severity} mono`}>{f.severity}</span>
                    <span className="finding-cat mono">{f.category}</span>
                    {f.line != null && <span className="finding-line mono">L{f.line}</span>}
                  </div>
                  <div className="finding-msg">{f.message}</div>
                  {f.suggestion && <div className="finding-fix">{f.suggestion}</div>}
                </div>
              ))}
            {review.findings.length === 0 && (
              <div className="rp-clean mono">✓ No issues found. Clean code.</div>
            )}
          </div>
        </div>
      )}

      <style>{`
        .review-panel { display: flex; flex-direction: column; height: 100%; overflow: hidden; }
        .rp-head { display: flex; justify-content: space-between; align-items: center; padding: 14px 16px; border-bottom: 1px solid var(--line); }
        .btn-sm { padding: 6px 12px; font-size: 12px; }
        .rp-empty { padding: 24px 16px; color: var(--text-lo); font-size: 12px; line-height: 1.8; }
        .rp-processing { display: flex; align-items: center; gap: 12px; padding: 20px 16px; color: var(--text-mid); font-size: 13px; }
        .rp-dim { color: var(--text-lo); font-size: 11px; }
        .rp-result { overflow-y: auto; padding: 16px; }
        .rp-summary { font-size: 13px; color: var(--text-hi); margin-bottom: 8px; line-height: 1.5; }
        .rp-meta { font-size: 11px; color: var(--text-lo); margin-bottom: 16px; }
        .rp-findings { display: flex; flex-direction: column; gap: 10px; }
        .finding { border: 1px solid var(--line); border-left-width: 3px; border-radius: var(--radius-sm); padding: 12px; background: var(--ink-800); }
        .finding.sev-high { border-left-color: var(--sev-high); }
        .finding.sev-medium { border-left-color: var(--sev-medium); }
        .finding.sev-low { border-left-color: var(--sev-low); }
        .finding.sev-info { border-left-color: var(--sev-info); }
        .finding-top { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
        .sev-badge { font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; padding: 2px 6px; border-radius: 3px; font-weight: 700; }
        .sev-badge-high { background: rgba(248,113,113,0.15); color: var(--sev-high); }
        .sev-badge-medium { background: rgba(251,191,36,0.15); color: var(--sev-medium); }
        .sev-badge-low { background: rgba(96,165,250,0.15); color: var(--sev-low); }
        .sev-badge-info { background: rgba(148,163,184,0.15); color: var(--sev-info); }
        .finding-cat { font-size: 11px; color: var(--text-mid); }
        .finding-line { font-size: 11px; color: var(--text-lo); margin-left: auto; }
        .finding-msg { font-size: 13px; color: var(--text-hi); margin-bottom: 6px; }
        .finding-fix { font-size: 12px; color: var(--text-mid); padding-top: 6px; border-top: 1px dashed var(--line); }
        .rp-clean { color: var(--ok); padding: 16px 0; font-size: 13px; }
      `}</style>
    </div>
  );
}
