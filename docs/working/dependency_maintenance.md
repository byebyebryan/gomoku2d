# Dependency Maintenance Notes

Owner: manual maintenance passes. Recheck these notes when updating Firebase
or preparing a release. Last reviewed 2027-01-01 for the 0.9.1 website update.

## 0.9.1 website update

- Refreshed ten development-only lockfile entries within their existing
  parent ranges. The package manifest, Firebase CLI, Playwright and
  runtime dependencies stayed fixed. A clean install passed `npm ls --all`,
  type checking, 710 unit tests, 50 tool checks and 51 rules tests. The
  production build matched all 620 files from before the lockfile change.
  The [final update](../archive/v0_9_1_update.md) added a recovery
  regression test and passed all 711 unit tests. The browser suite also
  covers repeated taps during a slow replay download.
- `npm audit --omit=dev` reported zero findings. The full audit went from
  12 entries (one critical, four high, six moderate and one low) to six
  (one high and five moderate). These counts include affected parents.
  Firebase CLI and node-gyp both request tar 7.x. The high finding
  remains on 7.5.24. Recheck when both accept a patched release.
  The remaining moderate entries involve the Firebase CLI, Pub/Sub,
  OpenTelemetry, glob and minimatch. The audit suggests an older CLI
  for this group. Keep the tested CLI while checking upstream ranges.
- `cargo audit` reported zero vulnerabilities and four yanked versions
  in the unchanged Rust lockfile. Recheck pin-project-lite 0.2.18 and
  serde, serde_core and serde_derive 1.0.229 during Rust maintenance,
  then rebuild and test the Wasm package with that lockfile.

## 0.7 Maintenance Pass

- The npm lock updates React Router to 7.18.6, Zustand to 5.1.0, Vite to 8.3.8,
  the Vite React plugin to 6.3.0, Rollup to 4.68.8, axe-core to 4.14.1,
  and Firebase CLI to 15.37.0. Node type declarations now follow the Node 24
  lane in `.nvmrc`.
