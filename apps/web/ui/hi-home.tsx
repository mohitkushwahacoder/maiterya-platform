import { repos } from "@core/repos/demo";
import Link from "next/link";

/* ── Hindi home (locale prefix /hi — docs/08 §1): all UI text in Hindi, content from repos with hi fields ── */

export const HiHomePage = async () => {
  const [projects, impact] = await Promise.all([
    repos().content.listPublishedProjects(),
    repos().content.impactMetrics(),
  ]);
  return (
    <div lang="hi">
      <section className="hero">
        <div className="container">
          <h1>भारत में जलवायु कार्य और बाल अधिकार का डिजिटल घर</h1>
          <p>
            मैत्रेय समुदायों, स्कूलों और स्वयंसेवकों के साथ काम करता है — पेड़ लगाना, पड़ोस साफ करना,
            और बच्चों के अधिकारों की रक्षा करना। स्वतंत्र रूप से देखें; तैयार होने पर जुड़ें।
          </p>
          <div className="hero-ctas">
            <Link href="/hi/projects" className="btn btn-primary">परियोजनाएँ देखें</Link>
            <Link href="/get-involved/volunteer" className="btn btn-secondary">स्वयंसेवक बनें</Link>
            <Link href="/donate" className="btn btn-outline">दान करें</Link>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container grid-2">
          <article className="card mission-card climate">
            <h2>जलवायु कार्य</h2>
            <p>वृक्षारोपण, कचरा और जल कार्य, सफाई अभियान, और स्कूलों व समुदायों में पर्यावरण शिक्षा।</p>
            <Link href="/climate" className="text-link">जलवायु कार्य देखें →</Link>
          </article>
          <article className="card mission-card child-rights">
            <h2>बाल अधिकार</h2>
            <p>बच्चों, माता-पिता और शिक्षकों के लिए अधिकार जागरूकता, शिक्षा और सुरक्षा शिक्षा।</p>
            <Link href="/child-rights" className="text-link">बाल अधिकार कार्य देखें →</Link>
          </article>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <h2>सत्यापित प्रभाव</h2>
            <p>हर आँकड़ा साक्ष्य, इकाई और अवधि सहित स्वीकृत रिकॉर्ड से आता है।</p>
          </div>
          <ul className="impact-strip">
            {impact.map((m) => (
              <li key={m.key} className="impact-tile">
                <span className="impact-value">{m.value.toLocaleString("en-IN")}</span>
                <span className="impact-unit">{m.unit}</span>
                <span className="impact-name">{m.nameHi ?? m.nameEn}</span>
                <span className="impact-verified">✓ सत्यापित</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <h2>सक्रिय परियोजनाएँ</h2>
          </div>
          <ul className="card-list">
            {projects.map((p) => (
              <li key={p.id} className="card project-card">
                <span className="chip chip-climate">{p.code}</span>
                <h3>{p.titleHi ?? p.title}</h3>
                <p>{p.summaryHi ?? p.summary}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="section">
        <div className="container narrow">
          <div className="notice notice-help">
            <h2>तत्काल मदद</h2>
            <p>
              आपातकाल के लिए <strong>112</strong> · बच्चों की मदद के लिए <strong>1098</strong>। यह
              वेबसाइट आपातकालीन सेवा नहीं है।{" "}
              <Link href="/child-rights/get-help">सभी सहायता संपर्क →</Link>
            </p>
          </div>
          <p className="text-small">
            <Link href="/hi/privacy">गोपनीयता सूचना</Link> ·{" "}
            <Link href="/hi/terms">उपयोग की शर्तें</Link> ·{" "}
            <Link href="/policies/safeguarding">सुरक्षा नीति</Link> ·{" "}
            <Link href="/refund-policy">रिफंड नीति</Link>
          </p>
        </div>
      </section>
    </div>
  );
};
