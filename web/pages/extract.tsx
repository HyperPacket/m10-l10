import { useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import { ExtractResponse } from "../lib/types";
import { authFetch, API_URL } from "../lib/api";

export default function ExtractPage() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [result, setResult] = useState<ExtractResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit() {
    if (!text.trim()) return;
    setLoading(true);
    setError("");
    setResult(null);

    try {
      const res = await authFetch(`${API_URL}/extract`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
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
        const data: ExtractResponse = await res.json();
        setResult(data);
      }
    } catch (err) {
      setError("Could not reach the backend.");
    } finally {
      setLoading(false);
    }
  }

  // A helper function to render the text with highlighted entity spans inline
  function renderHighlightedText() {
    if (!result || !result.entities || result.entities.length === 0) {
      return <p className="plain-text">{text}</p>;
    }

    const elements = [];
    let lastIndex = 0;

    result.entities.forEach((ent, idx) => {
      // Add preceding plain text
      if (ent.start > lastIndex) {
        elements.push(text.substring(lastIndex, ent.start));
      }
      // Add entity span
      elements.push(
        <span
          key={`ent-${idx}`}
          className="entity-span-highlight"
          data-testid="entity-span"
          title={ent.label}
        >
          {ent.text}
          <span className="entity-label-badge">{ent.label}</span>
        </span>
      );
      lastIndex = ent.end;
    });

    // Add remaining plain text
    if (lastIndex < text.length) {
      elements.push(text.substring(lastIndex));
    }

    return <div className="highlighted-container">{elements}</div>;
  }

  return (
    <div className="container">
      <header>
        <Link href="/" className="back-link">← Back to Dashboard</Link>
        <h1>Extract — Named Entity Recognition</h1>
        <p className="subtitle">Run spaCy NER pipeline on raw culinary text to extract ingredients, techniques, regions, and dates.</p>
      </header>

      <div className="card">
        <label htmlFor="text-input" className="label">Input Text</label>
        <textarea
          id="text-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="e.g. Akira Kurosawa directed Seven Samurai in 1954."
          maxLength={5000}
          rows={6}
        />
        <div className="char-count">{text.length}/5000 characters</div>
        
        <button onClick={submit} disabled={!text.trim() || loading} className="btn">
          {loading ? "Extracting..." : "Extract"}
        </button>
      </div>

      {error && (
        <div className="error-box">
          <span className="error-icon">⚠️</span>
          <span className="error-text">{error}</span>
        </div>
      )}

      {result && (
        <div className="result-container animate-fade-in">
          <h2>Extraction Results</h2>
          
          <div className="result-grid">
            <div className="interactive-preview">
              <h3>Inline Visualization</h3>
              {renderHighlightedText()}
            </div>

            <div className="entities-list">
              <h3>Entities List ({result.entities.length})</h3>
              {result.entities.length === 0 ? (
                <p className="no-results">No entities detected.</p>
              ) : (
                <div className="scrollable-list">
                  {result.entities.map((ent, idx) => (
                    <div key={idx} className="entity-card" data-testid="entity-span">
                      <div className="entity-header">
                        <span className="entity-text">{ent.text}</span>
                        <span className="entity-label">{ent.label}</span>
                      </div>
                      <div className="entity-meta">
                        Index: {ent.start} to {ent.end}
                      </div>
                    </div>
                  ))}
                </div>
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
          background: linear-gradient(135deg, #60a5fa, #3b82f6);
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
        textarea {
          width: 100%;
          background: #1f2937;
          border: 1px solid #374151;
          color: #fff;
          border-radius: 8px;
          padding: 0.75rem;
          font-family: inherit;
          font-size: 1rem;
          resize: vertical;
          outline: none;
          transition: border-color 0.2s;
        }
        textarea:focus {
          border-color: #3b82f6;
        }
        .char-count {
          text-align: right;
          font-size: 0.75rem;
          color: #6b7280;
          margin-top: 0.25rem;
        }
        .btn {
          margin-top: 1rem;
          background: #2563eb;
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
          background: #1d4ed8;
        }
        .btn:active:not(:disabled) {
          transform: scale(0.98);
        }
        .btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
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
        .result-container {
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
        h3 {
          font-size: 1.125rem;
          color: #e5e7eb;
          margin-bottom: 0.75rem;
        }
        .result-grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: 1.5rem;
        }
        @media(min-width: 768px) {
          .result-grid {
            grid-template-columns: 1fr 1fr;
          }
        }
        .interactive-preview {
          background: #111827;
          border-radius: 8px;
          padding: 1rem;
          border: 1px solid #1f2937;
        }
        .highlighted-container {
          line-height: 1.8;
          white-space: pre-wrap;
          font-size: 1rem;
        }
        .entity-span-highlight {
          background: rgba(59, 130, 246, 0.2);
          border-bottom: 2px solid #3b82f6;
          padding: 0.125rem 0.25rem;
          margin: 0 0.125rem;
          border-radius: 4px;
          position: relative;
          display: inline-flex;
          align-items: center;
        }
        .entity-label-badge {
          font-size: 0.65rem;
          font-weight: 700;
          background: #2563eb;
          color: #fff;
          padding: 0.125rem 0.375rem;
          border-radius: 3px;
          margin-left: 0.25rem;
          text-transform: uppercase;
        }
        .scrollable-list {
          max-height: 300px;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 0.5rem;
        }
        .entity-card {
          background: #1f2937;
          border: 1px solid #374151;
          border-radius: 8px;
          padding: 0.75rem;
          transition: transform 0.2s;
        }
        .entity-card:hover {
          transform: translateY(-2px);
          border-color: #3b82f6;
        }
        .entity-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 0.25rem;
        }
        .entity-text {
          font-weight: 600;
          color: #fff;
        }
        .entity-label {
          font-size: 0.75rem;
          background: #374151;
          color: #9ca3af;
          padding: 0.125rem 0.5rem;
          border-radius: 9999px;
          text-transform: uppercase;
          font-weight: 600;
        }
        .entity-meta {
          font-size: 0.75rem;
          color: #6b7280;
        }
        .no-results {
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
