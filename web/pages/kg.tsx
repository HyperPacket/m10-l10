import { useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import { KGResponse } from "../lib/types";
import { authFetch, API_URL } from "../lib/api";

interface UnsupportedDetail {
  reason: "unsupported_question";
  supported_patterns: string[];
}

export default function KgPage() {
  const router = useRouter();
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState<KGResponse | null>(null);
  const [error, setError] = useState("");
  const [unsupportedDetail, setUnsupportedDetail] = useState<UnsupportedDetail | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit() {
    if (!question.trim()) return;
    setLoading(true);
    setError("");
    setUnsupportedDetail(null);
    setResult(null);

    try {
      const res = await authFetch(`${API_URL}/kg/query`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question }),
      });

      if (res.status === 401) {
        router.push("/login");
        return;
      } else if (res.status === 403) {
        setError("Insufficient scope — your credential does not have access to this endpoint.");
      } else if (res.status === 422) {
        const data = await res.json();
        // Check if it is a structured UnsupportedQueryError
        if (data.detail && data.detail.reason === "unsupported_question") {
          setUnsupportedDetail(data.detail);
        } else {
          setError(JSON.stringify(data.detail || data));
        }
      } else if (res.status === 503) {
        setError("The backend is starting up — please try again in a moment.");
      } else if (!res.ok) {
        setError(`Could not reach the backend. (Status: ${res.status})`);
      } else {
        const data: KGResponse = await res.json();
        setResult(data);
      }
    } catch (err) {
      setError("Could not reach the backend.");
    } finally {
      setLoading(false);
    }
  }

  const tableHeaders = result && result.rows.length > 0 ? Object.keys(result.rows[0]) : [];

  return (
    <div className="container">
      <header>
        <Link href="/" className="back-link">← Back to Dashboard</Link>
        <h1>Knowledge Graph — Recipe Query</h1>
        <p className="subtitle">Translate natural language questions into structured Cypher queries and execute them against Neo4j.</p>
      </header>

      <div className="card">
        <label htmlFor="question-input" className="label">Ask the Knowledge Graph</label>
        <div className="input-group">
          <input
            id="question-input"
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="e.g. Find Sichuan recipes"
            maxLength={500}
          />
          <button onClick={submit} disabled={!question.trim() || loading} className="btn">
            {loading ? "Searching..." : "Ask"}
          </button>
        </div>
        <div className="suggestions">
          <span>Try: </span>
          <button onClick={() => setQuestion("Find vegetarian recipes")}>Find vegetarian recipes</button>
          <button onClick={() => setQuestion("Find recipes that use ginger")}>Find recipes that use ginger</button>
          <button onClick={() => setQuestion("Find substitutes for soy sauce")}>Find substitutes for soy sauce</button>
        </div>
      </div>

      {error && (
        <div className="error-box">
          <span className="error-icon">⚠️</span>
          <span className="error-text">{error}</span>
        </div>
      )}

      {unsupportedDetail && (
        <div className="unsupported-box animate-fade-in">
          <div className="error-header">
            <span className="error-icon">❌</span>
            <h3>Unsupported Question Shape</h3>
          </div>
          <p className="error-desc">The query compiler did not recognize your question. It must match one of the supported patterns below:</p>
          <ul className="patterns-list">
            {unsupportedDetail.supported_patterns.map((pat, idx) => (
              <li key={idx} onClick={() => setQuestion(pat.replace(/\{.*?\}/g, ""))}>
                <code>{pat}</code>
              </li>
            ))}
          </ul>
        </div>
      )}

      {result && (
        <div className="result-container animate-fade-in">
          <div className="cypher-header">
            <h2>Generated Cypher Query</h2>
            <span className="count-badge">{result.count} rows returned</span>
          </div>
          <pre className="cypher-pre"><code>{result.cypher}</code></pre>

          <h2>Query Results</h2>
          {result.rows.length === 0 ? (
            <p className="no-results">No records found matching this query.</p>
          ) : (
            <div className="table-responsive">
              <table>
                <thead>
                  <tr>
                    {tableHeaders.map((hdr) => (
                      <th key={hdr}>{hdr}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.rows.map((row, idx) => (
                    <tr key={idx} data-testid="kg-row">
                      {tableHeaders.map((hdr) => (
                        <td key={hdr}>
                          {typeof row[hdr] === "object" ? JSON.stringify(row[hdr]) : String(row[hdr])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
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
          background: linear-gradient(135deg, #10b981, #059669);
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
          border-color: #10b981;
        }
        .btn {
          background: #10b981;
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
          background: #059669;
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
          border-color: #10b981;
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
        .unsupported-box {
          background: rgba(245, 158, 11, 0.1);
          border: 1px solid rgba(245, 158, 11, 0.25);
          border-radius: 12px;
          padding: 1.5rem;
          margin-bottom: 1.5rem;
        }
        .unsupported-box h3 {
          color: #fbbf24;
          font-size: 1.125rem;
        }
        .error-header {
          display: flex;
          align-items: center;
          margin-bottom: 0.5rem;
        }
        .error-desc {
          color: #d1d5db;
          font-size: 0.9rem;
          margin-bottom: 1rem;
        }
        .patterns-list {
          list-style: none;
          display: grid;
          grid-template-columns: 1fr;
          gap: 0.5rem;
        }
        @media(min-width: 768px) {
          .patterns-list {
            grid-template-columns: 1fr 1fr;
          }
        }
        .patterns-list li {
          background: rgba(31, 41, 55, 0.6);
          border: 1px solid #374151;
          border-radius: 6px;
          padding: 0.5rem 0.75rem;
          cursor: pointer;
          transition: background 0.2s, border-color 0.2s;
        }
        .patterns-list li:hover {
          background: #1f2937;
          border-color: #fbbf24;
        }
        .patterns-list code {
          color: #f59e0b;
          font-size: 0.85rem;
        }
        .result-container {
          background: rgba(17, 24, 39, 0.7);
          backdrop-filter: blur(12px);
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 12px;
          padding: 1.5rem;
          box-shadow: 0 4px 20px rgba(0, 0, 0, 0.2);
          margin-bottom: 2rem;
        }
        .cypher-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 0.75rem;
        }
        .count-badge {
          background: rgba(16, 185, 129, 0.15);
          color: #34d399;
          font-size: 0.75rem;
          font-weight: 700;
          padding: 0.25rem 0.75rem;
          border-radius: 9999px;
          border: 1px solid rgba(16, 185, 129, 0.3);
        }
        .cypher-pre {
          background: #0d1117;
          border: 1px solid #30363d;
          border-radius: 8px;
          padding: 1rem;
          color: #58a6ff;
          font-family: 'Courier New', Courier, monospace;
          font-size: 0.9rem;
          overflow-x: auto;
          margin-bottom: 1.5rem;
        }
        h2 {
          font-size: 1.25rem;
          margin-bottom: 0.75rem;
          color: #fff;
        }
        .table-responsive {
          overflow-x: auto;
          border: 1px solid #374151;
          border-radius: 8px;
        }
        table {
          width: 100%;
          border-collapse: collapse;
          font-size: 0.925rem;
        }
        th {
          background: #1f2937;
          color: #e5e7eb;
          font-weight: 600;
          border-bottom: 1px solid #374151;
          text-transform: capitalize;
        }
        th, td {
          padding: 0.75rem 1rem;
          text-align: left;
        }
        td {
          border-bottom: 1px solid #1f2937;
          color: #d1d5db;
        }
        tr:last-child td {
          border-bottom: none;
        }
        tr:hover td {
          background: rgba(31, 41, 55, 0.4);
          color: #fff;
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