- Playwright stays on the 1.64 patch line and the cloud container follows the
  installed version. Firefox 159 from Playwright 1.65.1 crashed in the C11,
  C15, and C18 cloud accessibility checks and failed the C17 scroll check.
  C11 reproduced with either axe-core version. Recheck those cases before
  lifting the Playwright range. [Playwright 1.65.1 release](https://github.com/microsoft/playwright/releases/tag/v1.65.1)
- The Cargo lock advances compatible crate versions, including wasm-bindgen
  0.2.130 and clap 4.6.9. Rebuild the generated `gomoku-wasm` package before
  a clean npm install. CI and Pages use the same checksummed wasm-pack 0.15.1
  binary and build against the Cargo lock. The Wasm crate drops its unused
  direct `js-sys` dependency.
- Production npm and Rust audits report zero findings. The full npm audit
  falls from 15 to 13 moderate development entries after the Firebase CLI
  update clears the Hono findings. The remaining entries include parent
  packages in the Firebase CLI tree. Pub/Sub still selects OpenTelemetry 1.x,
  and the CLI's glob 10.x range stays below the audit's patched range. Upgrade
  those chains when the CLI supports compatible fixes. The audit suggests a
  downgrade to Firebase CLI 13.11.2 for several entries.
  [Firebase CLI release notes](https://github.com/firebase/firebase-tools/releases/tag/v15.37.0)

## 0.6.4 Release Audit

The 0.6.4 lock refresh updates `re2js` to 2.10.0. Production npm and Rust
audits are clean at the release source. The full npm audit reports 15 moderate
development-only entries, including parent packages in the Firebase CLI tree.
The release retains the existing CLI version after reviewing the affected
paths and the audit's proposed downgrade. Earlier audit sections retain their
dated scope. [0.6.4 release evidence](../archive/v0_6_4_release_evidence.json)

## Overrides

- `@firebase/firestore` resolves `@grpc/grpc-js` to `^1.14.6` instead of its
  upstream `~1.9.0` range. This keeps the existing 1.x API while including the
  fixes for [GHSA-m9gg-hp2v-232j](https://github.com/advisories/GHSA-m9gg-hp2v-232j)
  and [GHSA-f596-whhp-79r4](https://github.com/advisories/GHSA-f596-whhp-79r4).
  Remove the override when Firestore's own range resolves a patched version.
- The existing `uuid` override keeps the Firebase CLI's transitive `gaxios`
  dependency on the 14.x line. Recheck it when updating the CLI.

The web build uses native top-level await with its existing `esnext` target
and ES workers. The redundant `vite-plugin-top-level-await` dependency and its
plugin-specific override have been removed.

## Firebase CLI Audit Limits

The retained exception in the `firebase-tools` 15.34.0 development tree is the
OpenTelemetry issue below. The 0.6.3 readiness audit adds other actionable dev
findings in its later section. These packages are outside the production tree.

| Chain | Finding | Follow-up |
|---|---|---|
| `firebase-tools` → `@google-cloud/pubsub` 5.3.1 → `@opentelemetry/core` 1.30.1 | [GHSA-8988-4f7v-96qf](https://github.com/advisories/GHSA-8988-4f7v-96qf): unbounded baggage allocation. The fix starts at 2.8.0, outside Pub/Sub's 1.x range. | Prefer a Firebase CLI update that adopts patched Pub/Sub; review a major migration separately if needed. |

The October 23 full npm audit reports three moderate affected package entries
from this issue, including parent packages. It no longer reports the `braces`
finding listed in the 0.5.5 audit; dependency resolutions did not change during
0.6.1 packaging. The production npm audit
is a separate required gate. Local rules checks use the Firestore emulator;
passing them does not establish acceptance of other Firebase CLI features.

## Deferred Major Updates

Firebase 13 and rules-unit-testing 6 need a coordinated cloud qualification.
Vitest 5, jsdom 31, jest-dom 8, and TypeScript 7 remain separate tooling
migrations. Confirm peer dependencies and run the relevant unit and browser
lanes for each migration.

## 0.5.5 Release Audit

Fresh `npm audit --omit=dev --json` and `cargo audit --json` checks passed on
October 16 with zero production npm vulnerabilities, zero Rust vulnerabilities,
and no Rust informational warnings. Cargo used advisory database revision
`f28da8c5d386e507fac79153655184056a20c054` (1,329 advisories). The full npm audit
reported five development-only affected entries from the two Firebase CLI
issues recorded at that checkpoint. The release version bump changes no
dependency ranges or resolved package versions.

## 0.6.1 Release Audit

Fresh `npm audit --omit=dev --json` and `cargo audit --json` checks passed on
October 23 with zero production npm vulnerabilities, zero Rust vulnerabilities,
and no Rust informational warnings. Cargo used advisory database revision
`84d943a6deeb8cc6c6f632531aaf4f1c62275239` (1,351 advisories). The full npm audit
reports only the three moderate development-only entries described above.
The 0.6.1 version bump changes no dependency ranges or resolved versions.
Raw reports are retained under ignored
`gomoku-bot-lab/outputs/release-prep/0.6.1/`.

## 0.6.3 Readiness Audit — Resolved by the Fix Checkpoint

At `98d60f5`, fresh production npm and Rust audits pass with zero findings or
Rust warnings. The full npm audit reports five development-only affected package
entries (one high, four moderate), adding the following to the previously
recorded OpenTelemetry/Firebase CLI exception:

| Locked dependency | Finding and compatible patched line |
|---|---|
| `body-parser` 1.20.8 and nested 2.3.0 | [Compressed-body DoS](https://github.com/advisories/GHSA-27r3-jxmh-p828), high; patched in 1.20.9 and 2.4.0. |
| `fast-uri` 3.1.8 | [Scheme decoding](https://github.com/advisories/GHSA-w74x-v6f9-j3xg) and related URI-normalization advisories; the affected 3.x line is patched in 3.1.9. |

Both packages are development dependencies; the dependency lock is unchanged
from 0.6.2. Apply a narrow compatible resolution refresh and validate the affected
tooling before closing this follow-up. Do not use the audit's suggested major
Firebase CLI downgrade to dispose of the retained OpenTelemetry issue.
No dependencies were installed or updated in this review. The
[release-readiness review](v0_6_3_release_review.md) owns the findings and raw
evidence pointers.

### Corrective audit at `e34129f`

The lock refresh changes exactly three development resolution entries:
body-parser 1.20.8 → 1.20.9, nested body-parser 2.3.0 → 2.4.0, and fast-uri
3.1.8 → 3.1.9. The nested package's dependency ranges also update within already
satisfied resolutions. No root dependency range, unrelated tool version,
production dependency or package release version changes.

A fresh locked install and `npm ls --all` pass; the generated Wasm package's
seven file hashes remain unchanged. The production npm audit reports zero
findings, and the full audit retains only the known three moderate entries.
Cargo audit reports zero vulnerabilities/warnings with database revision
`99670cfc0bc574433034b75876a4b791ccaa2efb`. Validation and installation/tool
qualifications are retained in the release-fix receipt.
