import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { visualizer } from "rollup-plugin-visualizer";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");

  return {
    server: {
      host: "::",
      port: Number(process.env.PORT) || 5173,

      hmr: {
        overlay: false,
      },
    },

    plugins: [
      react(),

      // Relatório de tamanho do bundle: só com ANALYZE=1 (ex.: ANALYZE=1 npm run build),
      // gravado fora de dist/ para nunca ser publicado.
      process.env.ANALYZE === "1" &&
        visualizer({
          filename: "./bundle-stats.html",
          open: true,
          gzipSize: true,
          brotliSize: true,
        }),
    ].filter(Boolean),

    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },

    build: {
      sourcemap: false,

      target: "es2018",

      minify: "esbuild",

      cssMinify: true,

      chunkSizeWarningLimit: 1000,
    },

    define: {
      "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(
        env.VITE_SUPABASE_URL ?? ""
      ),

      "import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY": JSON.stringify(
        env.VITE_SUPABASE_PUBLISHABLE_KEY ?? ""
      ),
    },
  };
});
