import React, { useState, useRef, useEffect, useCallback } from 'react';
import { sendMessageStream, addText, uploadFile, getStats, clearKnowledgeBase } from './api';
import './App.css';

// ─── Icons (inline SVG) ────────────────────────────────────────────────────
const SendIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="22" y1="2" x2="11" y2="13"></line>
    <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
  </svg>
);
const BotIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="11" width="18" height="10" rx="2"></rect>
    <circle cx="12" cy="5" r="2"></circle>
    <path d="M12 7v4"></path>
    <line x1="8" y1="16" x2="8" y2="16"></line>
    <line x1="16" y1="16" x2="16" y2="16"></line>
  </svg>
);
const UserIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
    <circle cx="12" cy="7" r="4"></circle>
  </svg>
);
const UploadIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
    <polyline points="17 8 12 3 7 8"></polyline>
    <line x1="12" y1="3" x2="12" y2="15"></line>
  </svg>
);
const DatabaseIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <ellipse cx="12" cy="5" rx="9" ry="3"></ellipse>
    <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"></path>
    <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"></path>
  </svg>
);
const TrashIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6"></polyline>
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
  </svg>
);
const ChevronIcon = ({ open }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
    style={{ transform: open ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }}>
    <polyline points="6 9 12 15 18 9"></polyline>
  </svg>
);

// ─── Source Badge ─────────────────────────────────────────────────────────
function SourceBadge({ source, score }) {
  return (
    <span className="source-badge">
      <span className="source-name">{source}</span>
      <span className="source-score">{(score * 100).toFixed(0)}%</span>
    </span>
  );
}

