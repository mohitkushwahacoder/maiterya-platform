import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Policies" };

const POLICIES = [
  { slug: "safeguarding", title: "Safeguarding policy" },
];

export default async function PolicyPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const policy = POLICIES.find((p) => p.slug === slug);
  if (!policy) notFound();
  return (
    <section className="section">
      <div className="container narrow">
        <p className="breadcrumb"><Link href="/">Home</Link> / Policies</p>
        <h1>{policy.title}</h1>
        <p className="text-small">
          <Link href={`/policies/${policy.slug}`}>Open full policy →</Link>
        </p>
      </div>
    </section>
  );
}
