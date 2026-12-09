"use client";

import React, { useEffect, useState } from "react";

const GONABASE_URL =
  process.env.NEXT_PUBLIC_GONABASE_URL || "http://localhost:5000";
const PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_GONABASE_PUBLISHABLE_KEY || "";
const APP_ID = process.env.NEXT_PUBLIC_GONABASE_APP_ID || "";
const REDIRECT_URI =
  process.env.NEXT_PUBLIC_REDIRECT_URI || "http://localhost:3001/callback";

interface CheckResult {
  status: number | string;
  ok: boolean;
  payload: unknown;
}

export default function IntegrationDashboard() {
  const [appConfigResult, setAppConfigResult] = useState<CheckResult | null>(
    null,
  );
  const [validRedirectResult, setValidRedirectResult] =
    useState<CheckResult | null>(null);
  const [invalidRedirectResult, setInvalidRedirectResult] =
    useState<CheckResult | null>(null);

  const [email, setEmail] = useState("devtest2026@example.com");
  const [password, setPassword] = useState("TestPassword123!");
  const [fullName, setFullName] = useState("Integration User");
  const [authMode, setAuthMode] = useState<"login" | "register">("login");

  const [authResult, setAuthResult] = useState<CheckResult | null>(null);
  const [invalidTokenResult, setInvalidTokenResult] =
    useState<CheckResult | null>(null);
  const [loading, setLoading] = useState(false);

  async function runSdkBrowserChecks() {
    // 1. Browser -> GoNaBase GET /api/v1/sdk/v1/app-config (tests dynamic per-app CORS + pk_*)
    try {
      const res = await fetch(`${GONABASE_URL}/api/v1/sdk/v1/app-config`, {
        headers: { "X-GoNaBase-Publishable-Key": PUBLISHABLE_KEY },
      });
      const data = await res.json();
      setAppConfigResult({ status: res.status, ok: res.ok, payload: data });
    } catch (err) {
      setAppConfigResult({
        status: "NETWORK/CORS_ERROR",
        ok: false,
        payload: err instanceof Error ? err.message : String(err),
      });
    }

    // 2. Browser -> GoNaBase POST /api/v1/sdk/v1/auth/validate-redirect (allowed URL)
    try {
      const res = await fetch(
        `${GONABASE_URL}/api/v1/sdk/v1/auth/validate-redirect`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-GoNaBase-Publishable-Key": PUBLISHABLE_KEY,
          },
          body: JSON.stringify({ redirectUri: REDIRECT_URI }),
        },
      );
      const data = await res.json();
      setValidRedirectResult({ status: res.status, ok: res.ok, payload: data });
    } catch (err) {
      setValidRedirectResult({
        status: "NETWORK/CORS_ERROR",
        ok: false,
        payload: err instanceof Error ? err.message : String(err),
      });
    }

    // 3. Browser -> GoNaBase POST /api/v1/sdk/v1/auth/validate-redirect (disallowed URL)
    try {
      const res = await fetch(
        `${GONABASE_URL}/api/v1/sdk/v1/auth/validate-redirect`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-GoNaBase-Publishable-Key": PUBLISHABLE_KEY,
          },
          body: JSON.stringify({
            redirectUri: "https://evil.example.com/callback",
          }),
        },
      );
      const data = await res.json();
      setInvalidRedirectResult({
        status: res.status,
        ok: res.ok,
        payload: data,
      });
    } catch (err) {
      setInvalidRedirectResult({
        status: "NETWORK/CORS_ERROR",
        ok: false,
        payload: err instanceof Error ? err.message : String(err),
      });
    }
  }

  useEffect(() => {
    void runSdkBrowserChecks();
  }, []);

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setAuthResult(null);
    try {
      const endpoint =
        authMode === "login" ? "/api/auth/login" : "/api/auth/register";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          authMode === "login"
            ? { email, password }
            : { email, password, fullName },
        ),
      });
      const data = await res.json();
      setAuthResult({ status: res.status, ok: res.ok, payload: data });
    } catch (err) {
      setAuthResult({
        status: "ERROR",
        ok: false,
        payload: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setLoading(false);
    }
  }

  async function handleInvalidTokenTest() {
    try {
      const res = await fetch("/api/auth/verify-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "invalid.jwt.token.for.testing" }),
      });
      const data = await res.json();
      setInvalidTokenResult({ status: res.status, ok: res.ok, payload: data });
    } catch (err) {
      setInvalidTokenResult({
        status: "ERROR",
        ok: false,
        payload: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const cardStyle: React.CSSProperties = {
    background: "#18181b",
    border: "1px solid #27272a",
    borderRadius: 10,
    padding: 16,
    marginBottom: 16,
  };

  const preStyle: React.CSSProperties = {
    background: "#09090b",
    border: "1px solid #27272a",
    borderRadius: 6,
    padding: 12,
    fontSize: 12,
    overflowX: "auto",
    marginTop: 8,
    color: "#a1a1aa",
  };

  return (
    <main style={{ maxWidth: 960, margin: "0 auto", padding: "32px 20px" }}>
      <h1 style={{ fontSize: 26, fontWeight: 700, marginBottom: 4 }}>
        Test Client App — GoNaBase Auth Integration
      </h1>
      <p style={{ color: "#a1a1aa", marginBottom: 24, fontSize: 14 }}>
        Connected to <code>{GONABASE_URL}</code> • App ID:{" "}
        <code>{APP_ID}</code>
      </p>

      <section style={cardStyle}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <h2 style={{ fontSize: 18, margin: 0 }}>
            1. Browser SDK Checks (Direct CORS + Publishable Key)
          </h2>
          <button
            type="button"
            onClick={() => void runSdkBrowserChecks()}
            style={{
              background: "#27272a",
              color: "#fff",
              border: "none",
              borderRadius: 6,
              padding: "6px 12px",
              cursor: "pointer",
            }}
          >
            Re-run SDK Checks
          </button>
        </div>

        <div style={{ marginTop: 12 }}>
          <strong>GET /api/v1/sdk/v1/app-config:</strong>{" "}
          <span
            data-testid="app-config-status"
            style={{ color: appConfigResult?.ok ? "#4ade80" : "#f87171" }}
          >
            {appConfigResult ? `HTTP ${appConfigResult.status}` : "Loading..."}
          </span>
          <pre style={preStyle}>
            {JSON.stringify(appConfigResult?.payload, null, 2)}
          </pre>
        </div>

        <div style={{ marginTop: 12 }}>
          <strong>
            POST /api/v1/sdk/v1/auth/validate-redirect (Allowed:{" "}
            {REDIRECT_URI}):
          </strong>{" "}
          <span
            data-testid="valid-redirect-status"
            style={{ color: validRedirectResult?.ok ? "#4ade80" : "#f87171" }}
          >
            {validRedirectResult
              ? `HTTP ${validRedirectResult.status}`
              : "Loading..."}
          </span>
          <pre style={preStyle}>
            {JSON.stringify(validRedirectResult?.payload, null, 2)}
          </pre>
        </div>

        <div style={{ marginTop: 12 }}>
          <strong>
            POST /api/v1/sdk/v1/auth/validate-redirect (Disallowed:
            evil.example.com):
          </strong>{" "}
          <span
            data-testid="invalid-redirect-status"
            style={{
              color:
                invalidRedirectResult && !invalidRedirectResult.ok
                  ? "#4ade80"
                  : "#f87171",
            }}
          >
            {invalidRedirectResult
              ? `HTTP ${invalidRedirectResult.status} (Expected 400/422 rejection)`
              : "Loading..."}
          </span>
          <pre style={preStyle}>
            {JSON.stringify(invalidRedirectResult?.payload, null, 2)}
          </pre>
        </div>
      </section>

      <section style={cardStyle}>
        <h2 style={{ fontSize: 18, marginTop: 0 }}>
          2. User Authentication + Server-Side Token & User Verification
        </h2>
        <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
          <button
            type="button"
            onClick={() => setAuthMode("login")}
            style={{
              padding: "6px 12px",
              borderRadius: 6,
              border: "1px solid #3f3f46",
              background: authMode === "login" ? "#2563eb" : "#18181b",
              color: "#fff",
              cursor: "pointer",
            }}
          >
            Sign In (Login)
          </button>
          <button
            type="button"
            onClick={() => setAuthMode("register")}
            style={{
              padding: "6px 12px",
              borderRadius: 6,
              border: "1px solid #3f3f46",
              background: authMode === "register" ? "#2563eb" : "#18181b",
              color: "#fff",
              cursor: "pointer",
            }}
          >
            Register User
          </button>
        </div>

        <form
          onSubmit={(e) => void handleAuthSubmit(e)}
          style={{ display: "grid", gap: 10, maxWidth: 420 }}
        >
          {authMode === "register" && (
            <input
              type="text"
              placeholder="Full name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              style={{
                padding: "8px 10px",
                borderRadius: 6,
                border: "1px solid #3f3f46",
                background: "#09090b",
                color: "#fff",
              }}
            />
          )}
          <input
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            style={{
              padding: "8px 10px",
              borderRadius: 6,
              border: "1px solid #3f3f46",
              background: "#09090b",
              color: "#fff",
            }}
          />
          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            style={{
              padding: "8px 10px",
              borderRadius: 6,
              border: "1px solid #3f3f46",
              background: "#09090b",
              color: "#fff",
            }}
          />
          <button
            type="submit"
            disabled={loading}
            style={{
              padding: "10px 14px",
              borderRadius: 6,
              border: "none",
              background: "#22c55e",
              color: "#052e16",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {loading
              ? "Working..."
              : authMode === "login"
                ? "Sign In & Verify via SDK"
                : "Register via GoNaBase"}
          </button>
        </form>

        {authResult && (
          <div style={{ marginTop: 14 }}>
            <strong>Auth Result:</strong>{" "}
            <span
              data-testid="auth-result-status"
              style={{ color: authResult.ok ? "#4ade80" : "#f87171" }}
            >
              HTTP {authResult.status}
            </span>
            <pre style={preStyle}>
              {JSON.stringify(authResult.payload, null, 2)}
            </pre>
          </div>
        )}
      </section>

      <section style={cardStyle}>
        <h2 style={{ fontSize: 18, marginTop: 0 }}>
          3. Negative Security Check: Invalid Token Rejection
        </h2>
        <button
          type="button"
          onClick={() => void handleInvalidTokenTest()}
          style={{
            padding: "8px 14px",
            borderRadius: 6,
            border: "1px solid #ef4444",
            background: "#450a0a",
            color: "#fecaca",
            cursor: "pointer",
          }}
        >
          Test Invalid Token against /sdk/v1/auth/verify-token
        </button>
        {invalidTokenResult && (
          <div style={{ marginTop: 12 }}>
            <strong>Verify Invalid Token Result:</strong>{" "}
            <span data-testid="invalid-token-status">
              HTTP {invalidTokenResult.status}
            </span>
            <pre style={preStyle}>
              {JSON.stringify(invalidTokenResult.payload, null, 2)}
            </pre>
          </div>
        )}
      </section>
    </main>
  );
}
