# Eifa Couture — shorter product cards and restored hero details

Base: eifachikankari/Eifa-couture main a0d937c12b57a41e49bc01526d75b3e8ab1e2389
(the published "Improve desktop hero and responsive product card layouts" commit).

This follow-up requires the preceding compact storefront update to be applied. It does not revert the responsive product grid.

## Updates
- Restore the exact original hero credentials from commit 715a765: 1998 (Family atelier), 1,000+ (Karigars), 36 (Hand stitches). Desktop places them beneath the hero CTA; mobile shows them in the hero below the media.
- Desktop hero uses the existing brighter brand maroon #7A1E3A with no dark gradient; mobile keeps #4E1427. Original video/slideshow, CMS copy, CTA and images remain intact.
- Keep all existing catalogue grid widths and column behaviour, but reduce card height by using square, contained product thumbnails, removing forced two-line title height, tightening internal spacing and displaying just one gold Buy Now action. Buy Now opens the product details page for every available product. Variant selection and cart/purchase handling on that page are unchanged. Wishlist and sold-out display remain.
- Match loading placeholders and update regression tests.

## Applying the patch in PowerShell
Confirm main is clean and up to date before extracting this ZIP over the project:
```powershell
cd C:\Eifa-couture
git status
git pull --ff-only origin main
```
If there are uncommitted changes, stop and reconcile them first. Then extract the ZIP to C:\Eifa-couture, replacing the files included in the archive. Run:
```powershell
npm run typecheck
npm run lint
npm test
npm run build
```
Review the desktop hero and mobile product grid using a local or staging storefront. Confirm product-detail navigation and the existing product detail Add to Cart controls. No live transactions are needed to verify this UI.

After successful checks:
```powershell
git add src tests/catalogue-ui.test.mjs STOREFRONT-POLISH-README.md
git commit -m "Restore hero credentials and shorten product cards"
git push origin main
```
Cloudflare automatic deployment will run on main. No database migration or manual deploy needed.

## Verification
24 targeted tests passed (catalogue UI, admin editor usability, hero-media and storefront); targeted TypeScript and Tailwind CSS compilation passed. Full production build and live browser visual verification were not performed in the partial dependency workspace. No production code was pushed or deployed and no database/payment files were modified.
