const { cpSync, mkdirSync, rmSync } = require("node:fs");
const { join } = require("node:path");
const { spawnSync } = require("node:child_process");

const rootDir = join(__dirname, "..");
const publicDir = join(rootDir, "public");
const tailwindCli = join(rootDir, "node_modules", "@tailwindcss", "cli", "dist", "index.mjs");

const tailwind = spawnSync(process.execPath, [
    tailwindCli,
    "-i",
    "./css/style.css",
    "-o",
    "./css/output.css"
], {
    cwd: rootDir,
    stdio: "inherit"
});

if (tailwind.status !== 0) {
    process.exit(tailwind.status || 1);
}

rmSync(publicDir, { recursive: true, force: true });
mkdirSync(publicDir, { recursive: true });

["index.html", "css", "JS", "audio", "images"].forEach((item) => {
    cpSync(join(rootDir, item), join(publicDir, item), { recursive: true });
});
