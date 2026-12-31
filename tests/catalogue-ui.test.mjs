import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const css = read('src/app/globals.css');
const card = read('src/components/product/ProductCard.tsx');
const hero = read('src/components/home/HeroSection.tsx');
const gridSurfaces = [
  'src/components/home/ProductRail.tsx',
  'src/components/home/AudienceSection.tsx',
  'src/components/audience/AudiencePage.tsx',
  'src/components/product/RelatedProducts.tsx',
  'src/components/shop/ShopPageClient.tsx',
  'src/app/(storefront)/collections/[slug]/page.tsx',
  'src/app/(storefront)/search/page.tsx',
  'src/app/(storefront)/wishlist/page.tsx',
];
test('all storefront catalogue surfaces use the shared card and wrapping grid', () => {
  for (const path of gridSurfaces) {
    const source = read(path);
    assert.match(source, /className="catalog-product-grid"/, path);
    assert.match(source, /<ProductCard\b/, path);
  }
  const rail = read(gridSurfaces[0]);
  assert.doesNotMatch(rail, /snap-x|snap-mandatory|overflow-x-auto|justify-center|RAIL_CARD_WIDTH/);
  assert.match(css, /\.catalog-product-grid\s*\{[\s\S]*?display: grid;\s*grid-template-columns: repeat\(auto-fill/);
});

test('product cards navigate to the product detail from Buy Now and never create checkout intent', () => {
  assert.match(card, /const href = `\/product\/\$\{product.slug\}`/);
  assert.match(card, /<Link\s+href=\{href\}\s+onClick=\{rememberScroll\}[\s\S]*?aria-label=\{\`Buy \$\{product.name\} — view product details\`\}[\s\S]*?>\s*Buy Now\s*<\/Link>/);
  assert.doesNotMatch(card, /handleBuyNow|eifa-buy-now|\/checkout\?|useRouter/);
  assert.match(card, /onClick=\{handleAddToCart\}/);
  assert.match(card, /singleChoice && isInStock/);
  assert.match(card, /Choose Options/);
  assert.match(card, /Sold out/);
  assert.match(card, /toggleWishlist\(product.id\)/);
});

test('search retains matched-text highlighting with the same product card', () => {
  assert.match(read('src/app/(storefront)/search/page.tsx'), /titleContent=\{<HighlightedText text=\{product.name\} query=\{query\} \/>\}/);
  assert.match(card, /titleContent \?\? product.name/);
});

test('loading states follow the new grid and portrait ratio', () => {
  for (const path of ['src/components/home/HomeSectionSkeletons.tsx', 'src/components/shop/ShopGridSkeleton.tsx', 'src/app/(storefront)/loading.tsx']) {
    assert.match(read(path), /catalog-product-grid/, path);
  }
  assert.match(card, /aspect-\[4\/5\]/);
  assert.match(read('src/components/home/HomeSectionSkeletons.tsx'), /aspect-\[4\/5\]/);
});

function luminance(hex) {
  const rgb = hex.match(/../g).map((pair) => parseInt(pair, 16) / 255)
    .map((c) => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
}
function ratio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + .05) / (lo + .05);
}
test('hero uses a scoped lighter wine-maroon surface and accessible original media', () => {
  assert.match(hero, /hero-editorial/);
  assert.match(hero, /<HeroVideo/);
  assert.match(hero, /aspect-\[9\/16\]/);
  assert.match(hero, /banner\?\.title/);
  assert.match(hero, /banner\?\.subtitle/);
  assert.doesNotMatch(hero, /bg-gradient|mix-blend|brightness-\d/);
  const backgrounds = css.match(/\.hero-editorial\s*\{\s*background-color: #([0-9A-F]{6})/i);
  assert.ok(backgrounds);
  assert.ok(luminance(backgrounds[1]) > luminance('1E0A10'));
  for (const background of ['4E1427', '58192F', '3D101F']) {
    assert.ok(ratio('FBF5EA', background) >= 4.5);
    assert.ok(ratio('D4B96A', background) >= 4.5);
  }
});
