import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    {
      // Next imports a photo as its path and size; Vite alone gives the path.
      name: "static-photos",
      enforce: "pre",
      load(id) {
        if (!id.endsWith(".jpg")) return null;
        const photo = {
          src: `/_next/static/media/${id.split("/").pop()}`,
          width: 1600,
          height: 900,
          blurDataURL: "data:image/jpeg;base64,",
        };
        return `export default ${JSON.stringify(photo)};`;
      },
    },
  ],
  resolve: {
    alias: { "@": fileURLToPath(new URL(".", import.meta.url)) },
  },
  test: {
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
