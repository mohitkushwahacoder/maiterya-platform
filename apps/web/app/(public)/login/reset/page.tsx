import { ResetPasswordForm } from "@ui/reset-password-form";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Reset password" };

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const params = await searchParams;
  return (
    <section className="section">
      <div className="container narrow">
        <h1>Choose a new password</h1>
        <ResetPasswordForm token={params.token ?? ""} />
      </div>
    </section>
  );
}
