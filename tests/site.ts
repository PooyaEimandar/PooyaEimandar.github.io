import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const site = join(import.meta.dirname, "../_site");
const origin = "https://pooya.ai";
const pages = ["/", "/timeline/"];
const read = (path: string) => readFileSync(join(site, path), "utf8");
const file = (path: string) => path.endsWith("/") ? path + "index.html" : path;

test("the sitemap lists canonical pages and includes both independent sections", () => {
  const locations = (path: string) =>
    Array.from(read(path).matchAll(/<loc>([^<]+)<\/loc>/g), match => match[1]).sort();
  assert.equal(read("CNAME").trim(), "pooya.ai");
  assert.ok(read("robots.txt").includes("Sitemap: " + origin + "/sitemap.xml"));
  assert.deepEqual(locations("sitemap.xml"), [
    origin + "/notes/sitemap.xml", origin + "/sitemap-pages.xml", origin + "/webgpu/sitemap.xml",
  ]);
  assert.deepEqual(locations("sitemap-pages.xml"), pages.map(path => origin + path));
  assert.match(read("404.html"), /name="robots" content="noindex"/);
});

for (const path of pages) {
  test(path + " has consistent canonical, social and structured metadata", () => {
    const html = read(file(path));
    const canonical = origin + path;
    assert.equal(html.match(/<h1\b/g)?.length, 1);
    assert.doesNotMatch(html, /noindex/i);
    assert.deepEqual(Array.from(html.matchAll(/rel="canonical" href="([^"]+)"/g), m => m[1]), [canonical]);
    assert.ok(html.includes('property="og:url" content="' + canonical + '"'));
    const json = html.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)?.[1];
    assert.ok(json);
    const graph = JSON.parse(json)["@graph"];
    const byType = (type: string) => graph.find((node: { "@type": string }) => node["@type"] === type);
    const page = byType(path === "/" ? "ProfilePage" : "WebPage");
    const person = byType("Person");
    assert.equal(page.url, canonical);
    assert.equal(person["@id"], origin + "/#person");
    const descriptions = Array.from(
      html.matchAll(/(?:name|property)="(?:og:|twitter:)?description"\s+content="([^"]+)"/g),
      match => match[1],
    );
    assert.deepEqual(descriptions, [page.description, page.description, page.description]);
    if (path === "/") {
      assert.equal(page.mainEntity["@id"], person["@id"]);
      const about = html.match(/<section class="about"[^>]*>([\s\S]*?)<\/section>/)?.[1];
      assert.ok(about);
      for (const name of [person.name, ...person.alternateName]) assert.ok(about.includes(name), name);
    } else {
      assert.equal(page.about["@id"], person["@id"]);
      assert.equal(page.breadcrumb.itemListElement.at(-1).item, canonical);
    }
  });
}

test("published links, fragments and assets resolve without JavaScript", () => {
  for (const path of [...pages, "/404.html"]) {
    const html = read(file(path));
    const ids = Array.from(html.matchAll(/\sid="([^"]+)"/g), m => m[1]);
    assert.equal(ids.length, new Set(ids).size, "Duplicate IDs on " + path);
    for (const [, labels] of html.matchAll(/aria-labelledby="([^"]+)"/g)) {
      assert.ok(labels);
      for (const id of labels.split(/\s+/)) assert.ok(ids.includes(id), "Missing label " + id);
    }
    for (const [, value] of html.matchAll(/\s(?:href|src|srcset)="([^"]+)"/g)) {
      assert.ok(value);
      const url = new URL(value, origin + path);
      assert.notEqual(url.hostname, "www.pooya.ai");
      if (url.origin !== origin) continue;
      assert.doesNotMatch(url.pathname, /^\/note(?:\/|$)/);
      assert.ok(!url.searchParams.has("note"), "Legacy URL " + value);
      if (/^\/(webgpu|notes)\//.test(url.pathname)) continue;
      const target = file(url.pathname);
      assert.ok(existsSync(join(site, target)), "Missing file " + value);
      if (url.hash) assert.ok(read(target).includes(' id="' + url.hash.slice(1) + '"'), "Broken link " + value);
    }
  }
});
