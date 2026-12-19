import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import fs from "fs";

const outDir = path.resolve(__dirname, "public/HwyHelp");

function renameHtmlToIndexPlugin() {
  return {
    name: "rename-hwyhelp-html-to-index",
    closeBundle() {
      const from = path.join(outDir, "hwyhelp.html");
      const to = path.join(outDir, "index.html");
      if (fs.existsSync(from)) {
        fs.renameSync(from, to);
      }
    },
  };
}

export default defineConfig({
  root: __dirname,
  base: "/HwyHelp/",
  publicDir: false,
  plugins: [react(), renameHtmlToIndexPlugin()],
  build: {
    outDir,
    emptyOutDir: true,
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      input: {
        index: path.resolve(__dirname, "hwyhelp.html"),
      },
    },
  },
});
