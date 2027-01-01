import type { VercelConfig } from "@vercel/config/v1";

// Keep the Worker address in the deployment settings. Forks should send
// their data to their own D1 database, never to the public demo.
const origin = process.env.FAIRFOLD_API_ORIGIN?.trim().replace(/\/$/, "");
if (
  !origin ||
  !origin.startsWith("https://") ||
  new URL(origin).origin !== origin
) {
  throw new Error(
    "Set FAIRFOLD_API_ORIGIN to the HTTPS origin of the deployed Worker, without a path.",
  );
}

export const config: VercelConfig = {
  framework: "vite",
  buildCommand: "vite build --config vite.vercel.config.ts",
  outputDirectory: "dist-vercel",
  rewrites: ["/api/systems", "/api/systems/:id"].map((source) => ({
    source,
    destination: origin + source,
  })),
  headers: [
    {
      source: "/api/:path*",
      headers: [{ key: "Cache-Control", value: "private, no-store" }],
    },
  ],
};
