# 🤖 RAG Chatbot — Full Stack Project

A production-ready AI Chatbot with **Retrieval-Augmented Generation (RAG)** using:
- **Backend**: FastAPI + FAISS + Sentence Transformers + Anthropic Claude
- **Frontend**: React 18 with real-time streaming

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        USER QUERY                           │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────────────────┐
│              EMBEDDING MODEL (MiniLM-L6-v2)                 │
│              Convert query → 384-dim vector                 │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────────────────┐
│              FAISS VECTOR STORE                             │
│              Cosine similarity search → Top-K chunks        │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────────────────┐
│              PROMPT BUILDER                                 │
│              [Context chunks] + [Chat history] + [Query]    │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────────────────┐
│              CLAUDE (claude-sonnet-4-6)                     │
│              Streaming response with source citations       │
└─────────────────────────────────────────────────────────────┘
```

---

## 🚀 Quick Start

### Prerequisites
- Python 3.10+
- Node.js 18+
- Anthropic API Key → https://console.anthropic.com

### 1. Backend Setup

```bash
cd backend

# Create virtual environment
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Set API key
export ANTHROPIC_API_KEY=sk-ant-...   # Windows: set ANTHROPIC_API_KEY=sk-ant-...

# Run server
uvicorn main:app --reload --port 8000
```

Backend running at: http://localhost:8000  
API docs at: http://localhost:8000/docs

### 2. Frontend Setup

```bash
cd frontend
npm install
npm start
```

Frontend running at: http://localhost:3000

### 3. Docker (Both services at once)

```bash
# Set your API key in .env
echo "ANTHROPIC_API_KEY=sk-ant-your-key" > .env

docker-compose up --build
```

---

## 📡 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/stats` | Knowledge base statistics |
| POST | `/add-text` | Add raw text to knowledge base |
| POST | `/upload-pdf` | Upload PDF document |
| POST | `/upload-txt` | Upload TXT file |
| POST | `/chat` | Chat (non-streaming) |
| POST | `/chat/stream` | Chat with streaming SSE |
| DELETE | `/session/{id}` | Clear a chat session |
| DELETE | `/knowledge-base` | Clear all indexed data |

### Example: Add Text

```bash
curl -X POST http://localhost:8000/add-text \
  -H "Content-Type: application/json" \
  -d '{"text": "The capital of France is Paris.", "source": "geography"}'
```

### Example: Chat

```bash
curl -X POST http://localhost:8000/chat \
  -H "Content-Type: application/json" \
  -d '{"message": "What is the capital of France?"}'
```

---

## 🔧 Configuration

### Chunk Settings (backend/main.py)
```python
chunk_text(text, chunk_size=500, overlap=50)
```

### Retrieval (API)
```json
{ "message": "your query", "top_k": 5 }
```

### Model
Change `claude-sonnet-4-6` in `main.py` to any Anthropic model.

---

## 📂 Project Structure

```
rag-chatbot/
├── backend/
│   ├── main.py              # FastAPI app + RAG logic
│   ├── requirements.txt     # Python dependencies
│   ├── Dockerfile
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── App.js           # Main React component
│   │   ├── App.css          # Styles
│   │   ├── api.js           # API client
│   │   └── index.js         # Entry point
│   ├── public/index.html
│   ├── package.json
│   └── Dockerfile
├── docker-compose.yml
└── README.md
```

---

## 💡 How RAG Works

1. **Indexing**: Documents are split into ~500-word chunks → embedded as 384-dim vectors → stored in FAISS
2. **Retrieval**: User query is embedded → FAISS finds top-K most similar chunks via cosine similarity
3. **Generation**: Retrieved chunks + conversation history → fed as context to Claude → Claude answers grounded in the retrieved content

---

## 🛠️ Extending the Project

- **Persistent storage**: Replace in-memory FAISS with ChromaDB or Pinecone
- **Authentication**: Add JWT middleware in FastAPI
- **Multi-modal**: Add image embedding support
- **Re-ranking**: Add a cross-encoder re-ranker after FAISS retrieval
- **Evaluation**: Add RAGAs for retrieval quality metrics
