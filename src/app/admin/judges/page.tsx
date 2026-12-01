import type { Metadata } from "next";
import { RoleApplicantsPage } from "../_roles/RoleApplicants";

export const metadata: Metadata = { title: "Judges | HackHive 2027" };

export default function JudgesPage({ searchParams }: { searchParams: Promise<{ q?: string | string[]; status?: string | string[] }> }) {
  return <RoleApplicantsPage role="judge" searchParams={searchParams} />;
}
