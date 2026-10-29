import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // tesztelés külön tárhellyel a 127.0.0.1 címen (fejlesztés közben)
  allowedDevOrigins: ["127.0.0.1", "ductus.localhost"],
  // a Next fejlesztői „N” jelzője eltakarná az eszközsor alját (Apple Pencil gomb)
  devIndicators: false,
  /* config options here */
};

export default nextConfig;
