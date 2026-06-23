import { useState, FormEvent } from "react";
import { useRouter } from "next/router";
import { API_URL } from "../lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const res = await fetch(`${API_URL}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });

      if (res.status === 401) {
        setError("Invalid username or password.");
      } else if (!res.ok) {
        setError(`Login failed. (Status: ${res.status})`);
      } else {
        const data = await res.json();
        localStorage.setItem("access_token", data.access_token);
        router.push("/extract");
      }
    } catch (err) {
      setError("Could not reach the backend.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="container">
      <div className="login-card">
        <h1>Sign In</h1>
        <p className="subtitle">Enter your credentials to access the recipe service.</p>

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="username">Username</label>
            <input
              id="username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="admin"
              autoComplete="username"
              required
            />
          </div>

          <div className="field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="current-password"
              required
            />
          </div>

          {error && (
            <div className="error-box" role="alert">
              <span className="error-icon">⚠</span>
              <span>{error}</span>
            </div>
          )}

          <button type="submit" disabled={loading || !username || !password} className="btn">
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>
      </div>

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
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .container {
          width: 100%;
          max-width: 420px;
          padding: 1.5rem;
        }
        .login-card {
          background: rgba(17, 24, 39, 0.85);
          backdrop-filter: blur(12px);
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 16px;
          padding: 2.5rem;
          box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
        }
        h1 {
          font-size: 1.875rem;
          font-weight: 700;
          background: linear-gradient(135deg, #60a5fa, #3b82f6);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          margin-bottom: 0.5rem;
        }
        .subtitle {
          color: #9ca3af;
          font-size: 0.9rem;
          margin-bottom: 2rem;
        }
        .field {
          margin-bottom: 1.25rem;
        }
        label {
          display: block;
          font-size: 0.875rem;
          font-weight: 600;
          color: #e5e7eb;
          margin-bottom: 0.375rem;
        }
        input[type="text"],
        input[type="password"] {
          width: 100%;
          background: #1f2937;
          border: 1px solid #374151;
          color: #fff;
          border-radius: 8px;
          padding: 0.75rem 1rem;
          font-family: inherit;
          font-size: 1rem;
          outline: none;
          transition: border-color 0.2s;
        }
        input[type="text"]:focus,
        input[type="password"]:focus {
          border-color: #3b82f6;
        }
        .error-box {
          background: rgba(239, 68, 68, 0.15);
          border: 1px solid rgba(239, 68, 68, 0.3);
          border-radius: 8px;
          padding: 0.875rem 1rem;
          margin-bottom: 1.25rem;
          display: flex;
          align-items: center;
          gap: 0.625rem;
          color: #fca5a5;
          font-size: 0.875rem;
        }
        .error-icon {
          font-size: 1.1rem;
          flex-shrink: 0;
        }
        .btn {
          width: 100%;
          background: #2563eb;
          color: #fff;
          border: none;
          border-radius: 8px;
          padding: 0.875rem;
          font-size: 1rem;
          font-weight: 600;
          cursor: pointer;
          transition: background-color 0.2s, transform 0.1s;
          margin-top: 0.5rem;
        }
        .btn:hover:not(:disabled) {
          background: #1d4ed8;
        }
        .btn:active:not(:disabled) {
          transform: scale(0.99);
        }
        .btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
      `}</style>
    </div>
  );
}
