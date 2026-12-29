import type Database from "better-sqlite3";

/* ── Idempotent seed: carries every demo dataset into SQLite on first boot,
   so the file-backed store serves exactly what the in-memory demo mode did.
   Safe to re-run: INSERT only happens when the target table is empty. ── */

const DEMO_USERS: [string, string, string[], string, string, string][] = [
  // id, email, roles, scopes, lang, password (demo credentials, docs/06 §1)
  ["u-admin", "admin@maiterya.example", ["admin"], "global", "en", "ChangeMe!Admin123"],
  ["u-rev", "reviewer@maiterya.example", ["programme_manager"], "global", "en", "ChangeMe!Review123"],
  ["u-writer", "writer@maiterya.example", ["content_editor"], "global", "en", "ChangeMe!Writer123"],
  ["u-crev", "contentreview@maiterya.example", ["content_reviewer"], "global", "en", "ChangeMe!CReview123"],
  ["u-finance", "finance@maiterya.example", ["finance_manager"], "global", "en", "ChangeMe!Finance123"],
  // R5 institution/partnership demo account (institution records surface)
  ["u-partner", "partnerships@maiterya.example", ["partnership_manager"], "global", "en", "ChangeMe!Partner123"],
  // R5 coordinator demo accounts: state + district scope (docs/05 §4 rule 2)
  ["u-raj-coord", "raj.coordinator@maiterya.example", ["state_coordinator"], "state:raj", "en", "ChangeMe!Coord123"],
  ["u-jaipur-coord", "jaipur.coordinator@maiterya.example", ["district_coordinator"], "district:raj-jaipur", "en", "ChangeMe!Dist123"],
  // R5 field-capture demo account (PWA offline evaluation): a district-scoped
  // field worker — files reports offline, submits them on reconnect.
  ["u-meena-fw", "meena.field@maiterya.example", ["field_worker"], "district:raj-jaipur", "en", "ChangeMe!Field123"],
];

/** scope shorthand → the scopes JSON persisted on the users row */
const scopeJson = (s: string): string => {
  if (s === "global") return JSON.stringify([{ type: "global" }]);
  const [type, ref] = s.split(":");
  return JSON.stringify([{ type, ref }]);
};

export const DEMO_TOTP_SECRET = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP"; // demo admin fixed secret (session.ts parity)

