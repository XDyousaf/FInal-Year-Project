// Sign in page with optional about panel
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import "./Login.css";

const ABOUT_CONTENT = (
  <>
    <h2>About EthioInsure</h2>
    <p>
      <strong>EthioInsure</strong> is an insurance management system built for the Ethiopian market. It provides a central platform to manage policies, customers, claims, leads, and finance with integrated risk analytics and AI-powered predictive modeling.
    </p>
    <p>
      The system supports road traffic accident (RTA) claim handling, fraud detection, premium recommendations, and underwriting decisions. Predictive modeling uses the Addis Ababa RTA dataset (13,063+ records) with rule based and ML (LightGBM / XGBoost) models for severity prediction and risk scoring.
    </p>
    <p>
      Key features include customer and lead management, policy and quotation workflows, claims processing with severity and status tracking, finance and payments, agent management, RTA analytics, and an AI assistant.
    </p>
  </>
);

export default function Login() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showAbout, setShowAbout] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await login(username, password);
      navigate("/dashboard");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  };

  if (showAbout) {
    return (
      <div className="login-page">
        <div className="login-form-wrap login-form-wrap--about">
          <div className="login-about-content">{ABOUT_CONTENT}</div>
          <button
            type="button"
            className="login-btn login-back-btn"
            onClick={() => setShowAbout(false)}
          >
            ← Back to Login
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="login-page">
      <div className="login-form-wrap">
        <h1 className="login-title">Sign In</h1>

        {error && <div className="login-error">{error}</div>}

        <form onSubmit={handleSubmit} className="login-form">
          <div className="form-field">
            <label>Username</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Username"
              required
              autoComplete="username"
            />
          </div>
          <div className="form-field">
            <label>Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              required
              autoComplete="current-password"
            />
          </div>
          <button type="submit" className="login-btn" disabled={loading}>
            {loading ? "Signing in…" : "Sign In"}
          </button>
        </form>
        <button
          type="button"
          className="btn btn-ghost login-about-btn"
          onClick={() => setShowAbout(true)}
        >
          About this project
        </button>
      </div>
    </div>
  );
}
