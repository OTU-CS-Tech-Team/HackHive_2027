import { redirect } from "next/navigation";
import { getVerifiedUser } from "@/lib/auth/helpers";
import { isValidRedirectPath } from "@/lib/application/form-utils";
import { SignupForm } from "./SignupForm";

export const instant = false;

interface SignupPageProps {
  searchParams: Promise<{ next?: string }>;
}

export default async function SignupPage({ searchParams }: SignupPageProps) {
  const params = await searchParams;
  // The hero's judge, mentor and volunteer buttons send people here with next set.
  const next = params.next && isValidRedirectPath(params.next) ? params.next : "/apply";

  const verifiedUser = await getVerifiedUser();

  if (verifiedUser) {
    redirect(next);
  }

  return <SignupForm next={next} />;
}
