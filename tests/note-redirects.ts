import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const site = join(import.meta.dirname, "../_site");

function destination(html: string, path: string): string | undefined {
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script);
  const url = new URL(path, "https://pooya.ai");
  let result: string | undefined;
  runInNewContext(script, {
    location: {
      pathname: url.pathname, search: url.search, hash: url.hash,
      replace(target: string) { result = target; },
    },
  });
  return result;
}

test("old note pages keep query strings and anchors and have a no-script redirect", () => {
  const extra = "?ref=post%20one&view=map#one-core-three-places-to-run-it";
  for (const [from, to] of [
    ["", ""],
    ["ainu-capital-dev-journey/", "ainu-capital-dev-journey/"],
    ["pr3-rust-vs-c-dev-journey/", "pr3/"],
    ["tags/performance/", "pr3/"],
    ["tags/پارسی/", "tags/پارسی/"],
  ] as const) {
    const html = readFileSync(join(site, "note", from, "index.html"), "utf8");
    const target = "/notes/" + encodeURI(to);
    assert.ok(html.includes(`rel="canonical" href="https://pooya.ai${target}"`));
    assert.ok(html.includes(`http-equiv="refresh" content="0;url=${target}"`));
    assert.equal(destination(html, "/note/" + from + extra), target + extra);
  }
});

test("only the exact /note prefix is redirected on the custom 404 page", () => {
  const html = readFileSync(join(site, "404.html"), "utf8");
  assert.equal(destination(html, "/note"), "/notes/");
  assert.equal(destination(html, "/note/?q=rust"), "/notes/?q=rust");
  assert.equal(destination(html, "/note/another-article?x=1#top"), "/notes/another-article/?x=1#top");
  assert.equal(destination(html, "/note/tags/new/"), "/notes/tags/new/");
  assert.equal(destination(html, "/note/feed.xml"), "/notes/feed.xml");
  assert.equal(destination(html, "/note//tags//rust/"), "/notes/tags/rust/");
  assert.equal(destination(html, "/note//example.com"), "/notes/example.com");
  for (const path of ["/", "/notes/", "/notes/missing/", "/notebook/", "/timeline/note/", "/404.html"]) {
    assert.equal(destination(html, path), undefined);
  }
});
