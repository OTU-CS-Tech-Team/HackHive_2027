import { NextResponse } from "next/server";

const YOUTUBE_ID = /^[\w-]{11}$/;

/** Same-origin proxy so Three.js can texture-map YouTube posters without CORS issues. */
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!YOUTUBE_ID.test(id)) {
    return new NextResponse("Not found", { status: 404 });
  }

  const upstream = await fetch(`https://i.ytimg.com/vi/${id}/hqdefault.jpg`, {
    next: { revalidate: 60 * 60 * 24 * 7 },
  });
  if (!upstream.ok) {
    return new NextResponse("Not found", { status: 404 });
  }

  const bytes = await upstream.arrayBuffer();
  return new NextResponse(bytes, {
    headers: {
      "Content-Type": upstream.headers.get("Content-Type") ?? "image/jpeg",
      "Cache-Control": "public, max-age=604800, immutable",
    },
  });
}
