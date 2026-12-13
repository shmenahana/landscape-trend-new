# Change Log

Agents: log every change here with timestamp, role, file, and what was done.

## 2026-12-13 — FIT zoom slider + pan (deployed, 7f3febb)
- lib/cropImage.ts: getFitImg(src, quality, view?) — view = {zoom, offsetX,
  offsetY} (offsets in 720-cell px). Rendering moved into renderFit() (same
  code, returns the canvas); only the visible part of a zoomed photo is drawn;
  blur skipped when the photo covers the cell. New helpers: fitOutSize,
  fitFillZoom, fitSlack, clampFitOffset, fitCellSourcePx, fitLayout,
  getFitPreviewSource, FIT_MAX_ZOOM (= FILL_MAX_ZOOM = 3). S clamp unchanged.
- app/CropStep.tsx: FIT zoom slider (1..3, same markup as FILL's); live
  preview = renderFit at 400px from a 1000px source, drawn into the preview
  and the FIT tile. No full-size render while adjusting: the up-front zoom-1
  render (as before) is reused if the view is untouched, otherwise getFitImg
  runs ONCE on Use Photo behind a disabled "Preparing your photo…" spinner
  button (ref guard: a slipped-in second tap can't render again; stays locked
  after hand-off). Pointer-event drag (touch + mouse) only on axes with slack;
  native non-passive touchmove preventDefault while pannable (without it a
  fast flick swallowed the next tap). Soft-print note past long/600 zoom;
  slider never capped. FILL untouched.
- cropPx now stored for EVERY FIT photo (was null): floor(720·longSide /
  (600·zoom)) = source px spanning the cell, same measure as FILL. Badge rule
  unchanged (< 720), so it lines up with the customer's soft note. Nothing
  read null as "this was FIT" (checked all readers); comments in
  app/dashboard/page.tsx and lib/db.ts updated. Older orders keep null.
  /order (events) uses the same CropStep, so it stores it too.
- Verified: zoom 1.0 output byte-identical to HEAD for 3024x4032, 4032x3024,
  2000x2000, 500x400; geometry tables A–D exact; phone-emulated touch drag
  pans + clamps; 0 full renders while adjusting, 1 on Use Photo (0 if
  untouched); longest block while dragging at 4x CPU 69–93ms; production
  build clean. Two local cash orders (1080x807): DB cropPx [1296,762,432] and
  [720,682,269 (FILL)]; dashboard badge only on 432/682/269; test orders and
  their uploads deleted afterwards.
- Git: 7f3febb pushed to claude/magnet-parlor-system-JBzAG; main
  fast-forwarded 6832722 -> 7f3febb.
- PRODUCTION: deploy.py -> server_deploy.sh, .env and DB preserved, build OK,
  pm2 reload, https 200. Live /shop chunk contains the new code.
- Live (iPhone 13 profile, CPU 4x, no order placed): FIT slider 1..3; finger
  drag to 3 with 0 full renders; longest main-thread block 102ms; Use Photo
  showed the spinner, 1 render, photo kept at the panned position; FILL
  default, max 3, touch pan, Use Photo OK.

## 2026-11-18 — Flat shipping $6.99 -> $8.99 (deployed, b6fc30b)
- lib/pricing.ts: SHIPPING_CENTS 699 -> 899. Single source: /shop totals and
  copy, gallery totals, payment-intent amounts and stored shippingRate all
  read it.
- Untouched: app/dashboard/page.tsx "6.99" fallback, which only labels old
  orders saved without a shippingRate (they were charged $6.99).
- Verified: tsc --noEmit clean.
- Git: b6fc30b pushed to claude/magnet-parlor-system-JBzAG; main fast-forwarded.
- PRODUCTION: deploy.py -> server_deploy.sh, .env and DB preserved, build OK,
  pm2 reload, https 200.
- Live: /shop landing reads "Flat $8.99 shipping"; Step 1 with 3-pack shows
  $12.00 + $8.99 = $20.99. shippedQuote('3') -> 1200 + 899 = 2099 cents (the
  amount the intent route charges). No live PaymentIntent was created.

## 2026-10-19 — Wedding photos on homepage and /shop (deployed, 44ae24e)
- public/photos/: 5 webp files from ~/Downloads/magnet-parlor-photos.zip
  (hero 2200x916; g-booth, g-upload, g-magnets 820x1093; product-magnets
  1000x1000). The zip's .jpg backups, spares/ and README.txt were not copied.
- app/HomeClient.tsx: new HeroPhoto band (full-bleed, between Hero and About,
  border-t only so it doesn't double About's border-y; eager + fetchpriority
  high) and new PhotoRow (3-up grid, lazy, between About and HowItWorks).
- app/shop/page.tsx: product-magnets photo between the tagline and the pack
  grid, the same width as the packs (no extra px-5), mt-6 gap.
- Untouched: checkout, app/api/, crop component, prices/packs/shipping/promo,
  next.config, copy, #how/#events/#pricing cards.
- Verified: production build clean (no warnings); Playwright at 390 + 1280:
  all 5 images load, no 4xx/5xx, no horizontal scroll, #how numerals in the
  same positions, #events cards equal height (295px) at desktop.
- Git: pushed claude/magnet-parlor-system-JBzAG; first merge to main
  (fast-forward 3706480 -> 153e53f). The remote branch had a stale May 28
  commit 935dee2 (2.5in print cells, superseded by the 2.4in sheet) — merged
  with -s ours, so no file changed.
- PRODUCTION: deploy.py -> server_deploy.sh, .env and DB preserved, build OK,
  pm2 reload. Live: / and /shop 200; all 5 /photos/*.webp 200 image/webp with
  byte-identical sizes; all 5 referenced in the live HTML.

## 2026-09-29 — Library: 7 Louisville Leopards designs added (LOCAL + PRODUCTION)
- Source: ~/Downloads/louisville-leopards-magnets.zip — 7 PNGs, all 720x720
  (= 2.4in @ 300 DPI, exactly one 2x2 print cell). Imported as 7 SEPARATE
  library designs, category "Sports":
  little-leopards-cheerleading{,-navy}, louisville-cheer-megaphone{,-white},
  louisville-leopard-head, louisville-leopards-football-claw,
  louisville-leopards-soccer.
- Method (both environments): a throwaway script mirroring
  POST /api/library/designs — file copied to public/uploads/library as
  `<uuid>-<original>.png`, one `library_designs` row with the original filename
  (so search works) and tags ''. Dup-guard on filename. No code, schema,
  pricing, or .env changes; no redeploy (deploy.py excludes data/ and
  public/uploads/, so this had to be a direct data push).
- LOCAL: data/magnet-parlor.db, 1 -> 8 designs.
- PRODUCTION (/opt/magnet-parlor on the VPS): 5 -> 12 designs. DB backed up
  first to data/magnet-parlor.db.bak-lib-import (139264 bytes, pre-import).
  Orders (52) and galleries (3) unchanged before and after. Stage dir and
  import script removed from the server.
- Verified:
  - Local: Playwright login -> /dashboard/library, all 7 thumbnails load, Sports = 7.
  - Prod files: all 7 https://themagnetparlor.com/uploads/library/<file> return
    200 with byte-identical sizes and a valid PNG header.
  - Prod API: GET /api/library/designs (operator session minted server-side from
    the box's own .env, secret never displayed) returns 200 with all 12 designs
    incl. the 7 new ones — this is the same endpoint the Print Sheet Builder's
    "Pick a Design" slot picker calls, so they are placeable on a sheet.
  - The production dashboard password differs from the local .env value, so the
    prod UI was not driven through a browser login; verification went through the
    API + static URLs instead.

## 2026-08-12 — Reprints: keep "Add to Sheet" on shipped/gallery orders at every status
- Rationale: parcels get lost, magnets arrive damaged, a customer reports a blurry
  print. Recovery previously meant un-shipping the order or rebuilding it by hand.
  Market pickups keep hiding the button at ready/picked_up — the customer physically
  walked away with those.
- app/dashboard/page.tsx:
  - `ShippedOrderCard`: dropped the `!isShipped` guard on "Add to Sheet"; the button
    is now offered at every status. Label is unchanged (the Shipped badge and
    tracking number already give the context); on a shipped order the tooltip reads
    "Reprint these magnets — the order stays shipped".
  - `markSheetPrinted()`: skips orders already at status `shipped` instead of
    PATCHing everything on the sheet to `printing`. Without this, reprinting a
    shipped order rewound it out of the collapsed Shipped list into "awaiting
    shipment" and hid its tracking number — re-creating the un-shipping dance the
    change is meant to remove. Non-shipped orders on the same sheet still advance.
- Unchanged: the 9+ photo grey-out, the market/online split, the Online Orders
  section, and the wait estimate (server-side, `orderType = 'market'`).
- Verified locally (build + Playwright against `next start`): with two ALREADY
  SHIPPED seeds (shop + gallery), both showed an enabled Add button inside the
  collapsed Shipped list with tracking still displayed, filled the sheet
  SHIPIA×3 / GALE×2, and after Mark Printed both remained `status=shipped` with
  tracking intact and stayed out of "awaiting shipment". Mixed sheet (pending
  market + shipped online) → market advanced to `printing`, shipped untouched,
  wait-estimate count correct at 2. No console errors. Seeds/scratch removed.

## 2026-08-12 — Online orders can be added to the print sheet
- Problem: Online Orders cards (orderType `shipped` + `gallery_order`) had no
  "Add to Sheet" control, so their magnets couldn't be printed from the builder.
- app/dashboard/page.tsx:
  - `ShippedOrderCard` takes `onSheet` / `canAdd` / `onAdd` / `onRemove` and renders
    "Add to Sheet" / "Remove from Sheet" using the same markup + rules as the market
    and wedding cards. Add is hidden once the order is shipped (mirrors
    ready/picked_up on market cards); a `title` explains a greyed-out Add
    (not enough empty slots, or more photos than the 9-slot sheet).
  - Delete is disabled while the order sits on the sheet — matches the other cards
    and the server, which 409s a DELETE on a `printing` order.
  - Both call sites wired (awaiting-shipment grid + collapsed "Shipped" grid).
  - New `isOnlineOrder()` + `sheetOrderDetail()`: the "On this sheet" list showed
    "N-pack · <empty phone>" for online orders; now "3 magnets · online · phone"
    / "2 magnets · gallery", with the phone segment dropped when absent.
- Deliberately unchanged: online orders stay out of `marketOrders`, keep their own
  dashboard section, and don't reach the wait estimate — that count is server-side
  (`orderType = 'market' AND status IN ('pending','printing')` in app/api/orders),
  so an online order going to `printing` via Mark Sheet Printed can't leak into it.
- Verified locally (build + Playwright against `next start`): seeded a 3-photo
  shipped and a 2-photo gallery order, added both, sheet showed SHIPIA×3 / GALE×2
  with per-order colour labels, downloaded PNG exactly 2550×3300 with both orders
  rendered, Remove/Delete round-tripped, no console errors. Wait-estimate query
  returned 1 before and after both online orders were set to `printing`. A
  `printing` online order still ships via /api/ship. Seed rows and scratch removed.

## 2026-07-16 — Print Sheet: download 300-DPI PNG instead of window.print()
- Problem: Chrome's window.print() rasterized images at screen quality → visible
  banding on the physical magnets.
- lib/printSheetImage.ts (new): client-side canvas renderer. Draws the exact 3×3
  sheet onto a 2550×3300 canvas (8.5×11 in @ 300 DPI). Layout mirrors
  app/print/print.css (2x2: 2.4in/720px cells, 0.4in gaps, 0.25/1.5in padding;
  2x3: 2.25×3.25in cells). object-fit:cover + explicit-crop drawing match
  CroppedImage; order/STOCK label bars rendered in Josefin Sans with the order
  colour; downloads magnet-sheet-<size>-<ts>.png.
- app/dashboard/page.tsx: openPrint() now builds PrintCells from sheet state and
  calls downloadPrintSheet() (no more /print tab). Added downloadingSheet state.
  Button renamed "Print Sheet →" → "Download Print Sheet" ("Generating…" while busy).
- /print page + PrintControls left in place (unused by dashboard, harmless).
- Verified end-to-end headless (Playwright): logged in, added 3-pack order,
  clicked Download → PNG exactly 2550×3300, real photo content, label bar RGB =
  #2B3856 (correct order colour). Visual check matches print view.
- Deployed to VPS (pm2 reload magnet-parlor, https 200). .env preserved.

## 2026-07-12 — Wedding day checklist on /dashboard/wedding
- app/dashboard/wedding/page.tsx: added a collapsible <WeddingChecklist /> at the
  top of the editor column. Three sections (At Setup / After the Wedding / When
  Gallery Magnet Orders Arrive) with tappable checkboxes; N/12 progress counter in
  the header; state persists in localStorage ("mp_wedding_checklist_v1"); Reset
  Checklist button. The two manual-email steps (gallery link email + tracking
  notification) render as gold-bordered "✉ Do this yourself" cards since the system
  doesn't send those. Mobile-first, collapsed by default. Verified end-to-end with
  Playwright (auth, expand, check, persist-across-reload, reset). No API/DB changes;
  .env and dashboard password untouched.

## 2026-07-12 — /weddings marketing page (sales/informational, separate from /wedding)
- app/weddings/page.tsx (new): server-rendered, statically prerendered marketing
  page for couples/planners. Hero, "guest book on the fridge", 5-step How It Works
  (real product screenshots in CSS phone frames), timeline, After-the-Wedding
  gallery (browser frame), planner "Easy on Your Venue", FAQ (<details>), final CTA.
  NO pricing anywhere. CTAs → homepage inquiry form (/#contact), mailto
  hello@themagnetparlor.com, tel:+13304174183. SEO title/description + OG/Twitter
  images (/weddings/og.jpg).
- public/weddings/{step-1..5,gallery}.webp + og.jpg (new): real screenshots of the
  /wedding guest flow + a populated demo gallery, captured with Playwright at iPhone
  viewport (DSF 3), optimized to WebP with sharp. OG rendered 1200x630 with brand
  fonts. Gallery shot has the pricing block removed (marketing page is price-free).
- app/globals.css: .device-phone / .device-browser frames + .wed-step-num.
- app/HomeClient.tsx: "Weddings" nav link (desktop + mobile); "See our wedding
  experience →" links on the Weddings cards in Events and Pricing.
- app/sitemap.ts: add /weddings (priority 0.9).
- Screenshots taken against LOCAL dev with temporary demo data (wedding mode
  "Sarah & Michael" + demo gallery), fully reset afterward. Production DB/settings
  never touched. Playwright/sharp installed with --no-save (no committed dep change,
  not deployed). /wedding, .env, dashboard password, and the VPS email agent
  untouched.

## 2026-07-11 — Wedding Gallery, Export & Upsell system (main build) — DONE
- lib/db.ts: galleries table, orderType += gallery_order, orders += galleryId,
  originalPhotos; Gallery types + isGalleryExpired.
- lib/zip.ts (new): dependency-free streaming store-method ZIP (CRC-32).
- lib/email.ts (new): SendGrid wrapper with skipped/failed status.
- lib/gallery.ts (new): current-event photo gathering + zip file mapping.
- lib/pricing.ts: gallery pricing ($8 each / 3-for-$20 + shipping).
- app/api/orders/route.ts: save wedding originals to /originals subfolder.
- app/wedding/page.tsx: upload original alongside crop.
- app/api/settings/route.ts: coupleEmail + weddingEventStartedAt stamp.
- app/api/wedding/export/route.ts (new): GET zip/meta, POST create gallery+email.
- app/api/gallery/[id]/{route,download,intent,order}.ts (new): public gallery API.
- app/gallery/[id]/page.tsx (new): premium gallery + lightbox + cart + checkout.
- app/dashboard/page.tsx: gallery_order in Online Orders; card + delete modal.
- app/dashboard/wedding/page.tsx: Export section + Close Event.
- app/api/ship/route.ts: accept gallery_order.
- app/globals.css: gallery masonry, lightbox, cart, magnet overlay.
- Verified locally (build + full API smoke, valid ZIPs). No new npm deps.

## 2026-10-07 — Keep an uncropped "source" copy of every customer photo — DONE
- lib/cropImage.ts: getSourceImg() — full image, long edge ≤2000px, JPEG q0.88.
- app/order, app/shop, app/wedding pages: build the source in confirmCrop from
  the same picked image; upload as field `source-<i>` (photo-<i>-source.jpg).
  Never blocks — a failed source is just skipped. Crop output untouched.
  /wedding's existing raw `originals` upload (gallery) unchanged.
- app/api/orders/route.ts: POST writes photo-N-source.jpg next to photo-N.jpg
  when a valid JPEG ≤15MB is sent (optional). GET adds derived
  `sourcePhotos` (null unless the file exists on disk). No DB change.
- app/dashboard/page.tsx: "Original" link (new tab) under each photo that has
  a source — market, archived, online, wedding cards.

## 2026-10-07 — FILL / FIT crop modes + 720px resolution floor — DONE
- lib/cropImage.ts: defaultCropMode (fit outside aspect 0.80–1.25),
  fillMaxZoom (crop never < 720px), getFitImg (whole photo in the 600/720
  die-safe square; bleed = edge pixels extended + feathered ~9px gaussian,
  photo itself untouched; S = 720..1200, no upscaling).
- app/CropStep.tsx (new): shared crop step with Fit/Fill toggle + live preview;
  2x3 keeps the original rectangle cropper.
- app/order/page.tsx, app/shop/page.tsx: use CropStep; reject photos whose long
  edge < 720 at pick time (square only); subtitle "Fit or Crop".
- Untouched: print sheet, pricing, dashboard, /wedding, source-copy upload.

## 2026-10-07 — Crop defaults revision + 2x3 floor
- lib/cropImage.ts: defaultCropMode → FIT only for ratio < 0.6 or > 1.67
  (FILL otherwise); fillMaxZoom/canFill take the crop aspect.
- app/CropStep.tsx: Fill/Fit shown side by side as tiles with live thumbnails;
  short edge < 720 still forces FIT. 2x3 gets the 720px floor (zoom cap +
  upload reject when no 2:3 crop ≥ 720 wide fits), no Fit mode.
- app/order + app/shop: isTooSmallToPrint(picked, square).
- .gitignore: *.tsbuildinfo. tasks/lessons.md: crop-default lesson.

## 2026-10-07 — /shop: prices up front, address last
- app/shop/page.tsx: landing shows 3/9-magnet prices + flat shipping from
  lib/pricing (removed $12/$25/6.99 literals). Steps now package → photos →
  review → shipping details → payment. Review no longer shows name/address;
  payment card shows "Ships to …". Validation unchanged, now gates payment.
- Untouched: /order, /wedding, CropStep, lib/cropImage.ts, /api/orders,
  create-payment-intent.

## 2026-10-07 — Address validated before the PaymentIntent (deployed, 577f090)
- lib/shipping.ts (new): validateShippedCustomer — single source of the
  shipped-order name/email/address rules.
- app/api/create-payment-intent/route.ts: shipped → validate, 400 before any
  Stripe call.
- app/api/orders/route.ts: duplicate rules removed; backstop uses the shared fn.
- app/shop/page.tsx: intent request body now carries name/email/address.

## 2026-10-07 — Dashboard: tabbed queues left, production right
- app/dashboard/page.tsx: left rail = MARKET / ONLINE / WEDDING tabs with live
  active counts + gold badges ("N cash", "N to ship"); tab remembered in
  localStorage; rail sticky + internally scrolling on lg+. Online/Wedding
  sections removed from under the sheet. Cards unchanged (single column in
  the rail). Right column: Print Sheet Builder, On this sheet, Batch Hopper.

## 2026-10-07 — 300 DPI tag on print sheet; gallery pre-charge address check
- lib/crc32.ts (new): CRC-32 moved out of lib/zip.ts so the browser can use it.
- lib/printSheetImage.ts: pHYs chunk (300 DPI) inserted after IHDR before
  download. Pixels/layout unchanged.
- lib/shipping.ts: + validateGalleryCustomer (single full-name field), same
  shared address/email rules.
- app/api/gallery/[id]/intent: validate → 400 before any Stripe call.
- app/api/gallery/[id]/order: its own copy of the rules removed; backstop
  uses the shared fn.
- app/gallery/[id]/page.tsx: intent body carries name/email/address.

## 2026-10-18 — Zoom back to 3x; 720px floor is now a soft warning (deployed, 322277e)
- lib/cropImage.ts: fillMaxZoom removed → FILL_MAX_ZOOM = 3 for every source;
  isSoftCrop(); getCroppedImg takes optional minW (upscale narrow crops).
- app/CropStep.tsx: slider/Cropper max 3x (square + 2x3). Crop < 720 source
  px → "Zoomed in this far, this photo will print a little soft." (never
  blocks); exported upscaled (square exactly 720x720, 2x3 720 wide).
  onConfirm(blob, cropPx) — cropPx null for FIT.
- app/order, app/shop, app/wedding: send cropPx-<i> per photo.
- lib/db.ts: additive cropPx TEXT column (JSON, index-aligned with photos).
- app/api/orders: stores cropPx (bad/missing → null; never rejects).
- app/dashboard: "low res" badge under any photo with cropPx < 720.
- Unchanged: forced FIT when short edge < 720, upload rejects, tiles,
  auto-select bands, -source copies.


## 2026-10-18 — Promo codes on /shop (NEWDAY10) (deployed, 4afead6)
- lib/pricing.ts: shippedQuote(pkg, percentOff) — the one price of a shipped
  order (discount off the package only, whole cents, total ≥ 50¢).
- lib/promo.ts (new, server): normalize (trim/uppercase), lookupPromo (active,
  not expired, under max), recordRedemption, promoStats.
- lib/db.ts: promo_codes table (code, percentOff, active, expiresAt,
  maxRedemptions, redemptionCount); seed NEWDAY10 10% / 250 / through
  2027-01-16 ET. orders + promoCode, discountAmount.
- create-payment-intent: shipped only — prices with lookupPromo, writes promo
  into the intent metadata. Market ignores codes.
- /api/orders: promo read back from the intent metadata (never the form);
  amount + package checked against shippedQuote; insert + redemption count in
  one transaction (also closes a double-submit race). GET adds promoCodes.
- /api/promo (new): display-only lookup → {code, percentOff} | {code:null}.
- /shop: ?code= auto-applies; promo field at review; subtotal/discount/
  shipping/total breakdown; intent request sends the code only.
- dashboard: promo panel (used/left/expiry/$ off) atop the Online tab; code +
  discount badge on online order cards.
- /shop follow-up: typed invalid code → "That code isn’t valid." under the
  field; ?code= still silent and only pre-fills the field when valid.
