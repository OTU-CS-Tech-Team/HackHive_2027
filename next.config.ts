import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Phone testing through `npm run tunnel` (Cloudflare quick tunnel).
  allowedDevOrigins: ["*.trycloudflare.com"],
  // Dev only: in production this would let any trycloudflare.com page call our actions.
  ...(process.env.NODE_ENV === "development" && {
    experimental: { serverActions: { allowedOrigins: ["*.trycloudflare.com"] } },
  }),
  // Museum media filenames are not content-hashed, so cache for a day and refresh in the background.
  async headers() {
    return [
      {
        source: "/museum/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
    ];
  },
  outputFileTracingIncludes: {
    "/apply": ["./src/lib/indemnification/template.pdf"],
    // The judge, mentor and volunteer submit actions fill the same form from their own routes.
    "/apply/judge": ["./src/lib/indemnification/template.pdf"],
    "/apply/mentor": ["./src/lib/indemnification/template.pdf"],
    "/apply/volunteer": ["./src/lib/indemnification/template.pdf"],
    // Email logos are attached to every email, and emails go out from several routes.
    "/**": ["./public/email/*.png"],
  },
  // Blind review reads resume text with pdfjs on the server; bundling it breaks its worker import.
  serverExternalPackages: ["pdfjs-dist"],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "globals.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