// ─── Message Component ────────────────────────────────────────────────────
function Message({ msg }) {
  const [showSources, setShowSources] = useState(false);
  const isUser = msg.role === 'user';

  return (
    <div className={`message ${isUser ? 'user' : 'assistant'}`}>
      <div className="message-avatar">
        {isUser ? <UserIcon /> : <BotIcon />}
      </div>
      <div className="message-content">
        <div className="message-bubble">
          <p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.7 }}>{msg.content}</p>
          {msg.streaming && <span className="cursor-blink">▊</span>}
        </div>
        {msg.sources && msg.sources.length > 0 && (
          <div className="sources-section">
            <button className="sources-toggle" onClick={() => setShowSources(!showSources)}>
              <DatabaseIcon />
              <span>{msg.sources.length} source{msg.sources.length > 1 ? 's' : ''} retrieved</span>
              <ChevronIcon open={showSources} />
            </button>
            {showSources && (
              <div className="sources-list">
                {msg.sources.map((s, i) => (
                  <SourceBadge key={i} source={s.source} score={s.score} />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Knowledge Base Panel ─────────────────────────────────────────────────
function KnowledgePanel({ stats, onRefresh }) {
  const [text, setText] = useState('');
  const [source, setSource] = useState('');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('');
  const fileRef = useRef();

  const handleAddText = async () => {
    if (!text.trim()) return;
    setLoading(true);
    try {
      const res = await addText(text, source || 'manual-input');
      setStatus(`✓ Added ${res.added_chunks} chunks`);
      setText(''); setSource('');
      onRefresh();
    } catch { setStatus('✗ Failed to add text'); }
    setLoading(false);
  };

  const handleUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setLoading(true);
    setStatus('Uploading...');
    try {
      const type = file.name.endsWith('.pdf') ? 'pdf' : 'txt';
      const res = await uploadFile(file, type);
      setStatus(`✓ Uploaded: ${res.added_chunks} chunks from "${res.filename}"`);
      onRefresh();
    } catch { setStatus('✗ Upload failed'); }
    setLoading(false);
    fileRef.current.value = '';
  };

  const handleClear = async () => {
    if (!window.confirm('Clear all knowledge base data?')) return;
    await clearKnowledgeBase();
    setStatus('✓ Knowledge base cleared');
    onRefresh();
  };

  return (
    <div className="knowledge-panel">
      <div className="panel-header">
        <DatabaseIcon />
        <h2>Knowledge Base</h2>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-value">{stats?.total_chunks ?? '—'}</div>
          <div className="stat-label">Total Chunks</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{stats?.total_documents ?? '—'}</div>
          <div className="stat-label">Documents</div>
        </div>
      </div>

      {stats?.sources?.length > 0 && (
        <div className="sources-list-panel">
          {stats.sources.map((s, i) => (
            <div key={i} className="source-item">📄 {s}</div>
          ))}
        </div>
      )}

      <div className="panel-section">
        <label className="panel-label">Upload File (PDF or TXT)</label>
        <div className="upload-area" onClick={() => fileRef.current.click()}>
          <UploadIcon />
          <span>Click to upload</span>
          <input ref={fileRef} type="file" accept=".pdf,.txt" onChange={handleUpload} style={{ display: 'none' }} />
        </div>
      </div>

      <div className="panel-section">
        <label className="panel-label">Add Text Directly</label>
        <input
          className="panel-input"
          placeholder="Source name (optional)"
          value={source}
          onChange={e => setSource(e.target.value)}
        />
        <textarea
          className="panel-textarea"
          placeholder="Paste your text here..."
          value={text}
          onChange={e => setText(e.target.value)}
          rows={4}
        />
        <button className="panel-btn primary" onClick={handleAddText} disabled={loading || !text.trim()}>
          {loading ? 'Processing...' : 'Add to Knowledge Base'}
        </button>
      </div>

      {status && <div className="status-msg">{status}</div>}

      <button className="panel-btn danger" onClick={handleClear}>
        <TrashIcon /> Clear All Data
      </button>
    </div>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────
export default function App() {
  const [messages, setMessages] = useState([
    { id: 0, role: 'assistant', content: 'Hello! I am your RAG-powered AI assistant. Upload documents or add text to my knowledge base, then ask me anything about them.' }
  ]);
  const [input, setInput] = useState('');
  const [sessionId, setSessionId] = useState(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [stats, setStats] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const bottomRef = useRef();
  const inputRef = useRef();

  const refreshStats = useCallback(async () => {
    try { setStats(await getStats()); } catch {}
  }, []);

  useEffect(() => { refreshStats(); }, [refreshStats]);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  const sendMessage = async () => {
    if (!input.trim() || isStreaming) return;
    const userMsg = { id: Date.now(), role: 'user', content: input };
    const assistantId = Date.now() + 1;
    const assistantMsg = { id: assistantId, role: 'assistant', content: '', streaming: true, sources: [] };

    setMessages(prev => [...prev, userMsg, assistantMsg]);
    setInput('');
    setIsStreaming(true);

    let currentSid = sessionId;

    try {
      await sendMessageStream(
        userMsg.content,
        currentSid,
        5,
        (chunk) => {
          setMessages(prev => prev.map(m =>
            m.id === assistantId ? { ...m, content: m.content + chunk } : m
          ));
        },
        (meta) => {
          if (!currentSid) { setSessionId(meta.session_id); currentSid = meta.session_id; }
          setMessages(prev => prev.map(m =>
            m.id === assistantId ? { ...m, sources: meta.sources } : m
          ));
        },
        () => {
          setMessages(prev => prev.map(m =>
            m.id === assistantId ? { ...m, streaming: false } : m
          ));
          setIsStreaming(false);
          refreshStats();
        }
      );
    } catch (err) {
      setMessages(prev => prev.map(m =>
        m.id === assistantId ? { ...m, content: 'Error: Could not connect to backend. Make sure the server is running.', streaming: false } : m
      ));
      setIsStreaming(false);
    }
  };

  const handleKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  };

  return (
    <div className="app">
      {/* Sidebar */}
      <div className={`sidebar ${sidebarOpen ? 'open' : 'closed'}`}>
        <KnowledgePanel stats={stats} onRefresh={refreshStats} />
      </div>

      {/* Main Chat */}
      <div className="main">
        <header className="chat-header">
          <button className="sidebar-toggle" onClick={() => setSidebarOpen(!sidebarOpen)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="3" y1="6" x2="21" y2="6"></line>
              <line x1="3" y1="12" x2="21" y2="12"></line>
              <line x1="3" y1="18" x2="21" y2="18"></line>
            </svg>
          </button>
          <div className="header-title">
            <BotIcon />
            <div>
              <h1>RAG Chatbot</h1>
              <span className="header-sub">Retrieval-Augmented Generation</span>
            </div>
          </div>
          <div className="header-stats">
            {stats && <span>{stats.total_chunks} chunks indexed</span>}
          </div>
        </header>

        <div className="messages-container">
          {messages.map(msg => <Message key={msg.id} msg={msg} />)}
          <div ref={bottomRef} />
        </div>

        <div className="input-area">
          <div className="input-wrapper">
            <textarea
              ref={inputRef}
              className="chat-input"
              placeholder="Ask anything about your documents..."
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKey}
              rows={1}
              disabled={isStreaming}
            />
            <button
              className={`send-btn ${isStreaming ? 'loading' : ''}`}
              onClick={sendMessage}
              disabled={!input.trim() || isStreaming}
            >
              {isStreaming ? <span className="spinner"></span> : <SendIcon />}
            </button>
          </div>
          <p className="input-hint">Press Enter to send · Shift+Enter for new line</p>
        </div>
      </div>
    </div>
  );
}