export function seedIfEmpty(conn: Database.Database): void {
  // users seed is per-email idempotent (not just per-table): an already-seeded
  // database still picks up newly added demo accounts (e.g. the R5 field
  // worker) without a wipe, and a fresh one seeds everything.
  {
    const exists = conn.prepare("SELECT 1 AS one FROM users WHERE email = ?");
    const ins = conn.prepare(
      `INSERT INTO users (id, email, name, roles, scopes, preferred_language, status, mfa, password_hash, totp_secret, created_at, last_seen_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
    );
    for (const [id, email, roles, scopes, lang] of DEMO_USERS) {
      if (!exists.get(email)) {
        ins.run(
          id,
          email,
          email.split("@")[0]!,
          JSON.stringify(roles),
          scopeJson(scopes),
          lang,
          "active",
          roles.includes("admin") ? 1 : 0,
          null, // demo passwords are hashed lazily by session.ts via hashPassword
          null,
          "2026-10-01T09:00:00.000Z",
        );
      }
    }
  }

  const indCount = conn.prepare("SELECT COUNT(*) AS n FROM indicators").get() as { n: number };
  if (indCount.n === 0) {
    const ins = conn.prepare(
      `INSERT INTO indicators (id, key, name_en, name_hi, unit, indicator_type, version, definition)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
    );
    const seeds: [string, string, string, string, string, string][] = [
      ["saplings_planted", "Saplings planted", "रोपे गए पौधे", "saplings", "output", "Counted per plantation event; verified by field report."],
      ["survival_rate_6m", "Sapling survival @6 months", "6 माह में जीवित दर", "%", "outcome", "Share of planted saplings alive at the six-month check."],
      ["waste_collected", "Waste collected", "एकत्रित कचरा", "kg", "output", "Weighed per clean-up event; from approved field reports."],
      ["children_reached", "Children reached", "पहुँचे बच्चे", "children", "output", "Aggregate attendance from education sessions — counts only."],
    ];
    for (const [key, en, hi, unit, type, def] of seeds) {
      ins.run(`i-${key}`, key, en, hi, unit, type, def);
    }
  }

  const artCount = conn.prepare("SELECT COUNT(*) AS n FROM articles").get() as { n: number };
  if (artCount.n === 0) {
    const t = "2026-10-01T10:00:00.000Z";
    const ins = conn.prepare(
      `INSERT INTO articles (id, slug, title, title_hi, excerpt, excerpt_hi, category, mission_area, safety_critical, body, body_hi, status, author_id, author_name, reviewer_id, reviewer_name, created_at, updated_at, published_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', 'u-rev', 'Content Team', 'u-admin', 'Admin Review', ?, ?, ?)`,
    );
    ins.run(
      "a-why-trees-matter", "why-trees-matter", "Why trees matter in Indian cities", "भारतीय शहरों में पेड़ क्यों महत्वपूर्ण हैं",
      "Heat, air and water — what one street tree changes, and how community plantation survives beyond the photo-op.",
      "गर्मी, हवा और पानी — एक सड़क का पेड़ क्या बदलता है, और सामुदायिक वृक्षारोपण फ़ोटो के बाद भी कैसे जीवित रहता है।",
      "environment", "climate", 0,
      JSON.stringify([
        { kind: "paragraph", text: "A single shade tree can lower the surface temperature under its canopy by several degrees in peak summer. In dense Indian cities where tar and concrete hold the day's heat, that shade is not decorative — it is public health infrastructure." },
        { kind: "heading", text: "What one tree changes" },
        { kind: "list", items: ["Cooler air and cooler surfaces in the immediate street", "Fine-dust trapping on leaves", "Rainwater soaking into soil instead of flooding drains", "A roost and corridor for birds and pollinators"] },
        { kind: "callout", variant: "info", title: "Survival is the real metric", text: "A plantation drive counts nothing until saplings are checked at six months. MAITERYA measures survival, not photographs." },
        { kind: "paragraph", text: "Community plantation works when residents adopt saplings the way they adopt a street lamp — a shared thing they would miss if it were gone. That ownership, not the planting event, is what keeps a tree alive." },
      ]),
      JSON.stringify([
        { kind: "paragraph", text: "गर्मी के दिनों में एक छायादार पेड़ अपने नीचे की सतह का तापमान कई डिग्री तक कम कर सकता है। घने भारतीय शहरों में, जहाँ तार और कंक्रीट दिन की गर्मी सोख लेते हैं, यह छाया सजावट नहीं — सार्वजनिक स्वास्थ्य का ढाँचा है।" },
        { kind: "paragraph", text: "सामुदायिक वृक्षारोपण तभी सफल होता है जब निवासी पौधों को गली की बत्ती की तरह अपनाते हैं — एक साझा चीज़ जिसकी कमी महसूस हो। यही स्वामित्व, न कि रोपण का कार्यक्रम, पेड़ को जीवित रखता है।" },
      ]),
      t, t, t,
    );
    ins.run(
      "a-rte-explained", "right-to-education-explained", "The Right to Education, explained simply", "शिक्षा का अधिकार, सरल भाषा में",
      "What RTE means for a child aged 6–14, what schools must provide, and where to ask if something is wrong.",
      "6–14 वर्ष के बच्चे के लिए RTE का अर्थ, विद्यालय क्या प्रदान करेंगे, और कुछ ग़लत होने पर कहाँ पूछें।",
      "rights", "child_rights", 1,
      JSON.stringify([
        { kind: "paragraph", text: "The Right of Children to Free and Compulsory Education Act guarantees every child aged 6 to 14 a place in a neighbourhood school, free of charge, up to elementary level. It is a legal right, not a scheme that can run out." },
        { kind: "heading", text: "What the school must provide" },
        { kind: "list", items: ["Free tuition, books and materials up to elementary level", "Admission without screening tests or interviews", "A prescribed pupil–teacher ratio and instruction days", "No corporal punishment or detention before elementary completion"] },
        { kind: "callout", variant: "warn", title: "If something is wrong", text: "Talk to the School Management Committee first. For anything touching a child's safety or protection, Childline 1098 is the recognised helpline." },
        { kind: "paragraph", text: "Parents can raise issues with the School Management Committee, the block or district education office, and in serious cases the State Commission for Protection of Child Rights. Complaints can usually be made in writing, without a lawyer." },
      ]),
      JSON.stringify([
        { kind: "paragraph", text: "निःशुल्क और अनिवार्य शिक्षा का अधिकार अधिनियम हर 6 से 14 वर्ष के बच्चे को आस-पास के विद्यालय में, बिना शुल्क, प्रारंभिक स्तर तक सीट की गारंटी देता है। यह कानूनी अधिकार है, कोई ऐसी योजना नहीं जो समाप्त हो सके।" },
        { kind: "paragraph", text: "माता-पिता विद्यालय प्रबंध समिति, खंड या जिला शिक्षा कार्यालय के पास मुद्दे उठा सकते हैं, और गंभीर मामलों में राज्य बाल संरक्षण आयोग के पास। शिकायतें आमतौर पर लिखित रूप में, बिना वकील के की जा सकती हैं।" },
      ]),
      t, t, "2026-11-02T09:00:00.000Z",
    );
    ins.run(
      "a-plastic-locality", "plastic-and-your-locality", "Plastic in your locality: what actually helps", "आपके क्षेत्र में प्लास्टिक: वास्तव में क्या मदद करता है",
      "Segregation at source, the role of recyclers, and how to raise a concern that gets acted on.",
      "स्रोत पर पृथक्करण, रीसाइकलरों की भूमिका, और ऐसी शिकायत कैसे करें जिस पर कार्रवाई हो।",
      "environment", "climate", 0,
      JSON.stringify([
        { kind: "paragraph", text: "Clean-up drives collect what already littered the ground. Segregation at source is what stops the next batch — keeping dry (recyclable) waste separate from wet waste at home, in shops, and at events." },
        { kind: "heading", text: "The chain that works" },
        { kind: "list", items: ["Households and shops keep dry waste separate and dry", "Waste pickers and aggregators can then sell sorted material", "Authorised recyclers process specific streams", "Residual wet waste reaches composting, not landfill-mixed"] },
        { kind: "callout", variant: "info", title: "Raise it so it counts", text: "A concern with a category, date and location is actionable; a photo of a mixed heap is not. Report through the concerns form and keep your ticket number." },
        { kind: "paragraph", text: "When you report plastic burning or dumping, note the nearest landmark and the day you saw it. That lets ward staff map repeat sites instead of chasing every complaint cold." },
      ]),
      null, t, t, t,
    );
  }

  const projCount = conn.prepare("SELECT COUNT(*) AS n FROM public_projects").get() as { n: number };
  if (projCount.n === 0) {
    const ins = conn.prepare(
      `INSERT INTO public_projects (id, code, slug, title, title_hi, mission_area, state_name, district_name, status, summary, summary_hi, started_on)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    ins.run("p1", "CLM-2027-001", "green-schools-jaipur", "Green Schools — Jaipur", "हरित विद्यालय — जयपुर", "climate", "Rajasthan", "Jaipur", "active",
      "Plantation and waste-segregation work across 12 government schools, with student eco-clubs maintaining the saplings.",
      "12 राजकीय विद्यालयों में वृक्षारोपण और कचरा पृथक्करण, छात्र इको-क्लब द्वारा पौधों की देखभाल।", "2026-07-01");
    ins.run("p2", "CLM-2026-018", "yamuna-cleanup-delhi", "Yamuna Bank Clean-up — Delhi", "यमुना तट सफाई — दिल्ली", "climate", "Delhi", "East Delhi", "published",
      "Weekend clean-up drives with community volunteers; waste weighed, segregated and handed to authorised recyclers.",
      "समुदाय स्वयंसेवकों के साथ सप्ताहांत सफाई अभियान; कचरा तौला, पृथक किया और अधिकृत रीसाइकलरों को सौंपा गया।", "2026-10-01");
    ins.run("p3", "CHR-2027-004", "know-your-rights-rajasthan", "Know Your Rights — Rajasthan Schools", "अपने अधिकार जानें — राजस्थान विद्यालय", "child_rights", "Rajasthan", "Ajmer", "active",
      "Child-rights awareness sessions using NCPCR-aligned material, for students, teachers and parents.",
      "छात्रों, शिक्षकों और माता-पिता के लिए NCPCR-संगत सामग्री से बाल अधिकार जागरूकता सत्र।", "2026-08-15");
  }

  const evCount = conn.prepare("SELECT COUNT(*) AS n FROM public_events").get() as { n: number };
  if (evCount.n === 0) {
    const ins = conn.prepare(
      `INSERT INTO public_events (id, slug, title, title_hi, starts_at, venue, event_type, capacity, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'published')`,
    );
    ins.run("e1", "plantation-drive-mansarovar", "Plantation Drive — Mansarovar Park", "वृक्षारोपण अभियान — मानसरोवर पार्क",
      new Date(Date.now() + 7 * 86400000).toISOString(), "Mansarovar Central Park, Jaipur", "drive", 60);
    ins.run("e2", "child-rights-workshop-ajmer", "Child Rights Workshop for Teachers — Ajmer", "शिक्षकों हेतु बाल अधिकार कार्यशाला — अजमेर",
      new Date(Date.now() + 14 * 86400000).toISOString(), "District Institute of Education, Ajmer", "workshop", 40);
  }

  const impCount = conn.prepare("SELECT COUNT(*) AS n FROM public_impact_metrics").get() as { n: number };
  if (impCount.n === 0) {
    const ins = conn.prepare(
      `INSERT INTO public_impact_metrics (key, mission_area, name_en, name_hi, unit, value, period_label, indicator_type)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    ins.run("saplings_planted", "climate", "Saplings planted", "रोपे गए पौधे", "saplings", 1840, "Jul–Dec 2026", "output");
    ins.run("survival_rate_6m", "climate", "Sapling survival @6 months", "6 माह में पौधा जीवित दर", "%", 82, "2026 checks", "outcome");
    ins.run("waste_collected", "climate", "Waste collected", "एकत्रित कचरा", "kg", 3125, "Oct–Dec 2026", "output");
    ins.run("children_reached", "child_rights", "Children reached (sessions)", "पहुँचे बच्चे (सत्र)", "children", 950, "Aug–Dec 2026", "output");
  }

  const knCount = conn.prepare("SELECT COUNT(*) AS n FROM knowledge_articles").get() as { n: number };
  if (knCount.n === 0) {
    const ins = conn.prepare(
      `INSERT INTO knowledge_articles (id, slug, title, title_hi, excerpt, excerpt_hi, category, mission_area, locale_available, published_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    ins.run("k1", "why-trees-matter", "Why trees matter in Indian cities", "भारतीय शहरों में पेड़ क्यों महत्वपूर्ण हैं",
      "Heat, air and water — what one street tree changes, and how community plantation survives beyond the photo-op.",
      "गर्मी, हवा और पानी — एक सड़क का पेड़ क्या बदलता है, और सामुदायिक वृक्षारोपण फ़ोटो के बाद भी कैसे जीवित रहता है।",
      "environment", "climate", JSON.stringify(["en", "hi"]), "2026-09-10");
    ins.run("k2", "right-to-education-explained", "The Right to Education, explained simply", "शिक्षा का अधिकार, सरल भाषा में",
      "What RTE means for a child aged 6–14, what schools must provide, and where to ask if something is wrong.",
      "6–14 वर्ष के बच्चे के लिए RTE का अर्थ, विद्यालय क्या प्रदान करेंगे, और कुछ ग़लत होने पर कहाँ पूछें।",
      "rights", "child_rights", JSON.stringify(["en", "hi"]), "2026-11-02");
    ins.run("k3", "plastic-and-your-locality", "Plastic in your locality: what actually helps", "आपके क्षेत्र में प्लास्टिक: वास्तव में क्या मदद करता है",
      "Segregation at source, the role of recyclers, and how to raise a concern that gets acted on.",
      "स्रोत पर पृथक्करण, रीसाइकलरों की भूमिका, और ऐसी शिकायत कैसे करें जिस पर कार्रवाई हो।",
      "environment", "climate", JSON.stringify(["en"]), "2026-12-01");
  }

  const hcCount = conn.prepare("SELECT COUNT(*) AS n FROM help_contacts").get() as { n: number };
  if (hcCount.n === 0) {
    const ins = conn.prepare(
      `INSERT INTO help_contacts (id, name_en, name_hi, number, when_en, when_hi)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    ins.run("h112", "Emergency Response Support System", "आपातकालीन प्रतिक्रिया सहायता प्रणाली", "112",
      "Any immediate danger to a child or anyone else.", "किसी बच्चे या किसी अन्य व्यक्ति को तत्काल खतरा।");
    ins.run("h1098", "Child Helpline", "चाइल्ड हेल्पलाइन", "1098",
      "A child needs help, protection, or someone to talk to.", "किसी बच्चे को मदद, सुरक्षा या बात करने के लिए किसी की ज़रूरत।");
  }

  const cpCount = conn.prepare("SELECT COUNT(*) AS n FROM public_campaigns").get() as { n: number };
  if (cpCount.n === 0) {
    const ins = conn.prepare(
      `INSERT INTO public_campaigns (id, code, slug, title, title_hi, mission_area, summary, summary_hi, state_name, starts_on, ends_on, status, done, target, unit)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    ins.run("cp1", "CAMP-2026-011", "green-india-10000-trees", "Green India — 10,000 Trees", "हरित भारत — 10,000 पेड़", "climate",
      "Community plantation across Delhi–NCR and Rajasthan with survival checks at fixed intervals.",
      "दिल्ली–NCR और राजस्थान में सामुदायिक वृक्षारोपण, निश्चित अंतराल पर जीवित दर जाँच सहित।",
      "Delhi · Rajasthan", "2026-06-05", "2027-06-30", "active", 1840, 10000, "saplings");
    ins.run("cp2", "CAMP-2026-023", "every-child-deserves-education", "Every Child Deserves Education", "हर बच्चा शिक्षा का हकदार है", "child_rights",
      "Enrolment-support and awareness sessions with schools and parents across three states.",
      "तीन राज्यों में विद्यालयों और माता-पिता के साथ नामांकन-सहायता और जागरूकता सत्र।",
      "Rajasthan · Uttar Pradesh · Karnataka", "2026-09-01", "2027-03-31", "active", 950, 2000, "children reached");
  }

  const prCount = conn.prepare("SELECT COUNT(*) AS n FROM public_programmes").get() as { n: number };
  if (prCount.n === 0) {
    const ins = conn.prepare(
      `INSERT INTO public_programmes (id, slug, name, name_hi, mission_area, summary, project_count)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    ins.run("pr1", "green-schools", "Green Schools Programme", "हरित विद्यालय कार्यक्रम", "climate",
      "Eco-clubs, plantation and waste-segregation practice in government schools.", 12);
    ins.run("pr2", "clean-communities", "Clean Communities Initiative", "स्वच्छ समुदाय पहल", "climate",
      "Neighbourhood clean-up drives with waste weighed and routed to authorised recyclers.", 9);
    ins.run("pr3", "know-your-rights", "Know Your Rights Programme", "अपने अधिकार जानें कार्यक्रम", "child_rights",
      "Rights-awareness sessions in schools and communities with NCPCR-aligned material.", 7);
  }

  /* ── R5 coordinator-scope demo data: queue rows across states so a scoped
     coordinator sees only their geography in every queue. ── */

  const frCount = conn.prepare("SELECT COUNT(*) AS n FROM field_reports").get() as { n: number };
  if (frCount.n === 0) {
    const ins = conn.prepare(
      `INSERT INTO field_reports (id, project_id, activity_type, state_id, district_id, activity_date,
         attendance_adults, attendance_children, volunteer_hours, narrative, submitter_id, submitter_name,
         status, reviewer_note, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted', NULL, ?, ?)`,
    );
    const t = "2026-12-20T09:00:00.000Z";
    ins.run("fr-demo-1", "p1", "plantation", "raj", "raj-jaipur", "2026-12-18", 14, 8, 18,
      "Plantation at Mansarovar Central Park with the resident welfare association; saplings adopted by households.",
      "u-raj-coord", "State Coordinator", t, t);
    ins.run("fr-demo-2", "p2", "cleanup", "del", "del-east", "2026-12-19", 22, 0, 26,
      "Yamuna bank clean-up near ITO stretch; waste segregated and handed to authorised recyclers.",
      "u-rev", "Programme Manager", t, t);
    ins.run("fr-demo-3", "p3", "education_session", "raj", "raj-ajmer", "2026-12-21", 6, 31, 12,
      "RTE awareness session for parents and teachers at the District Institute of Education, Ajmer.",
      "u-raj-coord", "State Coordinator", t, t);
  }

  const vaCount = conn.prepare("SELECT COUNT(*) AS n FROM volunteer_applications").get() as { n: number };
  if (vaCount.n === 0) {
    const ins = conn.prepare(
      `INSERT INTO volunteer_applications (id, name, email, phone, state_id, district_id, city, interests,
         availability, preferred_mode, skills, source, consent_version, submitted_at, status, review_note, decided_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'v1', ?, 'submitted', NULL, NULL)`,
    );
    ins.run("va-demo-1", "Meera Sharma", "meera.sharma@example.org", null, "raj", "raj-jaipur", "Jaipur",
      JSON.stringify(["plantation", "climate"]), "weekends", "field", null, null, "2026-12-18T05:00:00.000Z");
    ins.run("va-demo-2", "Arjun Verma", "arjun.verma@example.org", null, "del", "del-new", "New Delhi",
      JSON.stringify(["cleanup"]), "weekends", "both", null, null, "2026-12-19T05:00:00.000Z");
    ins.run("va-demo-3", "Sneha Rao", "sneha.rao@example.org", null, "kar", "kar-bengaluru", "Bengaluru",
      JSON.stringify(["education", "child_rights"]), "evenings", "online", null, null, "2026-12-20T05:00:00.000Z");
  }

  const ecCount = conn.prepare("SELECT COUNT(*) AS n FROM environmental_concerns").get() as { n: number };
  if (ecCount.n === 0) {
    const ins = conn.prepare(
      `INSERT INTO environmental_concerns (id, ticket_no, category, description, state_id, district_id,
         locality, observed_on, contact_email, status, submitted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted', ?)`,
    );
    ins.run("ec-demo-1", "ECD-2026-100241", "waste", "Mixed waste dumping behind the weekly market, near the community hall — repeating every market day.",
      "raj", "raj-jaipur", "Mansarovar", "2026-12-15", null, "2026-12-16T06:00:00.000Z");
    ins.run("ec-demo-2", "ECD-2026-100387", "plastic", "Single-use plastic litter along the Yamuna jogging track; burnt patch near the steps.",
      "del", "del-east", "ITO", "2026-12-17", null, "2026-12-18T06:00:00.000Z");
  }
}
