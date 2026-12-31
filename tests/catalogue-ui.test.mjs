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

test('product cards have one purchase action, navigating to details without cart or checkout mutation', () => {
  assert.match(card, /const href = `\/product\/\$\{product.slug\}`/);
  assert.match(card, /<Link\s+href=\{href\}\s+onClick=\{rememberScroll\}[\s\S]*?aria-label=\{\`Buy \$\{product.name\} — view product details\`\}[\s\S]*?>\s*Buy Now\s*<\/Link>/);
  assert.doesNotMatch(card, /handleBuyNow|eifa-buy-now|\/checkout\?|useRouter/);
  assert.doesNotMatch(card, /handleAddToCart|useCartStore|addItem\(|Add to Cart|Choose Options/);
  assert.equal((card.match(/\bBuy Now\b/g) ?? []).length, 1);
  assert.match(card, /Sold out/);
  assert.match(card, /toggleWishlist\(product.id\)/);
});

test('search retains matched-text highlighting with the same product card', () => {
  assert.match(read('src/app/(storefront)/search/page.tsx'), /titleContent=\{<HighlightedText text=\{product.name\} query=\{query\} \/>\}/);
  assert.match(card, /titleContent \?\? product.name/);
});

test('loading states match square thumbnails and single-action compact cards', () => {
  for (const path of ['src/components/home/HomeSectionSkeletons.tsx', 'src/components/shop/ShopGridSkeleton.tsx', 'src/app/(storefront)/loading.tsx']) {
    assert.match(read(path), /catalog-product-grid/, path);
  }
  assert.match(card, /aspect-square/);
  assert.match(card, /object-contain/);
  assert.doesNotMatch(card, /min-h-\[2\.5em\]|catalog-card-actions/);
  assert.match(read('src/components/home/HomeSectionSkeletons.tsx'), /aspect-square/);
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
test('hero and shared brand palette use the same premium maroon with accessible original media', () => {
  assert.match(hero, /hero-editorial/);
  assert.match(hero, /<HeroVideo/);
  assert.match(hero, /aspect-\[9\/16\]/);
  assert.match(hero, /banner\?\.title/);
  assert.match(hero, /banner\?\.subtitle/);
  assert.doesNotMatch(hero, /bg-gradient|mix-blend|brightness-\d/);
  const brand = (name) => {
    const match = css.match(new RegExp(`--color-${name}: #([0-9A-F]{6});`, 'i'));
    assert.ok(match, name);
    return match[1];
  };
  assert.equal(brand('maroon-light'), '5C1422');
  assert.equal(brand('maroon'), '4A0E17');
  assert.equal(brand('maroon-dark'), '3E0B13');
  assert.equal(brand('gold'), 'C5A572');
  assert.equal(brand('ivory'), 'FFF9F2');
  assert.equal(brand('ink'), '241C1C');
  assert.equal(brand('charcoal'), '241C1C');
  // Exactly one hero declaration; no responsive background override.
  assert.deepEqual(css.match(/\.hero-editorial\s*\{/g), ['.hero-editorial {']);
  assert.match(css, /\.hero-editorial\s*\{\s*background-color: var\(--color-maroon\);\s*\}/);
  assert.doesNotMatch(css, /#(?:4E1427|7A1E3A|5A0B22|3D0717|702033|842638|541525)\b/i);
  for (const background of ['maroon-light', 'maroon', 'maroon-dark']) {
    assert.ok(luminance(brand(background)) > luminance(brand('espresso')));
    assert.ok(ratio(brand('ivory'), brand(background)) >= 4.5, background);
    assert.ok(ratio(brand('gold-light'), brand(background)) >= 4.5, background);
    assert.ok(ratio(brand('gold'), brand(background)) >= 4.5, background);
  }
  assert.ok(ratio(brand('gold'), brand('maroon')) >= 4.5);
  assert.ok(ratio(brand('espresso'), brand('gold')) >= 4.5);
  assert.ok(ratio(brand('maroon'), brand('ivory')) >= 4.5);
});

test('all three hero credentials appear in the desktop composition and mobile hero', () => {
  for (const [value, label] of [['1998', 'Family atelier'], ['1,000+', 'Karigars'], ['36+', 'Hand stitches']]) {
    assert.ok(hero.includes(`{ value: '${value}', label: '${label}' }`), label);
  }
  assert.match(hero, /aria-label="Eifa Couture heritage"/);
  assert.match(hero, /<HeroHeritage className="[^"]*hidden[^"]*md:grid/);
  assert.match(hero, /<HeroHeritage className="[^"]*grid[^"]*md:hidden/);
});


test('hero does not repeat the independent Shop by Category section', () => {
  assert.doesNotMatch(hero, /AUDIENCE_LINKS|aria-label="Shop by collection"/);
  assert.match(hero, /href=\{ctaHref\}/);
  const home = read('src/app/(storefront)/page.tsx');
  assert.match(home, /<ShopByCategorySection\b/);
  for (const audience of ['women', 'men', 'accessories']) {
    assert.ok(home.includes(`<AudienceSection audience="${audience}"`), audience);
  }
});

test('audience banners stay independent of product count, and products use the shared grid', () => {
  const section = read('src/components/home/AudienceSection.tsx');
  const banner = read('src/components/audience/AudienceBanner.tsx');
  assert.match(section, /fetchProductsByAudience\(supabase, audience, limit\)/);
  assert.match(section, /<AudienceBanner content=\{content\} headingId=\{headingId\} \/>\s*\{hasProducts &&/);
  assert.match(section, /className="catalog-product-grid"[\s\S]*?products.map\(\(product\) =>[\s\S]*?<ProductCard key=\{product.id\} product=\{product\}/);
  assert.match(banner, /md:grid-cols-2/);
  assert.match(banner, /lg:min-h-\[380px\]/);
  assert.match(banner, /object-contain/);
  assert.doesNotMatch(banner, /hasProducts|content\.audience/);
});

test('other branded surfaces and the mobile/desktop admin preview follow the refreshed palette', () => {
  const banner = read('src/components/audience/AudienceBanner.tsx');
  const content = read('src/lib/audience-content.ts');
  const rail = read('src/components/home/ProductRail.tsx');
  const preview = read('src/components/admin/banners/BannerPreview.tsx');
  const manifest = read('src/app/manifest.ts');
  assert.match(banner, /bg-maroon-light p-5 text-ivory/);
  assert.match(content, /section: 'bg-maroon'/);
  assert.match(rail, /dark: \{ section: 'bg-maroon'/);
  assert.match(preview, /hero-editorial mx-auto overflow-hidden text-ivory/);
  assert.match(manifest, /theme_color: '#4A0E17'/);
  assert.match(manifest, /background_color: '#FFF9F2'/);
  assert.match(read('src/app/layout.tsx'), /themeColor: '#FFF9F2'/);
  assert.match(css, /\.surface-dark\s*\{[^}]*background-color: var\(--color-maroon\);/);
  assert.match(css, /\.btn-luxury-primary\s*\{[^}]*background-color: var\(--color-maroon-light\);/);
});

test('the existing footer uses Royal Oxblood with readable ivory and champagne text', () => {
  const footer = read('src/components/layout/Footer.tsx');
  assert.match(footer, /<footer className="[^"]*bg-maroon text-ivory"/);
  assert.match(footer, /text-gold-light/);
  assert.doesNotMatch(footer, /\b(?:text-ink(?:-soft|-muted)?|text-charcoal|text-maroon|text-gold-deep|bg-white)\b/);
  assert.match(footer, /bg-maroon-light[^"]*hover:bg-gold hover:text-espresso/);
  assert.match(footer, /lg:grid-cols-\[1\.4fr_1fr_1fr_1fr\]/);
  assert.match(footer, /aria-label="Why shop with us"/);
  assert.match(footer, /shopLinks.map/);
  assert.match(footer, /helpLinks.map/);
  assert.match(footer, /legalLinks.map/);
  assert.match(footer, /DEVELOPER_CREDIT.name/);
});
