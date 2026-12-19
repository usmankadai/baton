import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@baton/shared"],
  // Lets other devices on the local network load the dev server.
  allowedDevOrigins: ["192.168.1.138"],
};

export default nextConfig;
