import { defineConfig } from "vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import vinext from "vinext";

export default defineConfig({
  server: { host: "127.0.0.1", port: 5173 },
  plugins: [
    vinext(),
    cloudflare({
      configPath: "./wrangler.local.json",
      viteEnvironment: { name: "rsc", childEnvironments: ["ssr"] },
      inspectorPort: false,
    }),
  ],
});
