/**
 * Image loader for the static export.
 *
 * There is no server to resize photographs on request, so every width the
 * pages ask for is made ahead of time by scripts/optimize-images.mjs, as WebP,
 * into public/img/w/. This maps a request onto that file. Anything else (the
 * logo, the vendor marks) is served as it is.
 *
 * The widths must match images.deviceSizes and images.imageSizes in
 * next.config.ts, which the script reads from the same list.
 */
export default function imageLoader({ src, width }: { src: string; width: number; quality?: number }) {
  const match = /^\/img\/([\w-]+)\.(?:jpe?g|png)$/.exec(src);
  if (!match) return src;
  return `/img/w/${match[1]}-${width}.webp`;
}
