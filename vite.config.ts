  import { defineConfig } from "vite";
  import basicSsl from "@vitejs/plugin-basic-ssl";

    export default defineConfig({
    base: "/tensegrity_simulator/",
    plugins: [basicSsl()],
    build: {
      rollupOptions: {
        input: { main: "index.html", analysis: "analysis.html" },   // two pages
      },
    },
  });
