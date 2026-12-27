# Pooya Eimandar | [Personal Website](https://pooya.ai)

Pooya's personal timeline rendered in real time with Rust, WebAssembly, WebGPU,
and the [`sib::render`](https://github.com/PooyaEimandar/sib) module.

## Build

Requirements:

- Rust with the `wasm32-unknown-unknown` target
- `wasm-bindgen-cli` 0.2.129
- Node.js 22.18 or newer and npm

```sh
npm ci
./build.sh --release
```

`data/timeline.json` is the timeline's single source of truth. The build embeds
it in the Rust/WebGPU renderer and generates both the semantic homepage copy
and the crawlable `/timeline/` page from the same data.

The interactive homepage fills one viewport. The profile and written
timeline appear as a fallback when JavaScript or WebGPU is unavailable.
The Timeline menu opens the standalone page on any device. After editing
the timeline or structured data, run `npm run build:timeline` and commit
both generated HTML files alongside the source changes.

The browser code lives in `app.ts` and the generators live in `scripts/`.
The build writes the compiled JavaScript and the `wasm-bindgen` loader to
the ignored `_site/` directory. Each build replaces this directory.

Run `npm run check` to type-check the browser code and build scripts without
generating JavaScript.

The release build runs `node --test tests/*.ts` against the staged site.
These checks cover canonical URLs, profile metadata, sitemaps, local links,
assets and legacy redirects. The Notes and WebGPU projects publish their
own pages and sitemaps independently.

## Local preview

Serve the built `_site/` directory with a local web server.

```sh
python3 -m http.server 8090 --bind 127.0.0.1 --directory _site
```

Open [the local website](http://127.0.0.1:8090/).

## Browser resume regression check

After building, copy the local test page into the preview output.

```sh
cp tests/renderer-resume.html _site/renderer-resume.html
```

Open `/renderer-resume.html` on the local preview and run its three restore
cycles. It sends persisted `pagehide`/`pageshow` events to the real WebGPU
renderer and checks that each restore replaces the canvas, reconnects input,
and preserves the current slide. To test real navigation, advance several
slides, open Timeline and use browser Back. The same milestone should return
and respond to input, even if the browser had to reload the homepage. The
build script excludes the test page from deployment.

## Legacy note links

The build writes immediate redirects under `_site/note/` for the archive,
articles and topics in `scripts/build-note-redirects.ts`. These pages point to
the canonical `/notes/` URLs and work with JavaScript disabled. In a browser
with JavaScript, the redirect also preserves query parameters and fragments.

For other `/note/` paths GitHub Pages serves the portfolio's custom
`404.html`, which replaces just the old prefix in the browser. The fallback
requires JavaScript and the original request has HTTP status 404. A plain
local file server does not run this custom fallback. After building, run
`node --test tests/note-redirects.ts` to check both routes.

## Deployment

GitHub Actions runs the release build on every push to `master`, generating and
validating both HTML timelines on the runner before deploying `_site/`.
