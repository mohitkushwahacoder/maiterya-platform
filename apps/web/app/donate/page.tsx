import Link from "next/link";
import type { Metadata } from "next";
import { DonateForm } from "@ui/donate-form";
import { donationsGate, earmarkableProjects, MIN_AMOUNT_PAISE, MAX_AMOUNT_PAISE } from "@core/repos/finance";
import { paymentGateway } from "@core/repos/gateway";

export const metadata: Metadata = {
  title: "Donate",
  description: "How to support MAITERYA's climate action and child rights work in India.",
};

export const dynamic = "force-dynamic";

/**
 * Donation surface (docs/15 §1): pre-gate this stays an honest information
 * page (no fake checkout, no deductibility claims); post-gate the real
 * donate form renders. The gate state is read server-side from stored
 * metadata — never from anything the browser can influence.
 */
export default function DonatePage() {
  const gate = donationsGate();

  if (gate.enabled) {
    const sandbox = (() => {
      try { return paymentGateway().driver === "sandbox"; } catch { return false; }
    })();
    return (
      <section className="section">
        <div className="container narrow">
          <h1>Support our work</h1>
          <p>
            Donations fund plantation with survival checks, clean-up drives, and child-rights
            education. We publish verified impact and issue numbered, publicly auditable receipts.
          </p>
          <DonateForm
            config={{
              enabled: true,
              minAmountPaise: MIN_AMOUNT_PAISE,
              maxAmountPaise: MAX_AMOUNT_PAISE,
              sandbox,
              deduction80g: gate.metadata?.deduction80g
                ? { number: gate.metadata.deduction80g.number, validTo: gate.metadata.deduction80g.validTo }
                : null,
              purposes: [
                { type: "general", label: "General fund" },
                ...earmarkableProjects().map((p) => ({ type: "project" as const, label: p.title, projectId: p.id })),
              ],
            }}
          />
        </div>
      </section>
    );
  }

  return (
    <section className="section">
      <div className="container narrow">
        <h1>Support our work</h1>
        <p>
          Donations fund plantation with survival checks, clean-up drives, and child-rights
          education. We publish verified impact and intend online giving to work end-to-end.
        </p>

        <div className="notice notice-info">
          <h2>Online donations: being set up</h2>
          <p>
            Online giving is being set up and will open once our legal and payment-gateway
            readiness is verified and recorded. We do not claim tax deductibility for donations at
            this time; such statements will appear only with a verified 80G approval.
          </p>
          <p>
            Foreign contributions cannot be accepted online at this stage.
          </p>
        </div>

        <h2>Ways to support right now</h2>
        <ul className="card-list">
          <li className="card">
            <h3>Volunteer time</h3>
            <p>Field activities, education sessions and remote support.</p>
            <Link href="/get-involved/volunteer" className="text-link">Apply to volunteer →</Link>
          </li>
          <li className="card">
            <h3>Talk to us about giving</h3>
            <p>
              For Indian donors and institutions, our team can discuss options and documentation
              directly.
            </p>
            <Link href="/contact" className="text-link">Contact the team →</Link>
          </li>
          <li className="card">
            <h3>Partner with us</h3>
            <p>Schools and companies can partner on programmes and CSR projects.</p>
            <Link href="/partners" className="text-link">Partnerships →</Link>
          </li>
        </ul>
      </div>
    </section>
  );
}
