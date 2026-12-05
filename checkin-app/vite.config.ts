import { defineConfig } from "vite";
import preact from "@preact/preset-vite";

// The app is served at https://www.commns.nl/checkin/ (GitHub Pages, next to the landing page).
export default defineConfig(({ command, mode }) => {
  // Safety: the fake backend must never end up in a production build.
  // The app only loads it when import.meta.env.MODE === "mock", which a build never has.
  if (command === "build" && mode === "mock") {
    throw new Error("Mock mode cannot be built. Use `npm run dev:mock` to look at it locally.");
  }

  return {
    base: "/checkin/",
    plugins: [preact()],
    build: {
      outDir: "dist",
      emptyOutDir: true,
      assetsInlineLimit: 0,
    },
  };
});
