# Eifa Couture — compact storefront refresh

Base: eifachikankari/Eifa-couture, main, commit ec8cc138de6b8c37c9af25f0b8510792029ab0a3 (Restore Cloudflare automatic deployment).

## Changes
- Shared responsive catalogue grid: two columns on narrow phones, three from roughly 360px with the existing container, up to four on tablets, up to six on large screens. Grid adapts to actual available width, including the shop sidebar. Sparse sections start on the left and do not stretch or invent products. No horizontal product rails or snap scrolling.
- Compact cards across home, collections, audience listings, shop, search, wishlist and related products. Card styling retains cream/white, maroon, gold, photography, prices, wishlist and stock/variant handling. Compact actions stack when space is limited; wider cards can show them side by side. Search retains query highlighting.
- Card-level Buy Now links to /product/[slug]; the product detail page, actual checkout, add-to-cart single-variant behaviour, and choose-options flow are unchanged.
- Scoped, lighter wine-maroon hero background and more editorial desktop typography, rules and a second useful catalogue link. No dark overlay applied to hero media. CMS title, subtitle, CTA, photo/video/slideshow controls and existing heritage section/statistics remain intact.
- Matching loading skeletons and regression tests.

## Apply locally (PowerShell)
1. Confirm C:\Eifa-couture is the correct repository. Ensure your working tree is clean and pull main before extracting.
2. Extract this ZIP directly into C:\Eifa-couture, allowing replacement of existing files.
3. Run:
   ```powershell
   cd C:\Eifa-couture
   git status --short
   npm run typecheck
   npm run lint
   npm test
   npm run build
   ```
4. Review changes and verify mobile and desktop via local/staging preview. Verify Buy Now on a card opens product details without entering checkout, and Add to Cart and wishlist still work. Check a one-product section and one with several products. Do not initiate real payments to test UI.
5. Commit only after checks pass:
   ```powershell
   git add src tests/catalogue-ui.test.mjs STOREFRONT-UI-README.md
   git commit -m "Refine storefront hero and compact product grids"
   git push origin main
   ```
   The restored Cloudflare Git integration deploys automatically from main. No db push or manual Wrangler deploy is needed.

## Verification performed
- 23 tests passed: catalogue UI regressions, existing admin/editor usability including hero/media checks, hero-media, and storefront.
- TypeScript check passed against the changed source and recursively retrieved dependencies from the stated commit (not a full production build).
- Tailwind CSS compilation passed.
- Full production build, visual browser rendering, and live interaction verification remain to be run in the actual complete repository. No GitHub write, deployment or database modification performed.
