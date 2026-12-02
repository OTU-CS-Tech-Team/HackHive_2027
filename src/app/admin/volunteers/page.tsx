import type { Metadata } from "next";
import { RoleApplicantsPage } from "../_roles/RoleApplicants";

export const metadata: Metadata = { title: "Volunteers | HackHive 2027" };

export default function VolunteersPage({ searchParams }: { searchParams: Promise<{ q?: string | string[]; status?: string | string[] }> }) {
  return <RoleApplicantsPage role="volunteer" searchParams={searchParams} />;
}
