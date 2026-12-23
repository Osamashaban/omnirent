/** @type {import('next').NextConfig} */
const nextConfig = {
  // Surface type and lint errors during `next build` instead of silently
  // shipping them. CI runs typecheck and lint separately as well.
  typescript: { ignoreBuildErrors: false },
  eslint: { ignoreDuringBuilds: false },

  // Property photos are sent to a server action, already shrunk in the
  // browser to at most 4 MB (Vercel takes 4.5 MB per request).
  experimental: { serverActions: { bodySizeLimit: "4.4mb" } },

  // Basic browser protections on every page:
  // - no other site can show our pages inside a frame (stops click-jacking
  //   on the sign-in and password pages);
  // - browsers don't guess file types;
  // - set-password and reset-password links carry a secret in the address,
  //   so other sites we link to (WhatsApp, Terms) only ever see our domain.
  // The landing page (design "Landing page and sign-up v1") is a static
  // site in public/site. On its own addresses (getomnirent.com, www. and
  // staging.getomnirent.com) it is served from the root: "/" is the landing
  // page and "/signup" the sign-up. On preview links it is at /site/index.html.
  async rewrites() {
    const landing = [{ type: "host", value: "^(www\\.|staging\\.)?getomnirent\\.com$" }];
    return {
      beforeFiles: [
        { source: "/", has: landing, destination: "/site/index.html" },
        { source: "/signup", has: landing, destination: "/site/signup.html" },
        { source: "/:path((?!api/|_next/|site/).+)", has: landing, destination: "/site/:path" },
      ],
    };
  },

  async redirects() {
    return [{ source: "/site", destination: "/site/index.html", permanent: false }];
  },

  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
