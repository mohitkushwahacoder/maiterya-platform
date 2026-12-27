import { repos } from "@core/repos/demo";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Get Help",
  description:
    "Verified emergency and child-help contacts: 112 (ERSS) and 1098 (Child Helpline). This website is not an emergency service.",
};

export const dynamic = "force-dynamic";

/** J3 — help centre: statutory routes surfaced, never intermediated (docs/07 J3). */
export default async function GetHelpPage() {
  const contacts = await repos().content.helpContacts();

  return (
    <section className="section">
      <div className="container narrow">
        <h1>Get help</h1>
        <div className="notice notice-help">
          <p>
            If a child is in danger, or you need urgent help, use the official numbers below.
            <strong> This website is not an emergency service.</strong>
          </p>
        </div>

        <ul className="contact-list">
          {contacts.map((c) => (
            <li key={c.id} className="card contact-card">
              <a href={`tel:${c.number}`} className="contact-number">
                {c.number}
              </a>
              <div>
                <h2>{c.nameEn}</h2>
                <p>{c.whenToUseEn}</p>
                <p lang="hi">{c.nameHi} — {c.whenToUseHi}</p>
              </div>
            </li>
          ))}
        </ul>

        <div className="card">
          <h2>Concerned about something in a MAITERYA programme?</h2>
          <p>
            Contact our designated safeguarding focal point through the{" "}
            <a href="/contact">contact page</a>. For anything urgent, always call 112 or 1098 first.
            We follow our safeguarding policy, and our staff are required to route suspected offences
            to statutory authorities without delay.
          </p>
          <p className="text-small">
            संपर्क पृष्ठ के माध्यम से हमारे सुरक्षा संपर्क व्यक्ति से संपर्क करें। किसी भी तत्काल मामले में
            हमेशा पहले 112 या 1098 पर कॉल करें।
          </p>
        </div>
      </div>
    </section>
  );
}
