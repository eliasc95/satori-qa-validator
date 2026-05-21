import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// `base` only applies to production builds — local `npm run dev` keeps `/`.
// GitHub Pages serves at https://<user>.github.io/<repo>/, so assets need
// the repo-name prefix or they 404. If you ever rename the repo or move
// to a custom domain at the apex, update or remove this prefix.
export default defineConfig(({ command }) => ({
  base: command === "build" ? "/satori-qa-validator/" : "/",
  plugins: [react()],
}));
