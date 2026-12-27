import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Never let Clerk create an application on its own when the keys are missing.
  env: { NEXT_PUBLIC_CLERK_KEYLESS_DISABLED: "1" },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
