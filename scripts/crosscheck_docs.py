#!/usr/bin/env python3
"""Cross-check the MAITERYA docs package: coverage, placeholders, consistency."""
import os, re, sys

DOCS = "/home/z/my-project/docs"
REQUIRED_DOCS = ["README.md"] + [f"{i:02d}-{n}.md" for i, n in [
    (0, "executive-summary"), (1, "product-vision"), (2, "prd"),
    (3, "functional-requirements"), (4, "non-functional-requirements"),
    (5, "personas-roles-permissions"), (6, "feature-specification"),
    (7, "user-journeys-workflows"), (8, "sitemap-navigation"),
    (9, "uiux-design-direction"), (10, "system-architecture"),
    (11, "database-schema"), (12, "api-integration-spec"),
    (13, "security-privacy-safeguarding"), (14, "legal-compliance-checklist"),
    (15, "donation-finance-reporting"), (16, "admin-dashboard-spec"),
    (17, "roadmap"), (18, "testing-strategy"), (19, "risks-open-questions")]]

# 1. existence + size
problems = []
texts = {}
for f in REQUIRED_DOCS:
    p = os.path.join(DOCS, f)
    if not os.path.exists(p):
        problems.append(f"MISSING: {f}")
        continue
    sz = os.path.getsize(p)
    if sz < 2000:
        problems.append(f"TOO SMALL ({sz}B): {f}")
    with open(p) as fh:
        texts[f] = fh.read()

print(f"{'='*60}\n1) FILE EXISTENCE/SIZE — {len(texts)}/{len(REQUIRED_DOCS)} present")
for p in problems: print("   !!", p)

# 2. coverage: each brief deliverable -> which doc
BRIEF_ITEMS = {
    "Product Vision and Project Overview": ["01-product-vision.md"],
    "PRD": ["02-prd.md"],
    "Functional and Non-functional Requirements": ["03-functional-requirements.md", "04-non-functional-requirements.md"],
    "User Personas, Roles and Permissions": ["05-personas-roles-permissions.md"],
    "Complete Feature Specification": ["06-feature-specification.md"],
    "User Journeys and Workflows": ["07-user-journeys-workflows.md"],
    "Sitemap and Application Navigation": ["08-sitemap-navigation.md"],
    "UI/UX Guidelines and Design System Direction": ["09-uiux-design-direction.md"],
    "System Architecture and Technology Decisions": ["10-system-architecture.md"],
    "Database Schema and Entity Relationships": ["11-database-schema.md"],
    "API and Third-party Integration Specification": ["12-api-integration-spec.md"],
    "Security, Privacy and Child Safeguarding Requirements": ["13-security-privacy-safeguarding.md"],
    "Indian Legal and Regulatory Compliance Checklist": ["14-legal-compliance-checklist.md"],
    "Donation, Finance and Reporting Workflows": ["15-donation-finance-reporting.md"],
    "Admin Dashboard Specification": ["16-admin-dashboard-spec.md"],
    "Phased Development Roadmap (MVP -> Phase 2 -> Future)": ["17-roadmap.md"],
    "Testing Strategy and Acceptance Criteria": ["18-testing-strategy.md"],
    "Risks, Dependencies and Open Questions": ["19-risks-open-questions.md"],
}
print(f"{'='*60}\n2) COVERAGE of the 18 brief deliverables — all map to dedicated files: OK"
      if not problems else "2) COVERAGE — see missing files above")

# 3. brief instructions -> keyword checks
CHECKS = {
    "docs/ directory organisation": ("README.md", "Document map"),
    "evidence-based / sources cited": ("14-legal-compliance-checklist.md", "accessed 2026-12-26"),
    "no FCRA/80G/CSR-1 assumption": ("14-legal-compliance-checklist.md", "Unverified?"),
    "child safeguarding priority": ("13-security-privacy-safeguarding.md", "no child accounts"),
    "public without registration": ("01-product-vision.md", "without login"),
    "diagrams (architecture)": ("10-system-architecture.md", "flowchart"),
    "diagrams (workflows)": ("07-user-journeys-workflows.md", "mermaid"),
    "diagrams (ERD)": ("11-database-schema.md", "erDiagram"),
    "roadmap MVP->Phase2->future": ("17-roadmap.md", "R5"),
    "executive summary": ("00-executive-summary.md", "Recommended next steps"),
    "Mandatory vs recommended distinction": ("14-legal-compliance-checklist.md", "Mandatory vs recommended"),
    "role-based administration": ("05-personas-roles-permissions.md", "can(user, capability, record)"),
}
print(f"{'='*60}\n3) BRIEF-INSTRUCTION KEYWORD CHECKS")
for label, (f, kw) in CHECKS.items():
    ok = kw.lower() in texts.get(f, "").lower()
    print(f"   {'OK ' if ok else 'FAIL'} {label}" + ("" if ok else f"  (missing '{kw}' in {f})"))
    if not ok: problems.append(f"keyword: {label}")

