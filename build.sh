#!/usr/bin/env sh
set -eu

portfolio_root=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cd "$portfolio_root"

if [ "$#" -gt 1 ]; then
  echo "usage: ./build.sh [--release|--debug]" >&2
  exit 2
fi

portfolio_profile="${1:---release}"
case "$portfolio_profile" in
  --release|--debug)
    ;;
  *)
    echo "usage: ./build.sh [--release|--debug]" >&2
    exit 2
    ;;
esac

# Each page image in assets/images is a JPEG with a WebP beside it, for
# <picture>. A missing or outdated WebP is made here; CI has the committed one.
for image_jpg in assets/images/*.jpg; do
  [ -e "$image_jpg" ] || continue
  image_webp="${image_jpg%.jpg}.webp"
  if [ -f "$image_webp" ] && [ ! "$image_jpg" -nt "$image_webp" ]; then
    continue
  fi
  if command -v cwebp >/dev/null 2>&1; then
    cwebp -quiet -q 82 "$image_jpg" -o "$image_webp"
  elif command -v magick >/dev/null 2>&1; then
    magick "$image_jpg" -quality 82 "$image_webp"
  elif [ ! -f "$image_webp" ]; then
    echo "$image_webp is missing; install cwebp or ImageMagick to create it." >&2
    exit 1
  else
    echo "warning: $image_jpg is newer than $image_webp; install cwebp to refresh it." >&2
  fi
done

# THIRD_PARTY_NOTICES.md names the Sib revision Cargo.toml pins; keep them equal.
sib_revision=$(sed -n 's/^sib = .*rev = "\([0-9a-f]*\)".*/\1/p' Cargo.toml)
if [ -z "$sib_revision" ] || ! grep -q "$sib_revision" THIRD_PARTY_NOTICES.md; then
  echo "THIRD_PARTY_NOTICES.md does not name the Sib revision in Cargo.toml (${sib_revision:-none})." >&2
  exit 1
fi

# CI runs `npm run check:timeline` before this script, so HTML that was
# committed stale fails there instead of being regenerated here unnoticed.
echo "Generating SEO timelines from data/timeline.json"
npm run build:timeline

# Keep all browser build artifacts out of the maintained source tree.
rm -rf "$portfolio_root/_site"

echo "Building the TypeScript bridge"
npm run build

echo "Building the Rust/WebGPU renderer"
scripts/build-wasm.sh "$portfolio_profile"

echo "Staging the deployable site"
mkdir -p _site/data _site/timeline _site/assets/css _site/assets/fonts _site/assets/images
cp CNAME THIRD_PARTY_NOTICES.md LICENSE robots.txt Pooya_Eimandar_CV.pdf _site/
cp favicon.ico favicon.svg apple-touch-icon.png _site/
# Each page asks for its script and stylesheet with this build's id, so a
# browser never pairs a fresh page with a cached stylesheet from the last one.
portfolio_build_id="${GITHUB_SHA:-$(date -u +%Y%m%d%H%M%S)}"
for page in index.html 404.html timeline/index.html; do
  sed "s/__BUILD_ID__/${portfolio_build_id}/g" "$page" > "_site/$page"
done
if grep -rl '__BUILD_ID__' _site >/dev/null; then
  echo "A page in _site still has an unstamped __BUILD_ID__." >&2
  exit 1
fi
node scripts/build-note-redirects.ts
cp assets/css/site.css _site/assets/css/
cp assets/images/social.png _site/assets/images/
for image_jpg in assets/images/*.jpg; do
  [ -e "$image_jpg" ] || continue
  cp "$image_jpg" "${image_jpg%.jpg}.webp" _site/assets/images/
done
cp data/timeline.json _site/data/
cp assets/fonts/FiraMono-LICENSE.txt assets/fonts/Vazirmatn-LICENSE.txt _site/assets/fonts/
touch _site/.nojekyll

# sitemap.xml is an index of every sitemap on pooya.ai, so Search Console needs
# only that one address. A section published from another repository adds its
# sitemap to section_sitemaps. Each lastmod is the date of the last commit that
# changed the page, so it is left out when there is no history.
section_sitemaps="https://pooya.ai/notes/sitemap.xml https://pooya.ai/webgpu/sitemap.xml"

sitemap_url() {
  page_url="$1"
  shift
  page_lastmod=$(git log -1 --format=%cs -- "$@" 2>/dev/null || true)
  printf '  <url>\n    <loc>%s</loc>\n' "$page_url"
  if [ -n "$page_lastmod" ]; then
    printf '    <lastmod>%s</lastmod>\n' "$page_lastmod"
  fi
  # Only list the JPEGs used by this page's <picture> elements. The WebP
  # sources are alternate encodings of the same book covers.
  for image in assets/images/*.jpg; do
    [ -f "$image" ] || continue
    if grep -Fq "src=\"../$image\"" "_site/$1"; then
      printf '    <image:image><image:loc>https://pooya.ai/%s</image:loc></image:image>\n' "$image"
    fi
  done
  printf '  </url>\n'
}
{
  printf '<?xml version="1.0" encoding="UTF-8"?>\n'
  printf '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n'
  sitemap_url "https://pooya.ai/" index.html data/timeline.json
  sitemap_url "https://pooya.ai/timeline/" timeline/index.html data/timeline.json
  printf '</urlset>\n'
} > _site/sitemap-pages.xml
{
  printf '<?xml version="1.0" encoding="UTF-8"?>\n'
  printf '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
  for section_sitemap in https://pooya.ai/sitemap-pages.xml $section_sitemaps; do
    printf '  <sitemap>\n    <loc>%s</loc>\n  </sitemap>\n' "$section_sitemap"
  done
  printf '</sitemapindex>\n'
} > _site/sitemap.xml
# Page images in assets/images are the only JPEGs the site may publish.
if find _site -type f \( \( \( -iname '*.jpeg' -o -iname '*.jpg' \) ! -path '_site/assets/images/*' \) \
  -o -iname '*.gltf' -o -iname '*.bin' -o -iname '*.wgsl' -o -iname '*.ttf' -o -iname '*.ktx' -o -iname '*.ts' \) -print -quit | grep -q .; then
  echo "Source files and embedded renderer inputs must not be deployed." >&2
  exit 1
fi

node --test tests/*.ts
echo "Site build completed in _site/"
