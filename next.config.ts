import type { NextConfig } from "next";
import { DEVICE_SIZES, IMAGE_SIZES } from "./lib/image-widths.mjs";

const nextConfig: NextConfig = {
  // Every page is known at build time, so the site is plain files in out/.
  // Cloudflare serves them from its edge; the one piece of logic, choosing
  // the language at the bare root, is a small Worker (worker/index.ts).
  output: "export",
  images: {
    // No server to resize on request: every width is made ahead of time by
    // scripts/optimize-images.mjs, and the loader points at those files.
    loader: "custom",
    loaderFile: "./lib/image-loader.ts",
    deviceSizes: DEVICE_SIZES,
    imageSizes: IMAGE_SIZES,
  },
};

export default nextConfig;