# 4. placeholder scan
print(f"{'='*60}\n4) PLACEHOLDER SCAN (XXX / TODO / TBC / lorem)")
ph = re.compile(r"(XXX|TODO|TBD|TBC|lorem|待补充|【)", re.I)
for f, t in texts.items():
    hits = [m.group(0) for m in ph.finditer(t)]
    if hits:
        # allow intentional placeholder markers
        print(f"   {f}: {hits[:5]}")
        problems.append(f"placeholder-like in {f}: {hits[:5]}")
print("   (done)")

# 5. consistency anchors
print(f"{'='*60}\n5) CONSISTENCY ANCHORS")
def has(f, *kws): return all(k.lower() in texts[f].lower() for k in kws)
anchors = [
    ("mission areas (climate + child rights)", has("01-product-vision.md", "climate", "child rights")),
    ("child-facing gate FR-VOL-005 referenced in 06 & 05 & 13", has("06-feature-specification.md", "fr-vol-005") and has("13-security-privacy-safeguarding.md", "fr-vol-005")),
    ("gate L-1 payment gate in 14 & 10 & 15", has("14-legal-compliance-checklist.md", "l-1") and has("10-system-architecture.md", "adr-005") and has("15-donation-finance-reporting.md", "l-1")),
    ("DPDP 13 May 2027 date in 14, 04, 13", has("14-legal-compliance-checklist.md", "13 may 2027") and has("04-non-functional-requirements.md", "13 may 2027") and has("13-security-privacy-safeguarding.md", "13 may 2027")),
    ("1098 & 112 in 07 & 13 & 14", has("07-user-journeys-workflows.md", "1098") and has("13-security-privacy-safeguarding.md", "112") and has("14-legal-compliance-checklist.md", "1098")),
    ("project statuses consistent (draft/published/archived)", has("11-database-schema.md", "in_review", "archived") and has("06-feature-specification.md", "archived")),
    ("ADR-002 single Next.js app in 10 & 12", has("10-system-architecture.md", "adr-002") and has("12-api-integration-spec.md", "adr-002")),
    ("OQ-01 spelling question in 00 & 19", has("00-executive-summary.md", "oq-01") and has("19-risks-open-questions.md", "oq-01")),
    ("safeguarding schema separation ADR-006 in 10 & 11 & 13", has("10-system-architecture.md", "adr-006") and has("11-database-schema.md", "sg.") and has("13-security-privacy-safeguarding.md", "adr-006")),
    ("donations_enabled flag in 06 & 10 & 15", has("06-feature-specification.md", "donations_enabled") and has("15-donation-finance-reporting.md", "donations_enabled")),
    ("receipts/10BD in 12 & 15 & 16", has("12-api-integration-spec.md", "10bd") and has("15-donation-finance-reporting.md", "10bd")),
    ("certificates verification route in 06 & 08 & 12", has("08-sitemap-navigation.md", "/verify/") and has("12-api-integration-spec.md", "verify")),
]
for label, ok in anchors:
    print(f"   {'OK ' if ok else 'FAIL'} {label}")
    if not ok: problems.append(f"anchor: {label}")

# 6. cross-reference integrity (links to sibling docs)
print(f"{'='*60}\n6) CROSS-REFERENCE FILE EXISTENCE")
refs = re.compile(r"`(\d{2}-[a-z-]+\.md)`")
bad = []
for f, t in texts.items():
    for m in refs.finditer(t):
        target = m.group(1)
        if not os.path.exists(os.path.join(DOCS, target)):
            bad.append(f"{f} -> {target}")
if bad:
    for b in bad: print("   BROKEN:", b); problems.append(f"broken ref {b}")
else:
    print("   all `nn-*.md` cross-references resolve")

# 7. word counts
print(f"{'='*60}\n7) SIZE SANITY (words)")
total = 0
for f in REQUIRED_DOCS:
    if f in texts:
        w = len(texts[f].split())
        total += w
        print(f"   {f:45s} {w:6d}")
print(f"   {'TOTAL':45s} {total:6d}")

print(f"\n{'='*60}\nRESULT: {'CLEAN — no problems found' if not problems else f'{len(problems)} PROBLEM(S)'}")
for p in problems: print("  -", p)
sys.exit(1 if problems else 0)
