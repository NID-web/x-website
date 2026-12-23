// npm's `prepare` (it runs after npm install and npm ci): point git at
// .githooks, so the commit-msg hook checks every commit header (CLAUDE.md →
// Commits). A quiet no-op without a git checkout: Vercel's build has no .git,
// and an install must never fail over a hook. The setting is per clone, so
// every worktree of the clone shares it; a branch with no .githooks runs none.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

if (existsSync(path.join(ROOT, ".git"))) {
  try {
    execFileSync("git", ["config", "core.hooksPath", ".githooks"], {
      cwd: ROOT,
      stdio: "ignore",
    });
  } catch {
    // no git on the PATH, or not a repository after all: skip, as above
  }
}
