import { useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import { RAGResponse } from "../lib/types";
import { authFetch, API_URL } from "../lib/api";

export default function RagPage() {
  const router = useRouter();
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState<RAGResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit() {
    if (!question.trim()) return;
    setLoading(true);
    setError("");
    setResult(null);

    try {
      const res = await authFetch(`${API_URL}/rag/answer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, k: 4 }),
      });

      if (res.status === 401) {
        router.push("/login");
        return;
      } else if (res.status === 403) {
        setError("Insufficient scope — your credential does not have access to this endpoint.");
      } else if (res.status === 422) {
        const data = await res.json();
        setError(JSON.stringify(data.detail || data));
      } else if (res.status === 503) {
        setError("The backend is starting up — please try again in a moment.");
      } else if (!res.ok) {
        setError(`Could not reach the backend. (Status: ${res.status})`);
      } else {
        const data: RAGResponse = await res.json();
        setResult(data);
      }
    } catch (err) {
      setError("Could not reach the backend.");
    } finally {
      setLoading(false);
    }
  }

  function renderAnswer(answerText: string) {
    if (!answerText) return null;
    const parts = [];
    const regex = /\[(\d+)\]/g;
    let lastIndex = 0;
    let match;

    while ((match = regex.exec(answerText)) !== null) {
      const matchIndex = match.index;
      if (matchIndex > lastIndex) {
        parts.push(answerText.substring(lastIndex, matchIndex));
      }

      const numStr = match[1];
      parts.push(
        <span
          key={`cite-${matchIndex}`}
          className="citation-badge"
          data-testid="citation-marker"
          title={`Citation Source #${numStr}`}
        >
          [{numStr}]
        </span>
      );

      lastIndex = regex.lastIndex;
    }

    if (lastIndex < answerText.length) {
      parts.push(answerText.substring(lastIndex));
    }

    return <div className="rag-answer-content">{parts}</div>;
  }

  return (
    <div className="container">
      <header>
        <Link href="/" className="back-link">← Back to Dashboard</Link>
        <h1>RAG — Cited Answer</h1>
        <p className="subtitle">Retrieve context from the recipes vector database and generate grounded, cited answers using Flan-T5.</p>
      </header>

      <div className="card">
        <label htmlFor="question-input" className="label">Ask a recipe question</label>
        <div className="input-group">
          <input
            id="question-input"
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="e.g. How do I prep ginger for stir-fry?"
            maxLength={500}
          />
          <button onClick={submit} disabled={!question.trim() || loading} className="btn">
            {loading ? "Thinking..." : "Ask"}
          </button>
        </div>
        <div className="suggestions">
          <span>Try: </span>
          <button onClick={() => setQuestion("How do I prep ginger for stir-fry?")}>How do I prep ginger?</button>
          <button onClick={() => setQuestion("What are the ingredients in mapo tofu?")}>What are the ingredients in mapo tofu?</button>
        </div>
      </div>

      {error && (
        <div className="error-box">
          <span className="error-icon">⚠️</span>
          <span className="error-text">{error}</span>
        </div>
      )}

      {loading && (
        <div className="loading-container">
          <div className="spinner"></div>
          <p>Processing question & generating grounded response...</p>
        </div>
      )}

      {result && (
        <div className="result-container animate-fade-in">
          <div className="answer-section">
            <h2>Grounded Answer</h2>
            {renderAnswer(result.answer)}
          </div>

          <div className="meta-section">
            <div className="confidence-card">
              <h3>Confidence Score</h3>
              <div className="confidence-value">{(result.confidence * 100).toFixed(1)}%</div>
              <div className="progress-bar">
                <div className="progress" style={{ width: `${result.confidence * 100}%` }}></div>
              </div>
            </div>

            <div className="citations-card">
              <h3>Citations ({result.citations.length})</h3>
              {result.citations.length === 0 ? (
                <p className="no-citations">No citations extracted. Refusal sentinel triggered.</p>
              ) : (
                <ul className="citations-list">
                  {result.citations.map((cite, idx) => (
                    <li key={idx} className="citation-item">
                      <span className="citation-num">[{idx + 1}]</span>
                      <span className="chunk-id">Chunk ID: {cite.chunk_id}</span>
                      <span className="score-badge">Relevance: {(cite.score * 100).toFixed(1)}%</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      <style jsx global>{`
        * {
          box-sizing: border-box;
          margin: 0;
          padding: 0;
        }
        body {
          background-color: #0b0f19;
          color: #f3f4f6;
          font-family: 'Inter', system-ui, -apple-system, sans-serif;
          min-height: 100vh;
        }
        .container {
          max-width: 900px;
          margin: 0 auto;
          padding: 2.5rem 1.5rem;
        }
        header {
          margin-bottom: 2rem;
        }
        .back-link {
          color: #3b82f6;
          text-decoration: none;
          font-size: 0.875rem;
          display: inline-block;
          margin-bottom: 0.75rem;
          transition: color 0.2s;
        }
        .back-link:hover {
          color: #60a5fa;
        }
        h1 {
          font-size: 2.25rem;
          font-weight: 700;
          background: linear-gradient(135deg, #a855f7, #7c3aed);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          margin-bottom: 0.5rem;
        }
        .subtitle {
          color: #9ca3af;
          font-size: 1rem;
        }
        .card {
          background: rgba(17, 24, 39, 0.7);
          backdrop-filter: blur(12px);
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 12px;
          padding: 1.5rem;
          margin-bottom: 1.5rem;
          box-shadow: 0 4px 20px rgba(0, 0, 0, 0.2);
        }
        .label {
          display: block;
          font-weight: 600;
          margin-bottom: 0.5rem;
          color: #e5e7eb;
        }
        .input-group {
          display: flex;
          gap: 0.5rem;
          margin-bottom: 0.75rem;
        }
        input[type="text"] {
          flex: 1;
          background: #1f2937;
          border: 1px solid #374151;
          color: #fff;
          border-radius: 8px;
          padding: 0.75rem;
          font-family: inherit;
          font-size: 1rem;
          outline: none;
          transition: border-color 0.2s;
        }
        input[type="text"]:focus {
          border-color: #a855f7;
        }
        .btn {
          background: #8b5cf6;
          color: #fff;
          border: none;
          border-radius: 8px;
          padding: 0.75rem 1.5rem;
          font-size: 1rem;
          font-weight: 600;
          cursor: pointer;
          transition: background-color 0.2s, transform 0.1s;
        }
        .btn:hover:not(:disabled) {
          background: #7c3aed;
        }
        .btn:active:not(:disabled) {
          transform: scale(0.98);
        }
        .btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
        .suggestions {
          font-size: 0.825rem;
          color: #9ca3af;
          display: flex;
          flex-wrap: wrap;
          gap: 0.5rem;
          align-items: center;
        }
        .suggestions button {
          background: #1f2937;
          border: 1px solid #374151;
          color: #cbd5e1;
          border-radius: 4px;
          padding: 0.25rem 0.5rem;
          cursor: pointer;
          transition: background 0.2s, border-color 0.2s;
        }
        .suggestions button:hover {
          background: #374151;
          border-color: #a855f7;
          color: #fff;
        }
        .error-box {
          background: rgba(239, 68, 68, 0.15);
          border: 1px solid rgba(239, 68, 68, 0.3);
          border-radius: 8px;
          padding: 1rem;
          margin-bottom: 1.5rem;
          display: flex;
          align-items: center;
        }
        .error-icon {
          margin-right: 0.75rem;
          font-size: 1.25rem;
        }
        .error-text {
          color: #fca5a5;
          font-size: 0.875rem;
        }
        .loading-container {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 3rem;
          background: rgba(17, 24, 39, 0.5);
          border-radius: 12px;
          border: 1px solid rgba(255, 255, 255, 0.05);
          margin-bottom: 1.5rem;
        }
        .spinner {
          width: 40px;
          height: 40px;
          border: 4px solid rgba(139, 92, 246, 0.1);
          border-left-color: #8b5cf6;
          border-radius: 50%;
          animation: spin 1s linear infinite;
          margin-bottom: 1rem;
        }
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
        .result-container {
          display: grid;
          grid-template-columns: 1fr;
          gap: 1.5rem;
          margin-bottom: 2rem;
        }
        @media(min-width: 768px) {
          .result-container {
            grid-template-columns: 3fr 2fr;
          }
        }
        .answer-section {
          background: rgba(17, 24, 39, 0.7);
          backdrop-filter: blur(12px);
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 12px;
          padding: 1.5rem;
          box-shadow: 0 4px 20px rgba(0, 0, 0, 0.2);
        }
        h2 {
          font-size: 1.5rem;
          margin-bottom: 1.25rem;
          color: #fff;
        }
        .rag-answer-content {
          font-size: 1.1rem;
          line-height: 1.8;
          color: #e5e7eb;
        }
        .citation-badge {
          background: rgba(139, 92, 246, 0.2);
          color: #a78bfa;
          font-weight: 700;
          font-size: 0.85rem;
          padding: 0.125rem 0.375rem;
          border-radius: 4px;
          margin: 0 0.125rem;
          cursor: pointer;
          border: 1px solid rgba(139, 92, 246, 0.4);
          transition: background 0.2s, transform 0.1s;
          display: inline-block;
        }
        .citation-badge:hover {
          background: rgba(139, 92, 246, 0.4);
          transform: translateY(-1px);
        }
        .meta-section {
          display: flex;
          flex-direction: column;
          gap: 1.5rem;
        }
        .confidence-card, .citations-card {
          background: rgba(17, 24, 39, 0.7);
          backdrop-filter: blur(12px);
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 12px;
          padding: 1.25rem;
          box-shadow: 0 4px 20px rgba(0, 0, 0, 0.2);
        }
        h3 {
          font-size: 1.1rem;
          margin-bottom: 0.75rem;
          color: #fff;
        }
        .confidence-value {
          font-size: 2.25rem;
          font-weight: 800;
          color: #a855f7;
          margin-bottom: 0.5rem;
        }
        .progress-bar {
          background: #1f2937;
          height: 6px;
          border-radius: 9999px;
          overflow: hidden;
        }
        .progress {
          background: linear-gradient(90deg, #a855f7, #7c3aed);
          height: 100%;
          border-radius: 9999px;
        }
        .citations-list {
          list-style: none;
          display: flex;
          flex-direction: column;
          gap: 0.75rem;
        }
        .citation-item {
          background: #111827;
          border: 1px solid #1f2937;
          border-radius: 8px;
          padding: 0.75rem;
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 0.875rem;
        }
        .citation-num {
          font-weight: 700;
          color: #a78bfa;
        }
        .chunk-id {
          color: #d1d5db;
        }
        .score-badge {
          background: rgba(139, 92, 246, 0.15);
          color: #c084fc;
          font-size: 0.75rem;
          padding: 0.125rem 0.5rem;
          border-radius: 9999px;
          border: 1px solid rgba(139, 92, 246, 0.3);
        }
        .no-citations {
          color: #6b7280;
          font-style: italic;
        }
        .animate-fade-in {
          animation: fadeIn 0.3s ease-out forwards;
        }
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
}
