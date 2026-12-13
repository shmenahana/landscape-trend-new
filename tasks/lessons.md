# Lessons

## Windows / MSYS shell gotchas (this repo)
- **`/tmp` and path translation:** MSYS bash `/tmp` (and other `/`-rooted paths)
  are NOT understood by native Windows tools invoked from that shell — Windows
  `python`/`node` resolve `/tmp/x` to `C:\tmp\x`. `curl -F "file=@/tmp/x"` may
  also fail to find the file. **Use repo-relative paths (`./.smoke/x`) for any
  file handed between bash, curl, and node/python.** Symptom: "file not found" or
  empty JSON when the file clearly exists per `ls`.
- **Each Bash tool call is a fresh shell** — cookie jars, env vars, and `cd` do
  not persist. Do a full flow (login → act) inside ONE call, or use absolute/
  repo-relative jar paths written earlier in the same call.
- **`sleep N && cmd` is blocked** by the harness. Use `Monitor` with an
  `until <check>; do sleep 3; done` loop, or Bash `run_in_background`.

## Deploy (magnet-parlor)
- `python .claude/deploy/deploy.py` tars, scps, and runs `server_deploy.sh`.
- Excludes `.env`, `data/`, `public/uploads`, `node_modules`, `.next` — the
  server preserves its own `.env` and DB on re-deploy. Adding npm deps means the
  server runs `npm ci`; avoid new deps when possible to keep deploy friction low.
- DB migrations run on module load (idempotent ALTER/CREATE) — additive columns/
  tables apply automatically to the prod DB on first request.

## Product defaults (magnet-parlor crop step)
- **Don't infer auto-select bands from a spec without flagging real-world
  impact.** The 0.80–1.25 FIT band made ordinary 4:3 phone photos default to
  FIT. User's rule: always default to FILL; FIT auto-selects only for extreme
  ratios (< 0.6 or > 1.67) or when FILL can't reach 720px. When a threshold
  would change behavior for the *common* input, raise it before shipping.

## Server-side checks must run before money moves
- Any validation that can reject an order must run before the charge exists
  (here: before the PaymentIntent), via ONE shared function — never rely on
  client checks "happening to match" the server. Check every intent route:
  /api/create-payment-intent, /api/gallery/[id]/intent, /api/tip.

## Test-only build flags (NEXT_PUBLIC_*)
- A local build with a fake NEXT_PUBLIC_* key leaves the value in
  `.next/cache/webpack/*.pack` even after a clean rebuild. Grep all of `.next`
  (not just static/) and `rm -rf .next/cache` afterwards. Deploys are safe:
  deploy.py excludes `.next` and the server builds with its own `.env`.

## Quality floors: warn, don't clamp the control
- A resolution floor enforced as a zoom cap (shortEdge/720) choked ordinary
  phone photos to ~1.1x and killed pan slack — composition broke. User's rule:
  keep user controls at full range; surface quality as a soft, non-blocking
  note to the customer + a badge for the operator. Before capping a control,
  compute the cap for a COMMON input (e.g. 1080px phone photo) and flag it.

## Local test servers (Windows)
- Stopping a background `npx next start` task kills npx, NOT the node server
  under it — the old build keeps the port and the next server silently fails.
  Start with `node node_modules/next/dist/bin/next start -p N` and stop by
  port owner (Get-NetTCPConnection -LocalPort N). Check the port before tests.
- NODE_OPTIONS=--require loads into npx's helper processes too; run node
  directly when preloading.
- Fake Stripe for amount checks: patch https.request for api.stripe.com →
  local http server, and forward the socket 'connect' as 'secureConnect'
  (Stripe's Node client only writes the body on secureConnect). Stripe.js
  rejects fake client secrets in Elements — test the request, not the form.

## Touch panning on a custom element (CropStep FIT)
- `touch-action: none` + pointer events is NOT enough: Chrome's gesture
  detector still sees a fast flick as a fling, and the next tap anywhere
  (Use Photo) is spent cancelling it — pointerdown/up fire, no click. Also
  cancel `touchmove` with a native `{ passive: false }` listener (React's
  touch listeners are passive), as react-easy-crop does. Test: fast CDP
  touch swipe, then ONE touch tap on a button — must click first time.
- Playwright `tap()` after raw CDP touch sequences is unreliable; tap with
  CDP touchStart/touchEnd at the element's box instead.

## Background servers on Windows (Git Bash)
- A `next start` task killed with Stop-Process reports "exit 127" in Git
  Bash. That is the kill, not "command not found" — check the log for
  "Ready" before assuming the command is broken.
