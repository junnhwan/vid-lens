#!/usr/bin/env node
import { existsSync, readFileSync } from "node:fs"
import { dirname, isAbsolute, relative, resolve, sep } from "node:path"
import { fileURLToPath } from "node:url"
import { spawnSync } from "node:child_process"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const source = resolve(root, "notebook-prototype")
const frontendOutput = resolve(root, "frontend", "dist")
const previewOutput = resolve(frontendOutput, "preview")
const outputRelative = relative(frontendOutput, previewOutput)

// Vite empties this output directory. Resolve and constrain it before invoking it.
if (isAbsolute(outputRelative) || outputRelative !== "preview" || !previewOutput.startsWith(frontendOutput + sep)) {
  throw new Error("The preview output must be frontend/dist/preview.")
}
if (!existsSync(resolve(frontendOutput, "index.html"))) {
  throw new Error("Build the primary frontend before packaging the notebook preview.")
}

const tsc = resolve(source, "node_modules/typescript/bin/tsc")
const vite = resolve(source, "node_modules/vite/bin/vite.js")
if (!existsSync(tsc) || !existsSync(vite)) {
  throw new Error("Install preview dependencies first: npm ci --prefix notebook-prototype")
}

for (const args of [[tsc, "--noEmit"], [vite, "build", "--outDir", previewOutput, "--emptyOutDir"]]) {
  const result = spawnSync(process.execPath, args, { cwd: source, stdio: "inherit" })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}

const index = readFileSync(resolve(previewOutput, "index.html"), "utf8")
if (!index.includes('name="vidlens-preview" content="mock"') || !index.includes("/preview/assets/")) {
  throw new Error("The packaged preview must identify its demo mode and use /preview/ asset paths.")
}
console.log("Packaged interactive notebook preview at frontend/dist/preview/.")
