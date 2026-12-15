import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    // Allow event banner images from the project's public Storage bucket.
    remotePatterns: [
      {
        protocol: "https",
        hostname: "ejakcbcuufdykbybfiso.supabase.co",
        pathname: "/storage/v1/object/public/event-banners/**",
      },
    ],
  },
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
