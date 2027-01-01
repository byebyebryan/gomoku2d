# Gomoku2D Cloudflare releases

[Production](https://gomoku2d.byebyebryan.com/) serves the released game on
Cloudflare Workers Static Assets. [The candidate](https://gomoku2d-rc.byebyebryan.com/)
is a separate guest preview. See the [pilot](../../docs/working/v0_9_mainland_access_pilot.md)
for comparisons and the [release checklist](../../docs/reference/ops/release.md)
for tags, the Pages fallback and live acceptance. Publishing to Cloudflare
is an explicit step after the tag workflows.

| Target | Worker | Public host | Indexing |
|---|---|---|---|
| `candidate` | `gomoku2d-candidate` | `gomoku2d-rc.byebyebryan.com` | Blocked by robots.txt and X-Robots-Tag |
| `production` | `gomoku2d-web` | `gomoku2d.byebyebryan.com` | Original sitemap and page metadata |

Each build carries its own assets. The [Worker](worker.mjs) adds directory
routing, a real 404 with the client router and single byte ranges for
bounded Wasm files. Ordinary file hits go to [Static Assets](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/).
The [visitor API](../../docs/reference/backend/sharing_data.md#visitor-reads)
reads one public profile or catalog page at a time. The Worker runs
[before assets](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/)
on `/api/public-profiles/*` and the Wasm paths. Keep `api/` out of the
asset tree. Only anonymous Firestore GETs leave the Worker.
The candidate uses a dedicated custom domain, with workers.dev and preview
URLs off. Its separate HTTP redirect matches only the candidate host and
preserves the path and query. The publisher does not configure those settings.

## Prepare both directions

Use Python 3.10+ and Node 24 from the repository root. The publisher,
[artifact checks](asset_tree.py) and Worker are self-contained in
`scripts/edge/`. Save that directory with the release packages.

```sh
python3 -IB -m unittest discover -s scripts/edge
node --test scripts/edge/worker.test.mjs
```

Use clean, extracted Pages artifact roots for `OLD` and `NEW`. Retain the
original packages outside the checkout. For an unreleased trial use a
clean `gomoku-web/dist` built with the [Pages workflow](../../.github/workflows/deploy.yml)
settings, including the root base path and public Firebase configuration.
Record the source revision, local patch and toolchain. For a released
artifact pass its archived manifest with `--evidence` to compare every byte.

```sh
work=$(mktemp -d)
git archive v0.9.0 scripts/edge | tar -x -C "$work"
OLD_EDGE="$work/scripts/edge"
python3 -IB "$OLD_EDGE/release.py" --target candidate --artifact "$OLD" \
  --evidence docs/archive/v0_9_0_release_manifest.json --retain "$NEW" --out "$work/back"
python3 -IB scripts/edge/release.py --target candidate --artifact "$NEW" \
  --retain "$OLD" --out "$work/next"
```

The example assumes 0.9.0 is the old release. Always build, publish and
verify the rollback package with its matching release tools. Repackaging
old assets with new code can leave the new API active during rollback.
Save the printed `artifact`
digests as `OLD_SHA` and `NEW_SHA`. They identify the unmodified Pages trees.
Each package records the extra hashed files kept for already-open tabs.
The old page needs the new chunks during rollback and the new page needs
the old chunks during rollout. Never reuse a hashed name for different
bytes. Inspect the two manifests before deploying. Keep the packages,
their receipts and the matching publisher code together.

## Rehearse on the candidate

Use one release operator. Read `CLOUDFLARE_ACCOUNT_ID` and a scoped
`CLOUDFLARE_API_TOKEN` for Workers Scripts from the operator environment.
Keep credentials and [direct upload sessions](https://developers.cloudflare.com/workers/static-assets/direct-upload/)
out of logs. Publishing checks the current version again after uploading
files. It cannot lock out another operator.

```sh
python3 -IB scripts/edge/deploy.py --target candidate status
python3 -IB "$OLD_EDGE/deploy.py" --target candidate publish \
  --package "$work/back" --artifact-id "$OLD_SHA" --expect "$ACTIVE"
python3 -IB "$OLD_EDGE/verify.py" --target candidate --stable \
  --package "$work/back" --artifact-id "$OLD_SHA"
```

Check the active artifact first. Use its full version ID for `ACTIVE`.
Only use `empty` for an intended first installation. Record the newly
active version as `BACK_VERSION`. Leave an old Home tab open.

```sh
python3 -IB scripts/edge/deploy.py --target candidate publish \
  --package "$work/next" --artifact-id "$NEW_SHA" --expect "$BACK_VERSION"
python3 -IB scripts/edge/verify.py --target candidate --stable \
  --package "$work/next" --artifact-id "$NEW_SHA"
```

Read the new active ID into `NEW_VERSION`. Verify that the old tab can
start a match, receive a reply, reload its guest library and open the
same shared position in a fresh browser. Repeat across rollback.

```sh
python3 -IB scripts/edge/deploy.py --target candidate rollback \
  --to "$BACK_VERSION" --artifact-id "$OLD_SHA" --expect "$NEW_VERSION"
python3 -IB "$OLD_EDGE/verify.py" --target candidate --stable \
  --package "$work/back" --artifact-id "$OLD_SHA"
```

To restore, reverse the IDs, use `NEW_SHA` and verify `$work/next`.
[Version rollback](https://developers.cloudflare.com/workers/configuration/versions-and-deployments/rollbacks/)
requires a retained, previously deployed version. Re-publish the saved
package if the version is unavailable. Never infer the active version
from the latest upload.

A short check samples the entries. `--full` hashes every served file and
route once. `--stable` requires two clean full passes three seconds apart.
Each checks the build header, content type, HTTP upgrade, redirects,
unknown deep links, indexing, Wasm ranges and error responses. Mixed
versions occurred during propagation. On mismatch inspect status and
repeat verification after propagation. Do not publish again blindly.
One region cannot establish convergence everywhere.

## Publish production

1. Match the accepted source to the successful Pages run and its
   artifact. For a tagged release, check the tag and commit. For a
   [website update within a release](../../docs/reference/ops/release.md#website-update-within-a-release),
   check the dispatch SHA and actual checkout. Keep an extracted copy of
   both the live build and the new artifact.
   With a fresh output directory repeat the package commands above using
   `--target production`. Use the right archived manifest for each version.
   Compare the primary digests to the rehearsal and confirm the public
   robots file, canonical URLs and sitemap. Use the exact intended files
   whenever the candidate and Pages build differ.
2. Verify Pages directly using the production hostname for TLS. A normal
   public GET reaches the Worker even after a new Pages deployment.
   `--pages-origin` checks all original files and directory URLs, skips
   Cloudflare's extra hashed chunks and requires the Pages server header
   and the release's 404 body. No Worker credentials are needed.

   ```sh
   python3 -IB scripts/edge/verify.py --target production --pages-origin --stable \
     --package "$work/next" --artifact-id "$NEW_SHA"
   ```

3. Use the same status, publish and stable verification commands as in the
   rehearsal with `--target production` and **production** version IDs.
   Read status first. Use the accepted release as the primary tree.
   Before each change install the current build plus
   the new hashed chunks (`back`) as a rollback version, then publish
   `next`. Preserve the two version receipts outside the repository.
4. Confirm the active version serves 100% and verify two full public
   passes with the same command **without** `--pages-origin`.
   Check an open tab, guest saves, shared links, HTTPS and indexing.
   The verifier uses an invalid page number to test API routing without
   fetching a document. For reader changes also run the
   [visitor checks](../../docs/reference/ops/testing.md#visitor-reads).
   For session changes, test Google sign-in, reload, sync and sign-out
   with a consenting account on an authorized origin. Record the result or
   [explicit deferral](../../docs/reference/ops/release.md#release-prep).
   The guest candidate uses separate storage and lacks Firebase domain
   authorization.

## Recover production

- For bad content, use the version rollback command above with
  `--target production`. Verify the restored package. If the previous
  Worker version is unavailable, publish the saved rollback package.
- For routing trouble, first check the direct Pages certificate, HTTP
  status and release hashes. If those checks pass, turn off proxying
  **only** on `gomoku2d.byebyebryan.com`. Its CNAME target must still be
  `byebyebryan.github.io` with automatic TTL. Allow cached addresses
  time to drain. If the Worker itself is failing, temporarily remove the
  exact game route so cached Cloudflare clients reach the verified Pages
  fallback. Recheck both the public URL and direct Pages. A Worker
  rollback cannot undo DNS changes, Firebase writes or browser state.
- To restore Cloudflare, check the [route](https://developers.cloudflare.com/workers/configuration/routing/routes/)
  `gomoku2d.byebyebryan.com/*` points to `gomoku2d-web` and the more
  specific `/.well-known/acme-challenge/*` on that host bypasses the
  Worker. Keep the hostname-only HTTP 308 upgrade and strict origin
  certificate check. The bypass reserves the validation path for Pages.
  Verify the fallback certificate directly before each release. Confirm
  the production build on the edge with the original hostname before
  enabling the proxy again. Keep workers.dev and preview URLs disabled.
  Never replace the zone's rules or change other hostnames.
