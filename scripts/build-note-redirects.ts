import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

// Snapshot of the old public links. The two sites build independently, so
// deploying the portfolio doesn't depend on the notes site being online.
const pages = [
  "",
  "ainu-capital-dev-journey",
  "dorud",
  "from-dos-to-narnia",
  "hello",
  "my-webgpu-examples",
  "pr3",
  "unreal-engine5-in-the-browser",
  "unreal-engine5-jspi-thread-exit",
  "unreal-engine5-webgpu-and-networking",
  "unreal-engine5-webgpu-and-web-browser",
  "webgpu-fluid-simulation",
  "tags/ai",
  "tags/c",
  "tags/cpp",
  "tags/crypto",
  "tags/graphics",
  "tags/personal",
  "tags/rust",
  "tags/security",
  "tags/unreal-engine",
  "tags/wasm",
  "tags/webgpu",
  "tags/webrtc",
  "tags/پارسی",
];

async function redirect(from: string, to: string): Promise<void> {
  const directory = join(import.meta.dirname, "../_site/note", from);
  const target = to ? `/notes/${encodeURI(to)}/` : "/notes/";
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, "index.html"), `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Page moved | Pooya Eimandar</title>
  <link rel="canonical" href="https://pooya.ai${target}">
  <script>location.replace("${target}" + location.search + location.hash);</script>
  <meta http-equiv="refresh" content="0;url=${target}">
</head>
<body>
  <p>This page has moved. <a href="${target}">Continue to Pooya’s Notes</a>.</p>
</body>
</html>
`);
}

for (const path of pages) await redirect(path, path);
await redirect("pr3-rust-vs-c-dev-journey", "pr3");
// The retired performance tag listed just this one article.
await redirect("tags/performance", "pr3");
