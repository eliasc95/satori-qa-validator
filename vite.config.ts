import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// No dev proxy needed — the OAuth flow has the engineer enter their full
// Satori endpoint URL on the LoginScreen, and requests go to it directly
// from the browser. There is no shared backend host to proxy through.
export default defineConfig({
  plugins: [react()],
});
