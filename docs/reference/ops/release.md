# Release Workflow

Purpose: release checklist for the web game and repo-level tags.

This file owns release sequencing. Test commands live in
[`testing.md`](testing.md). Tournament/report generation lives in
[`tournament.md`](tournament.md).

## Public Host

Canonical URL:

```text
https://gomoku2d.byebyebryan.com/
```

Cloudflare Workers Static Assets serves the root worldwide through
`gomoku2d-web`. That Worker also handles [anonymous player reads](../backend/sharing_data.md#visitor-reads).
Production builds use `GOMOKU_BASE_PATH=/`. Firebase still handles optional
accounts. The [hosting decision](../../working/v0_9_mainland_access_pilot.md)
applies to Gomoku2D alone.

GitHub Pages is the fallback. The tag workflow publishes there. **The
public Worker has a separate publish step.** Follow the
[Cloudflare procedure](../../../scripts/edge/README.md#publish-production)
with the same Pages artifact. A green Pages run alone leaves the previous
version live on Cloudflare.

Keep the matching Worker module and release tools with each artifact.
For changes to public profiles, [test visitor reads](testing.md#visitor-reads)
on the candidate, direct Pages and the public site.

## Local Preview

Use a foreground preview on port `8001` (stop it with Ctrl-C):

```sh
wasm-pack build gomoku-bot-lab/gomoku-wasm --target bundler -- --locked
cd gomoku-web
npm ci
npm run build
npm run preview -- --host 127.0.0.1 --port 8001 --strictPort
```

Open `http://localhost:8001/`. Verify the listener before a test that sets
`PLAYWRIGHT_BASE_URL`; that option delegates server/build ownership to you.
For an automated run with owned startup/cleanup, leave the variable unset and
run `npm run playtest`. Do not terminate an unrelated preview to claim its port.

## Release Prep

1. Set the web package version for every release. The tag validator requires
   the `gomoku-web/package.json` version and dated changelog section to match
   the tag exactly. Run the helper from the repository root to update the
   package and lockfile.

   ```sh
   scripts/set-web-version.sh x.y.z
   ```

   The tag validator accepts SemVer build metadata. The helper does not accept
   build metadata, and `npm version` drops it. Set the full `version` manually
   in `gomoku-web/package.json` and in both the top level and `packages[""]`
   entries in `gomoku-web/package-lock.json`.

2. Review whether screenshots/OG/README hero need refresh. Follow the
   [release media guidance](../../assets/README.md). Run step 1 first when a
   capture should show the release version.

3. Run relevant checks from [`testing.md`](testing.md).
   Production npm and Rust dependency audits are required for every release.
4. Refresh curated reports only when bot/analyzer/report behavior or source data
   changed; use [`tournament.md`](tournament.md).
5. Update `CHANGELOG.md` with an empty `[Unreleased]` section and dated release
   section. Update the footer compare links so `[Unreleased]` compares from the
   new tag to `HEAD`, and the version link ends at the new tag. The tag
   validator checks both links.
6. Record the available account, device, and accessibility acceptance evidence
   and any explicit deferrals. Bryan's [October manual-check deferrals](../../archive/reconciliation_2026_10/README.md#deferred-acceptance)
   remain in force; carry their limits into the release decision rather than
   recording them as passes. When a real Google sign-in or two-device
   settings/history/reset round trip is performed, use disposable test data.
   Emulator and no-config checks establish a different level of evidence.
7. Review `git diff` for accidental generated or scratch output. Stage only the
   reviewed paths, commit and push the release preparation, and verify CI on
   that exact commit before tagging. The release script refuses dirty trees
   and never stages or commits files for you.

## Report Artifact Gate

Before a release that includes reports:

- curated report JSON is committed under `reports/lab/`;
- report provenance says `"git_dirty": false`;
- `GOMOKU_ALLOW_MISSING_REPORTS=1` is not used for the production build;
- web build copies `/bot-report/report.json`, `/analysis-report/report.json`,
  and all SPA route entries configured in `publish_spa_routes.mjs`.

## Push And CI

```sh
git push origin main
gh run list --branch main --limit 5 --json databaseId,headSha,status,conclusion
gh run watch <run-id> --exit-status
```

Confirm the successful run has `headSha == git rev-parse HEAD`. If a run fails:

```sh
gh run view <run-id> --log-failed
```

## Website update within a release

For an approved web update that keeps the displayed version, use the
[0.9.1 website update](../../archive/v0_9_1_update.md) as an example.
Keep the published tag and GitHub release on their original commit.

1. Run the relevant [release checks](#release-prep) and rehearse on the
   candidate. Verify the clean local commit, remote `main` and successful
   [CI run](#push-and-ci) all identify the same source. Keep the currently
   deployed artifact and matching release tools for rollback.
2. From that commit dispatch `gh workflow run deploy.yml --ref main`
   with both inputs omitted. This builds the workflow's dispatch SHA.
   Expect the tag validation step to be skipped. Confirm the run SHA,
   checkout and Pages deployment match the reviewed commit. With a
   different SHA, investigate the fallback and stop the Worker rollout.
3. Validate the downloaded Pages archive against the reviewed files,
   verify the direct Pages origin, then follow the
   [production procedure](../../../scripts/edge/README.md#publish-production).
   Keep the hashed chunks needed by open tabs from earlier builds
   in both directions. Test at least one open tab through recovery.
4. Record the deployed SHA, Pages run and artifact, file digest, active
   and rollback Worker versions, public checks and outstanding acceptance
   in a separate documentation commit. Leave `[Unreleased]` empty after
   recording the update. Check that the original tag, Release and rules
   deployment stayed unchanged.

For recovery, select the recorded Worker rollback and verify it. Restore
the fallback separately if needed. Use the
[previous release tag and full SHA](#recovery) only when that tag
identifies the required build. If the previous site was itself an
update, use its recorded source and archive.

## Cut Release

For a compatibility release that requires rules before the web app, complete
the [planned rules-first procedure](backend_infra.md#planned-rules-first-deployment)
on the frozen `main` SHA and verify its readbacks before creating the tag.

After CI passes on the exact preparation commit, run from the repo root:

```sh
VERSION=x.y.z
scripts/release.sh --check "$VERSION"
scripts/release.sh "$VERSION"
git show "v${VERSION}"
git push origin "v${VERSION}"
```

The release script validates clean, pushed `main` and version/changelog/tag
state, then creates an annotated local tag. It does not push. Pushing the tag
triggers GitHub Release, Pages deploy and Firestore rules deploy workflows
independently. Each tag-triggered workflow runs the shared package/tag/changelog
validator before creating the Release, building the Pages artifact, or
authenticating to Google Cloud. The version is matched exactly, including any
SemVer prerelease identifier or build metadata. The exact-SHA CI check above
remains a pre-tag operator gate. Wait for all three workflows to succeed.
Download the Pages artifact for that SHA and attempt. Verify the fallback
directly, publish those bytes to Cloudflare and verify the public URL
against the package. Run the applicable browser journeys and record any
remaining manual acceptance deferrals.

## Recovery

A code push is not deployment. Record the Pages deployment run/tag/SHA,
the Cloudflare artifact digest and active and fallback Worker versions,
and the Firestore workflow's previous/current ruleset IDs at release time. After a
release, verify Home, direct public routes, and a fresh local finish/replay/branch
against the public origin. Record an account-level cloud round trip separately
when performed; otherwise retain its explicit acceptance deferral.

For a web regression, [restore the Worker](../../../scripts/edge/README.md#recover-production)
and check it against the accepted package. For a routing problem, verify
the Pages origin and its certificate before restoring the DNS-only CNAME.
If the fallback itself needs a previous build, dispatch the Pages workflow
at the previously accepted tag/ref and verify its deployment/SHA and bytes
directly at the origin. A manual dispatch
at a tag runs the shared release validator before building. To use the current
Pages workflow with an existing release, dispatch it on `main` with
`release_tag` and the full tagged commit as `expected_sha`. It verifies that
checkout before building. Do not move release tags. For a rules regression,
restore the recorded previous Firestore ruleset
release pointer through the authenticated operational path and read it back;
redeploying main is not a rollback. Coordinate web/rules compatibility before
choosing either. No rollback or deployment is performed by the reconciliation
pass. Private replay URLs use the packaged `404.html` SPA fallback and can return HTTP
404 on direct entry even when the client route works; public static routes have
copied `index.html` entries.

## v0.6.1 sharing release and compatibility

### Rules-first sequence for sharing releases

1. Freeze the reviewed `main` SHA and require exact-SHA CI success.
2. Before creating the tag, follow the [planned guarded rules-first procedure](backend_infra.md#planned-rules-first-deployment)
   to deploy Firestore rules from that frozen SHA. Use the full reviewed commit
   SHA as `expected_sha`.

   ```sh
   SOURCE_SHA="REPLACE_WITH_FULL_REVIEWED_COMMIT_SHA"
   gh workflow run deploy-firestore.yml --ref main -f expected_sha="$SOURCE_SHA"
   ```

   The workflow checks that the full SHA matches its dispatched and checked-out
   source before Google Cloud authentication. Read back the release pointer
   and source, and retain the previous ruleset ID.
3. Apply only the reviewed single-field index changes through the scoped
   operation. The rules workflow does not deploy index configurations. Read
   back every field and verify unrelated settings remain unchanged.
4. Tag only after both backend checkpoints succeed. The tag-triggered Release,
   Pages and Firestore workflows run independently; do not rely on their
   scheduling for rules-first order. Require all three to succeed on the tag
   SHA, then verify deployed source and served bytes.

`v0.6.1` is published. Its verified source, workflow runs, production checks,
rules/index readbacks and pending signed-in acceptance are in the
[release record](../../archive/v0_6_1_release.md).

Compatibility and rollback:

- No version bump of `profiles/{uid}` schema 5 or `SavedMatchV2` schema 2.
  Completed continuations enter normal history and totals with additive optional
  `replay_origin` metadata; existing validators and promotion preserve it. Older
  clients ignore the new Firestore families and local library key. They can view
  continuation matches but their export path does not include the new origin.
  Earlier preview library completions remain readable in the current My games UI.
- The 0.6.1 public root adds optional `shared_stats` and
  `catalog_page_counts` fields without changing schema 1. Released v0.5 clients
  ignore this family. Earlier unreleased strict v0.6 readers reject extended
  roots safely and must refresh/update. Name/catalog changes preserve raw stats
  timestamps; reset, disable and deletion must use the reviewed lifecycle path.
- An old client trying to delete a profile while public identity, shared stats or a nonempty
  library remains receives a rules denial. It must update/reload and use the
  current cleanup flow. Accounts without sharing data retain prior deletion.
  Rules may charge up to two additional dependent document reads for deletion.
- Empty public/profile-page/private markers must remain. Do not delete them
  administratively to reclaim a tiny amount of storage: stale revision barriers
  depend on them. Re-enable starts empty; retained local copies require explicit
  merge after cloud removal.
- Prefer a compatible forward fix or a released web build with sharing cleanup
  and support for the library schema already written by accounts. For schema 2,
  use the [v0.6.4 rollback guidance](#rules-first-rollout-for-replay-library-schema-2).
  Keep the additive rules and deletion guard during web recovery. If the web
  shell rolls back to v0.5, use a sharing-capable build for library and
  publication cleanup.
- For a public incident, first set `publicSharingEnabled()` to `false` in the
  reviewed rules source and deploy/read back that ruleset through the same
  authorized path. This blocks visitor reads and new enabling/publication while
  leaving owner disable/clear and the private library usable. Portable URLs
  still work. The switch is not a traffic quota or a revocation mechanism.
- Restoring the old v0.5 rules closes new families and prevents current cleanup;
  it is not a compatible sharing rollback. Record and verify the selected
  web/rules pairing instead of treating either deployment alone as recovery.

Local fixtures and limits live in the [candidate evidence](../../working/v0_6_1_evidence/README.md).
The signed-in public-sharing round trip remains pending separately from
emulator and desktop-engine automation. Historical physical-device/touch,
human screen-reader/zoom, two-device private account/reset, and novice-feedback
deferrals remain in force.

## Developer-area publication

Version 0.6.3 uses the same package, domain and tag-based Pages artifact. No new
backend, schema, account permission, deployment target or credentials are needed.
`publish_reviews.mjs` validates curated records/media; `publish_spa_routes.mjs`
adds direct-entry HTML for developer sections and selected review IDs. Existing
`/lab/`, `/visuals/`, raw SVG/font/sprite and report JSON URLs stay available.

Before publication, run the public-boundary/browser/emulator checks documented
in [Testing](testing.md), verify frozen media/source parity and exercise direct
entry/reload/history and exported comparisons. After authorized deployment,
verify the exact deployed artifact and public developer routes as well as the
player regression. A standalone report export does not publish the web app or
replace the normal exact-source release gate. The implementation execution
record is local evidence; release records own publication facts.

The initial Dev site publication shipped in `v0.6.3`. Its
[release record](../../archive/v0_6_3_release.md)
retains the exact tag/CI/deployments, full served-file manifest, previous/current
ruleset pointers and production checks. Rules bytes and all nine configured
index fields were unchanged; no separate backend migration was needed.

## Rules-first rollout for replay library schema 2

The `v0.6.4` web build writes schema 2 to the existing private library path. The
release deployed additive rules at the exact passing source before pushing the
tag, since the tag starts Pages and Firestore deployments independently. The
manual workflow accepts `expected_sha` and checks it before authenticating. Both
deployments compare the stored source bytes before activation and read back the
live ruleset pointer after it. Keep the additive rules during web recovery, and
use a v2-compatible build for accounts that have written schema 2.
[0.6.4 release record](../../archive/v0_6_4_release.md)
