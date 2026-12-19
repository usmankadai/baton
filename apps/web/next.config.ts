import type { NextConfig } from "next";

// Extra hosts allowed to load the dev server, e.g. your machine's LAN address
// so other devices on the network can join a room. Comma-separated.
const allowedDevOrigins = (process.env.ALLOWED_DEV_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const nextConfig: NextConfig = {
  transpilePackages: ["@baton/shared"],
  allowedDevOrigins,
};

export default nextConfig;
