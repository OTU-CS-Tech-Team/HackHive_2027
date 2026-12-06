import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Find your hive | HackHive 2027",
  description: "Meet hackers, discover complementary skills, and build your HackHive team.",
};

// The directory is part of the dashboard shell, so opening this route does not
// fetch it again. Access still comes from that shell.
export default function TeamPage() {
  return null;
}
