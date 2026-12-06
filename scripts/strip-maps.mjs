import { readdir, rm } from "node:fs/promises";
import { join } from "node:path";

/**
 * Takes the source maps out of the export before it is published.
 *
 * The build writes one, and it is empty: no sources, no sections, nothing
 * referencing it. It still goes up with the site, and a map file next to a
 * bundle is an invitation to look for the rest of them. Nothing here needs a
 * map in production, so none of them ships.
 */

const OUT = new URL("../out/", import.meta.url).pathname;

async function walk(dir) {
  let gone = 0;
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      gone += await walk(path);
      continue;
    }
    if (entry.name.endsWith(".map")) {
      await rm(path);
      gone += 1;
    }
  }
  return gone;
}

const gone = await walk(OUT);
console.log(`strip-maps: ${gone} source map${gone === 1 ? "" : "s"} removed from the export`);
