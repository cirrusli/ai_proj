import { build } from "esbuild";
import { copyFile, mkdir } from "node:fs/promises";
await mkdir("dist", { recursive: true });
await build({
  entryPoints: ["src/main.ts"],
  bundle: true,
  format: "esm",
  splitting: true,
  minify: true,
  legalComments: "eof",
  outdir: "dist",
  target: "es2022",
});
for (const file of ["index.html", "style.css"])
  await copyFile("src/" + file, "dist/" + file);
