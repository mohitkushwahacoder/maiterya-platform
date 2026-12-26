import { VolunteerForm } from "@ui/volunteer-form";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Volunteer",
  description: "Apply to volunteer with MAITERYA — field activities, education programmes, or remote support.",
};

export default function VolunteerPage() {
  return (
    <section className="section">
      <div className="container narrow">
        <h1>Volunteer with us</h1>
        <p>
          Applications are reviewed by our team; you&apos;ll hear back by email. Field activities with
          children require safeguarding induction and authorisation before assignment.
        </p>
        <VolunteerForm />
      </div>
    </section>
  );
}
