import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  server: {
    fs: {
      deny: [
        ".env",
        ".env.*",
        "**/*.sqlite*",
        "**/models/**",
        "**/.git/**",
        "**/*.{crt,pem}",
      ],
    },
    proxy: { "/api": "http://127.0.0.1:8000" },
  },
});
