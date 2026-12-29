import { ForgotPasswordForm } from "@ui/forgot-password-form";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Forgot password" };

export default function ForgotPasswordPage() {
  return (
    <section className="section">
      <div className="container narrow">
        <h1>Forgot your password?</h1>
        <p className="text-small">
          Enter your account email and we will send a reset link. Links expire in 30 minutes and
          work once.
        </p>
        <ForgotPasswordForm />
      </div>
    </section>
  );
}
