const BASE = process.env.REACT_APP_API_URL || 'http://localhost:8000';

export async function sendMessage(message, sessionId, topK = 5) {
  const res = await fetch(`${BASE}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, session_id: sessionId, top_k: topK }),
  });
  if (!res.ok) throw new Error('Chat request failed');
  return res.json();
}

export async function sendMessageStream(message, sessionId, topK = 5, onChunk, onMeta, onDone) {
  const res = await fetch(`${BASE}/chat/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, session_id: sessionId, top_k: topK }),
  });
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n\n');
    buffer = lines.pop();
    for (const line of lines) {
      if (!line.startsWith('data: ')) continue;
      const data = JSON.parse(line.slice(6));
      if (data.type === 'meta') onMeta(data);
      else if (data.type === 'text') onChunk(data.content);
      else if (data.type === 'done') onDone();
    }
  }
}

export async function addText(text, source = 'manual') {
  const res = await fetch(`${BASE}/add-text`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, source }),
  });
  return res.json();
}

export async function uploadFile(file, type = 'pdf') {
  const form = new FormData();
  form.append('file', file);
  const res = await fetch(`${BASE}/upload-${type}`, { method: 'POST', body: form });
  if (!res.ok) throw new Error('Upload failed');
  return res.json();
}

export async function getStats() {
  const res = await fetch(`${BASE}/stats`);
  return res.json();
}

export async function clearKnowledgeBase() {
  const res = await fetch(`${BASE}/knowledge-base`, { method: 'DELETE' });
  return res.json();
}
