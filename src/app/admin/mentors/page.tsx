import type { Metadata } from "next";
import { RoleApplicantsPage } from "../_roles/RoleApplicants";

export const metadata: Metadata = { title: "Mentors | HackHive 2027" };

export default function MentorsPage({ searchParams }: { searchParams: Promise<{ q?: string | string[]; status?: string | string[] }> }) {
  return <RoleApplicantsPage role="mentor" searchParams={searchParams} />;
}
