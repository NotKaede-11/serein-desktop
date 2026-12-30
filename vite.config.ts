import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react(),{
    name:"demo-csp",
    apply:"build",
    transformIndexHtml(html){
      if(process.env.TAURI_ENV_PLATFORM)return html;
      return html.replace("<head>",`<head><meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src 'self'; img-src 'self' data: blob:; font-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-src 'none'; base-uri 'none'">`);
    },
  }],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
  },
  envPrefix: ["VITE_", "TAURI_"],
  build: {
    target: process.env.TAURI_ENV_PLATFORM === "windows" ? "chrome105" : "safari13",
    rolldownOptions:{output:{codeSplitting:{groups:[{name:"codemirror",test:/node_modules[\\/](@codemirror|@lezer)[\\/](state|view|common|lr)[\\/]/}]}}},
    minify: process.env.TAURI_ENV_DEBUG ? false : "oxc",
    sourcemap: Boolean(process.env.TAURI_ENV_DEBUG),
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    css: true,
  },
});
