import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // tesztelés külön tárhellyel a 127.0.0.1 címen (fejlesztés közben)
  allowedDevOrigins: ["127.0.0.1"],
  /* config options here */
};

export default nextConfig;
