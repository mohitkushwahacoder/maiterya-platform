"use client";

import { useEffect, useState } from "react";

/**
 * Demo helper (never in production): shows a working 6-digit TOTP code for the
 * seeded admin account so the MFA step can actually be completed in the preview.
 * Mirrors the RFC 6238 algorithm the server uses (core/auth/crypto.ts).
 */
export function DemoTotpHint() {
  const [code, setCode] = useState<string | null>(null);
  const [secs, setSecs] = useState(0);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval>;
    async function compute() {
      const res = await fetch("/api/v1/auth/demo-totp");
      if (res.ok) {
        const body = (await res.json()) as { code?: string; expiresIn?: number };
        if (body.code) {
          setCode(body.code);
          setSecs(body.expiresIn ?? 30);
        }
      }
    }
    compute();
    timer = setInterval(compute, 5000);
    return () => clearInterval(timer);
  }, []);

  if (!code) return null;

  return (
    <div className="card" style={{ marginTop: "1.25rem", padding: "1rem 1.25rem" }}>
      <h2 style={{ marginTop: 0 }}>Demo sign-in helper</h2>
      <p className="text-small" style={{ margin: 0 }}>
        This preview is seeded with demo accounts. The admin account requires an authenticator
        code — the current valid code is:
      </p>
      <p style={{ fontSize: "1.6rem", fontWeight: 700, letterSpacing: "0.2em", margin: "0.5rem 0" }}>
        {code}
      </p>
      <p className="text-small" style={{ margin: 0 }}>
        refreshes in ~{secs}s · admin@maiterya.example / ChangeMe!Admin123 · writer@maiterya.example /
        ChangeMe!Writer123 (content editor, no MFA) · contentreview@maiterya.example /
        ChangeMe!CReview123 (content reviewer, no MFA) · meena.field@maiterya.example /
        ChangeMe!Field123 (field worker, Jaipur district scope — offline-capable field reporting)
      </p>
    </div>
  );
}
