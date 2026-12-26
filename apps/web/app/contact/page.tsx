import { EnquiryForm } from "@ui/enquiry-form";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Contact",
  description: "Contact MAITERYA — general enquiries, partnerships, media, and the safeguarding route.",
};

const CHANNELS = [
  {
    title: "General enquiries",
    body: "Questions about our work, programmes or this website.",
    type: "general" as const,
  },
  {
    title: "Schools & institutions",
    body: "Partnering on education programmes, workshops or eco-clubs.",
    type: "school" as const,
  },
  {
    title: "CSR & corporate partnerships",
    body: "Project-wise proposals, utilisation reporting and volunteering days.",
    type: "csr" as const,
  },
  {
    title: "Media",
    body: "Interviews, field visits and press material.",
    type: "media" as const,
  },
];

export default function ContactPage() {
  return (
    <section className="section">
      <div className="container narrow">
        <h1>Contact us</h1>
        <p>
          Route your message to the right team. We reply within three working days for general
          enquiries.
        </p>

        <div className="notice notice-help">
          <h2>Child safety concerns</h2>
          <p>
            For anything urgent, call <strong>112</strong> or <strong>1098</strong> first. Our
            safeguarding focal point can be reached through the form below (select &quot;General&quot;
            and mark it safeguarding) or the{" "}
            <a href="/child-rights/get-help">help page</a>. We route suspected offences to statutory
            authorities — never hold reports internally.
          </p>
        </div>

        <ul className="channel-list">
          {CHANNELS.map((c) => (
            <li key={c.type} className="card">
              <h2>{c.title}</h2>
              <p>{c.body}</p>
            </li>
          ))}
        </ul>

        <h2>Send a message</h2>
        <EnquiryForm />
      </div>
    </section>
  );
}
