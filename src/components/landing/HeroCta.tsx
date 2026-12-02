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
  "mt-7 inline-flex min-h-13 items-center justify-center rounded-full bg-[linear-gradient(180deg,#ffd84d_0%,#ffc414_55%,#ffb300_100%)] px-8 text-[1.2rem] font-bold lg:min-h-15 lg:px-10 lg:text-[1.35rem] tracking-[0.01em] text-[#3b2400] [text-shadow:0_1px_0_rgba(255,240,190,0.6)] shadow-[inset_0_2px_0_rgba(255,255,255,0.55),inset_0_-3px_0_rgba(163,95,0,0.18),0_4px_0_#a35f00,0_8px_16px_rgba(90,40,0,0.22)] transition-[box-shadow,transform] duration-150 hover:-translate-y-px hover:shadow-[inset_0_2px_0_rgba(255,255,255,0.6),inset_0_-3px_0_rgba(255,255,255,0.18),0_5px_0_#a35f00,0_0_4px_rgba(255,255,255,0.9),0_0_18px_rgba(255,255,120,0.7),0_0_30px_rgba(255,255,120,0.7)] active:translate-y-[3px] active:shadow-[inset_0_2px_0_rgba(255,255,255,0.4),inset_0_-1px_0_rgba(163,95,0,0.18),0_1px_0_#a35f00,0_3px_8px_rgba(90,40,0,0.2)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3b2400] motion-reduce:transition-none";

// The same pressable build as the yellow button (gradient body, glossy top,
// hard bottom edge, lift on hover, sink on press), scaled down: shorter,
// smaller type and a 3px edge instead of 4px, so they read as buttons but
// stay second to the hacker one.
const pillBase =
  "inline-flex min-h-11 items-center justify-center rounded-full px-5 text-[1rem] font-bold tracking-[0.01em] transition-[box-shadow,transform] duration-150 hover:-translate-y-px active:translate-y-[2px] focus-visible:outline-2 focus-visible:outline-offset-4 motion-reduce:transition-none lg:min-h-12 lg:px-6 lg:text-[1.05rem]";

// Lavender, after the meadow's purple flowers and kept clear of the blue and
// green pills beside it: #e0ccff at the top through #c7a3fa to #ad80f2 at the
// bottom, on a deep violet edge (#6b3fb8). Deep purple #2b1052 label: about
// 5.5:1 on the darkest stop, AA.
const judgePillClassName = `${pillBase} bg-[linear-gradient(180deg,#e0ccff_0%,#c7a3fa_55%,#ad80f2_100%)] text-[#2b1052] [text-shadow:0_1px_0_rgba(245,235,255,0.55)] shadow-[inset_0_2px_0_rgba(255,255,255,0.55),inset_0_-2px_0_rgba(80,40,140,0.18),0_3px_0_#6b3fb8,0_6px_12px_rgba(40,15,80,0.22)] hover:shadow-[inset_0_2px_0_rgba(255,255,255,0.6),inset_0_-2px_0_rgba(80,40,140,0.18),0_4px_0_#6b3fb8,0_0_4px_rgba(248,240,255,0.9),0_0_18px_rgba(200,160,255,0.68),0_0_30px_rgba(170,120,245,0.62)] active:shadow-[inset_0_2px_0_rgba(255,255,255,0.4),inset_0_-1px_0_rgba(80,40,140,0.18),0_1px_0_#6b3fb8,0_2px_6px_rgba(40,15,80,0.2)] focus-visible:outline-[#2b1052]`;

// Sky blue, lighter at the top (#8fd6ff) to deeper at the bottom (#3aa8e8),
// on a dark blue edge (#1d6fa3). Navy #0b2a3d label: about 5.6:1 on the
// darkest stop, AA.
const mentorPillClassName = `${pillBase} bg-[linear-gradient(180deg,#8fd6ff_0%,#62c0f5_55%,#3aa8e8_100%)] text-[#0b2a3d] [text-shadow:0_1px_0_rgba(220,243,255,0.55)] shadow-[inset_0_2px_0_rgba(255,255,255,0.55),inset_0_-2px_0_rgba(20,90,140,0.18),0_3px_0_#1d6fa3,0_6px_12px_rgba(10,50,80,0.22)] hover:shadow-[inset_0_2px_0_rgba(255,255,255,0.6),inset_0_-2px_0_rgba(20,90,140,0.18),0_4px_0_#1d6fa3,0_0_4px_rgba(235,249,255,0.9),0_0_18px_rgba(110,205,255,0.68),0_0_30px_rgba(70,180,250,0.62)] active:shadow-[inset_0_2px_0_rgba(255,255,255,0.4),inset_0_-1px_0_rgba(20,90,140,0.18),0_1px_0_#1d6fa3,0_2px_6px_rgba(10,50,80,0.2)] focus-visible:outline-[#0b2a3d]`;

// Leaf green, a richer green than the meadow behind it so it doesn't melt
// into the grass: #b8e986 at the top to #6cbf3f at the bottom, on a dark
// green edge (#3f7a22). Deep green #173a0f label: about 5.6:1 on the darkest
// stop, AA.
const volunteerPillClassName = `${pillBase} bg-[linear-gradient(180deg,#b8e986_0%,#8fd45e_55%,#6cbf3f_100%)] text-[#173a0f] [text-shadow:0_1px_0_rgba(235,255,215,0.55)] shadow-[inset_0_2px_0_rgba(255,255,255,0.5),inset_0_-2px_0_rgba(50,100,20,0.18),0_3px_0_#3f7a22,0_6px_12px_rgba(30,60,10,0.22)] hover:shadow-[inset_0_2px_0_rgba(255,255,255,0.55),inset_0_-2px_0_rgba(50,100,20,0.18),0_4px_0_#3f7a22,0_0_4px_rgba(242,255,228,0.9),0_0_18px_rgba(155,228,95,0.68),0_0_30px_rgba(115,202,62,0.62)] active:shadow-[inset_0_2px_0_rgba(255,255,255,0.35),inset_0_-1px_0_rgba(50,100,20,0.18),0_1px_0_#3f7a22,0_2px_6px_rgba(30,60,10,0.2)] focus-visible:outline-[#173a0f]`;
function signupHref(next: string) {
  // Our own fixed paths, so no encoding needed; signup validates next anyway.
  return `/signup?next=${next}`;
}

function CtaGroup({ signedIn }: { signedIn: boolean }) {
  const judgeHref = signedIn ? "/apply/judge" : signupHref("/apply/judge");
  const mentorHref = signedIn ? "/apply/mentor" : signupHref("/apply/mentor");
  const volunteerHref = signedIn ? "/apply/volunteer" : signupHref("/apply/volunteer");

  return (
    <div className="flex flex-col items-center md:items-start">
      <Link href={signedIn ? "/apply" : "/signup"} className={ctaClassName}>
        {signedIn ? "My Application" : "Apply as a Hacker"}
      </Link>
      <div className="mt-5 flex flex-wrap justify-center gap-3 md:justify-start">
        <Link href={judgeHref} className={judgePillClassName}>
          Apply as a Judge
        </Link>
        <Link href={mentorHref} className={mentorPillClassName}>
          Apply as a Mentor
        </Link>
        <Link href={volunteerHref} className={volunteerPillClassName}>
          Apply as a Volunteer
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
