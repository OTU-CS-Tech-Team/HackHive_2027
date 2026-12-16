import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "i.ytimg.com", pathname: "/vi/**" },
    ],
  },
  // Phone testing through `npm run tunnel` (Cloudflare quick tunnel).
  allowedDevOrigins: ["*.trycloudflare.com"],
  // Dev only: in production this would let any trycloudflare.com page call our actions.
  ...(process.env.NODE_ENV === "development" && {
    experimental: { serverActions: { allowedOrigins: ["*.trycloudflare.com"] } },
  }),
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
