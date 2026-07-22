import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ['@aegis/shared-types', '@aegis/ui', '@aegis/crypto'],
};

export default nextConfig;
