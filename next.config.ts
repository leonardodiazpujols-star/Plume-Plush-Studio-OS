import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@react-pdf/renderer"],
  // The PDF route reads the logo from disk, so ship it with that function.
  outputFileTracingIncludes: { "/documents/[id]/pdf": ["./public/logo.png"] },
};

export default nextConfig;
