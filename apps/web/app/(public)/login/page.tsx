import { LoginForm } from "@ui/login-form";
import { DemoTotpHint } from "@ui/demo-totp-hint";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Login" };

export default function LoginPage() {
  return (
    <section className="section">
      <div className="container narrow">
        <h1>Sign in</h1>
        <LoginForm />
        <DemoTotpHint />
        <p className="text-small">
          <Link href="/">Back to the public site</Link> · No account?{" "}
          <Link href="/get-involved/volunteer">Apply to volunteer first</Link> — invitations follow
          approval.
        </p>
      </div>
    </section>
  );
}
