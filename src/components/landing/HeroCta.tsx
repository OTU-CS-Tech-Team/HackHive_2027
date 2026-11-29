import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

// The title's pollen yellow and hard amber edge, given body: the fill runs
// from a lighter top (#ffd84d) through #ffc414 to a deeper amber at the
// bottom, with a glossy inner highlight along the top and a soft inner shade
// along the bottom, so it reads as a rounded, pressable button. White text
// can't sit on yellow this light, so the label is deep brown #3b2400 (about
// 7.5:1 on the darkest stop, AA). Hover lifts the button onto a deeper edge;
// press sinks it onto a thinner one.
const ctaClassName =
  "mt-7 inline-flex min-h-13 items-center justify-center rounded-full bg-[linear-gradient(180deg,#ffd84d_0%,#ffc414_55%,#ffb300_100%)] px-8 text-[1.2rem] font-bold lg:min-h-15 lg:px-10 lg:text-[1.35rem] tracking-[0.01em] text-[#3b2400] [text-shadow:0_1px_0_rgba(255,240,190,0.6)] shadow-[inset_0_2px_0_rgba(255,255,255,0.55),inset_0_-3px_0_rgba(163,95,0,0.18),0_4px_0_#a35f00,0_8px_16px_rgba(90,40,0,0.22)] transition-[box-shadow,transform] duration-150 hover:-translate-y-px hover:shadow-[inset_0_2px_0_rgba(255,255,255,0.6),inset_0_-3px_0_rgba(163,95,0,0.18),0_5px_0_#a35f00,0_10px_20px_rgba(90,40,0,0.26)] active:translate-y-[3px] active:shadow-[inset_0_2px_0_rgba(255,255,255,0.4),inset_0_-1px_0_rgba(163,95,0,0.18),0_1px_0_#a35f00,0_3px_8px_rgba(90,40,0,0.2)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3b2400] motion-reduce:transition-none";

// Flat pills with no pressable edge, so they sit clearly under the yellow one.
// A thin darker ring keeps each pill's edge visible on the pale sky and cream.
const pillBase =
  "inline-flex min-h-10 items-center justify-center rounded-full px-4 text-[0.95rem] font-semibold ring-1 transition-[filter] duration-150 hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:transition-none";

// Sky blue #62c0f5 under deep navy #0b2a3d: about 7.4:1, AA.
const mentorPillClassName = `${pillBase} bg-[#62c0f5] text-[#0b2a3d] ring-[#2f8fc4]/60 focus-visible:outline-[#0b2a3d]`;

// The meadow's far grass (#c6e4a4, GRASS_FAR) under deep green #1f4a17:
// about 7.3:1, AA. The ring is the near grass (#4f8f3a).
const volunteerPillClassName = `${pillBase} bg-[#c6e4a4] text-[#1f4a17] ring-[#4f8f3a]/60 focus-visible:outline-[#1f4a17]`;

function signupHref(next: string) {
  // Our own fixed paths, so no encoding needed; signup validates next anyway.
  return `/signup?next=${next}`;
}

function CtaGroup({ signedIn }: { signedIn: boolean }) {
  const mentorHref = signedIn ? "/apply/mentor" : signupHref("/apply/mentor");
  const volunteerHref = signedIn ? "/apply/volunteer" : signupHref("/apply/volunteer");

  return (
    <div className="flex flex-col items-center md:items-start">
      <Link href={signedIn ? "/apply" : "/signup"} className={ctaClassName}>
        {signedIn ? "My Application" : "Apply as a hacker"}
      </Link>
      <div className="mt-4 flex flex-wrap justify-center gap-2 md:justify-start">
        <Link href={mentorHref} className={mentorPillClassName}>
          Apply to mentor
        </Link>
        <Link href={volunteerHref} className={volunteerPillClassName}>
          Apply to volunteer
        </Link>
      </div>
    </div>
  );
}

export async function HeroCta() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return <CtaGroup signedIn={Boolean(user)} />;
}

export function HeroCtaFallback() {
  return <CtaGroup signedIn={false} />;
}
