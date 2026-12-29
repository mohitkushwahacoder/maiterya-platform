import { ConcernForm, ConcernStatusCheck } from "@ui/concern-form";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Report an environmental concern",
  description: "Waste dumping, tree cutting, water pollution — report it and our team reviews and routes it.",
};

export default function ConcernsPage() {
  return (
    <section className="section">
      <div className="container narrow">
        <h1>Report an environmental concern</h1>
        <p>
          Seen waste dumping, plastic littering, water pollution or tree cutting? Tell us where and
          what — our team reviews every submission and routes it to the right project or authority.
          Your contact details are never published.
        </p>
        <ConcernForm />
        <h2>Check a report status</h2>
        <ConcernStatusCheck />
      </div>
    </section>
  );
}
