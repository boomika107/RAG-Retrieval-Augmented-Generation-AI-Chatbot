"""
RAG Chatbot Backend - FastAPI Server
Implements Retrieval-Augmented Generation using FAISS + Sentence Transformers + Anthropic Claude
"""

from fastapi import FastAPI, HTTPException, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from typing import List, Optional
import anthropic
import faiss
import numpy as np
from sentence_transformers import SentenceTransformer
import json
import os
import io
import uuid
import pdfplumber
from datetime import datetime

app = FastAPI(title="RAG Chatbot API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Global State
embedding_model = SentenceTransformer("all-MiniLM-L6-v2")
client = anthropic.Anthropic(api_key=os.environ.get("ANTHROPIC_API_KEY", ""))

index = faiss.IndexFlatL2(384)
documents: List[dict] = []
conversations: dict = {}

class ChatRequest(BaseModel):
    message: str
    session_id: Optional[str] = None
    top_k: int = 5

class AddTextRequest(BaseModel):
    text: str
    source: str = "manual"

class ChatResponse(BaseModel):
    answer: str
    sources: List[dict]
    session_id: str
    retrieved_chunks: List[str]

def chunk_text(text: str, chunk_size: int = 500, overlap: int = 50) -> List[str]:
    words = text.split()
    chunks = []
    for i in range(0, len(words), chunk_size - overlap):
        chunk = " ".join(words[i: i + chunk_size])
        if chunk:
            chunks.append(chunk)
    return chunks

def embed(texts: List[str]) -> np.ndarray:
    return embedding_model.encode(texts, normalize_embeddings=True).astype("float32")

def add_documents(texts: List[str], source: str):
    global index, documents
    embeddings = embed(texts)
    index.add(embeddings)
    for text in texts:
        documents.append({
            "id": str(uuid.uuid4()),
            "text": text,
            "source": source,
            "chunk_id": len(documents),
            "added_at": datetime.utcnow().isoformat(),
        })

def retrieve(query: str, top_k: int = 5) -> List[dict]:
    if index.ntotal == 0:
        return []
    q_emb = embed([query])
    distances, indices = index.search(q_emb, min(top_k, index.ntotal))
    results = []
    for dist, idx in zip(distances[0], indices[0]):
        if idx < len(documents):
            results.append({**documents[idx], "score": float(1 / (1 + dist))})
    return results

def build_prompt(query: str, context_chunks: List[dict], history: List[dict]):
    context = "\n\n---\n\n".join(
        f"[Source: {c['source']}]\n{c['text']}" for c in context_chunks
    )
    system = (
        "You are a helpful AI assistant that answers questions based on the provided context. "
        "Always ground your answers in the retrieved context. "
        "If the context does not contain enough information, say so clearly. "
        "Cite your sources when relevant."
    )
    messages = history[-6:] + [{"role": "user", "content": f"Context:\n{context}\n\nQuestion: {query}"}]
    return system, messages

@app.get("/")
def root():
    return {"message": "RAG Chatbot API is running", "docs": "/docs"}

@app.get("/stats")
def stats():
    return {
        "total_chunks": index.ntotal,
        "total_documents": len(set(d["source"] for d in documents)),
        "sources": list(set(d["source"] for d in documents)),
        "active_sessions": len(conversations),
    }

@app.post("/add-text")
def add_text(req: AddTextRequest):
    chunks = chunk_text(req.text)
    add_documents(chunks, req.source)
    return {"added_chunks": len(chunks), "total_chunks": index.ntotal}

@app.post("/upload-pdf")
async def upload_pdf(file: UploadFile = File(...)):
    if not file.filename.endswith(".pdf"):
        raise HTTPException(400, "Only PDF files are supported")
    contents = await file.read()
    text = ""
    with pdfplumber.open(io.BytesIO(contents)) as pdf:
        for page in pdf.pages:
            text += (page.extract_text() or "") + "\n"
    if not text.strip():
        raise HTTPException(400, "Could not extract text from PDF")
    chunks = chunk_text(text)
    add_documents(chunks, file.filename)
    return {"filename": file.filename, "added_chunks": len(chunks), "total_chunks": index.ntotal}

@app.post("/upload-txt")
async def upload_txt(file: UploadFile = File(...)):
    contents = await file.read()
    text = contents.decode("utf-8", errors="ignore")
    chunks = chunk_text(text)
    add_documents(chunks, file.filename)
    return {"filename": file.filename, "added_chunks": len(chunks), "total_chunks": index.ntotal}

@app.post("/chat", response_model=ChatResponse)
def chat(req: ChatRequest):
    session_id = req.session_id or str(uuid.uuid4())
    if session_id not in conversations:
        conversations[session_id] = []
    retrieved = retrieve(req.message, req.top_k)
    system, messages = build_prompt(req.message, retrieved, conversations[session_id])
    response = client.messages.create(
        model="claude-sonnet-4-6",
        max_tokens=1500,
        system=system,
        messages=messages,
    )
    answer = response.content[0].text
    conversations[session_id].append({"role": "user", "content": req.message})
    conversations[session_id].append({"role": "assistant", "content": answer})
    return ChatResponse(
        answer=answer,
        sources=[{"source": c["source"], "score": round(c["score"], 3)} for c in retrieved],
        session_id=session_id,
        retrieved_chunks=[c["text"][:200] + "..." for c in retrieved],
    )

@app.post("/chat/stream")
def chat_stream(req: ChatRequest):
    session_id = req.session_id or str(uuid.uuid4())
    if session_id not in conversations:
        conversations[session_id] = []
    retrieved = retrieve(req.message, req.top_k)
    system, messages = build_prompt(req.message, retrieved, conversations[session_id])

    def generate():
        full_response = ""
        meta = json.dumps({
            "type": "meta",
            "session_id": session_id,
            "sources": [{"source": c["source"], "score": round(c["score"], 3)} for c in retrieved],
        })
        yield f"data: {meta}\n\n"
        with client.messages.stream(
            model="claude-sonnet-4-6",
            max_tokens=1500,
            system=system,
            messages=messages,
        ) as stream:
            for text in stream.text_stream:
                full_response += text
                payload = json.dumps({"type": "text", "content": text})
                yield f"data: {payload}\n\n"
        conversations[session_id].append({"role": "user", "content": req.message})
        conversations[session_id].append({"role": "assistant", "content": full_response})
        yield f"data: {json.dumps({'type': 'done'})}\n\n"

    return StreamingResponse(generate(), media_type="text/event-stream")

@app.delete("/session/{session_id}")
def clear_session(session_id: str):
    conversations.pop(session_id, None)
    return {"cleared": session_id}

@app.delete("/knowledge-base")
def clear_knowledge_base():
    global index, documents
    index = faiss.IndexFlatL2(384)
    documents = []
    return {"message": "Knowledge base cleared"}
