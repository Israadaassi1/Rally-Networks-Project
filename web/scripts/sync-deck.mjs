// Copies the vanilla seven-stage deck (../showcase) into public/deck so the
// "Enter" band links to it and the static export ships it. showcase/ stays the
// single source of truth; public/deck is generated and git-ignored.
import { cpSync, existsSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, "..", "..", "showcase");
const dest = join(here, "..", "public", "deck");

if (!existsSync(src)) {
  console.warn(`sync-deck: ${src} not found, skipping`);
  process.exit(0);
}
rmSync(dest, { recursive: true, force: true });
cpSync(src, dest, { recursive: true, filter: (p) => !p.endsWith("README.md") });
console.log("sync-deck: showcase -> public/deck");
