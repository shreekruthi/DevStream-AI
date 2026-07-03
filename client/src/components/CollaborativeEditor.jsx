import { useEffect, useRef, useState } from 'react';
import Editor from '@monaco-editor/react';
import * as Y from 'yjs';
import { MonacoBinding } from 'y-monaco';
import { SocketIOProvider } from '../hooks/SocketIOProvider.js';

/**
 * The live collaborative editor. It:
 *  1. creates a Yjs document + a Y.Text
 *  2. connects it to the backend via our SocketIOProvider
 *  3. binds the Y.Text to the Monaco model with MonacoBinding, so every
 *     keystroke flows through Yjs -> socket -> other clients, conflict-free.
 *
 * Because MonacoBinding handles the editor<->Yjs sync and our provider
 * handles Yjs<->server sync, typing in two browsers stays perfectly merged.
 */
export default function CollaborativeEditor({ socket, fileId, language }) {
  const editorRef = useRef(null);
  const bindingRef = useRef(null);
  const providerRef = useRef(null);
  const docRef = useRef(null);
  const [status, setStatus] = useState('connecting');

  const handleMount = (editor) => {
    editorRef.current = editor;
    if (socket) setupCollab(editor);
  };

  const setupCollab = (editor) => {
    // Tear down any previous binding (e.g. when switching files).
    cleanup();

    const doc = new Y.Doc();
    const yText = doc.getText('content');
    const provider = new SocketIOProvider(socket, fileId, doc);
    provider.onSync = () => setStatus('live');

    const binding = new MonacoBinding(
      yText,
      editor.getModel(),
      new Set([editor]),
      null // awareness could go here for remote cursors
    );

    docRef.current = doc;
    providerRef.current = provider;
    bindingRef.current = binding;
  };

  const cleanup = () => {
    bindingRef.current?.destroy();
    providerRef.current?.destroy();
    docRef.current?.destroy();
    bindingRef.current = null;
    providerRef.current = null;
    docRef.current = null;
  };

  // Re-bind when the file changes.
  useEffect(() => {
    if (editorRef.current && socket) {
      setStatus('connecting');
      setupCollab(editorRef.current);
    }
    return cleanup;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileId, socket]);

  return (
    <div className="editor-wrap">
      <div className="editor-statusbar mono">
        <span className={`editor-dot ${status === 'live' ? 'is-live' : ''}`} />
        {status === 'live' ? 'live · synced' : 'connecting…'}
        <span className="editor-lang">{language}</span>
      </div>
      <div className="editor-body">
        <Editor
          theme="vs-dark"
          language={language}
          onMount={handleMount}
          options={{
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 13,
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            padding: { top: 14 },
            smoothScrolling: true,
            cursorBlinking: 'smooth',
          }}
        />
      </div>

      <style>{`
        .editor-wrap { display: flex; flex-direction: column; height: 100%; }
        .editor-statusbar { display: flex; align-items: center; gap: 8px; padding: 6px 14px;
          font-size: 11px; color: var(--text-lo); border-bottom: 1px solid var(--line); background: var(--ink-800); }
        .editor-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--text-lo); }
        .editor-dot.is-live { background: var(--ok); box-shadow: 0 0 8px var(--ok); }
        .editor-lang { margin-left: auto; text-transform: uppercase; letter-spacing: 0.1em; }
        .editor-body { flex: 1; min-height: 0; }
      `}</style>
    </div>
  );
}
