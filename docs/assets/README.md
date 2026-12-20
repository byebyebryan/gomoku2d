# Current Media Assets

This folder holds release-facing media for the root README and related
project showcase surfaces. Captures have different source versions:

| Assets | Capture source and date |
|---|---|
| `readme-gameplay.gif`, `readme-analysis.gif` | Captured December 19, 2026 from a local guest build of `v0.8.0` using **Find White’s winning move** in the Guide. [Capture details](#gameplay-and-analysis) |
| `readme-sharing.gif`, `readme-public-profile.png`, `readme-replay-analysis.png` | Prepared `0.6.2`, October 24, 2026; clean application/version inputs at `bbc652f31fc4a211a85d1e60f61905617136f5a6`. Captured from the local emulator-enabled preview. This is candidate evidence, not production acceptance. |
| `readme-lab.gif`, `readme-visuals.gif`, public/source OG artwork | Prepared `0.5.5`, October 16, 2026; application/version inputs at `f300a30c7bda13738010637c700e67ec8aaa0670`. These unaffected assets were retained. |

OG images are 1200×630. The public profile shows the local 18-game Demo
Player fixture. The captures use the app’s content and styles with keyboard
focus cleared. The [0.6.2 candidate](../working/v0_6_2_candidate.md) records
hashes and acceptance limits for the sharing and profile assets. See the
[0.6.2 release](../archive/v0_6_2_release.md) for publication details. The
[0.5.5 preparation record](../archive/v0_5_5_release_preparation.md)
retains the original media history.
The October review keeps focused development screenshots in the
[October reconciliation archive](../archive/reconciliation_2026_10/README.md).

Tracked outputs:

- `readme-gameplay.gif`: a six-second loop opening the finished Guide example,
  branching at move 27, and playing the winning continuation.
- `readme-analysis.gif`: a six-second Replay Analysis loop for the same Guide
  example, stepping from move 28 back to move 25 and forward to move 27 with
  the verdict for each position and the timeline annotations visible.
- `readme-sharing.gif`: Guide example → finished replay → earlier move → Share.
- `readme-public-profile.png`: public player card, optional record and game list.
- `readme-lab.gif`: a lab report loop showing ranking, search telemetry, and a
  long-corridor analysis proof drill-down.
- `readme-visuals.gif`: a visual guide loop showing style, icon exports, and
  sprite previews.
- `readme-replay-analysis.png`: a still Replay Analysis frame.
- `gomoku-web/public/og.png` and `gomoku-web/assets/og_source.png`: social
  preview images combining a separate board-only replay-branch capture with the
  project title and tagline.

The OG artwork is also uploaded as the GitHub repository's social preview.
GitHub stores its own copy; refresh it in repository Settings → General →
Social preview when changing the artwork. See
[GitHub's upload instructions](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/customizing-your-repositorys-social-media-preview).

## Gameplay and analysis

The 0.8.0 clips use the same 28-move game as the
[original 0.7 captures](../working/v0_7_ui_evidence/README.md). Replay
Analysis shows **White can force a win** on moves 25–27 and **White wins**
on move 28. The gameplay clip starts a local game at move 27 and plays F11.

Build the [local preview](../reference/ops/release.md#local-preview) without
account configuration. With the preview on port 8001, run this command from
the repository root with Playwright Chromium and FFmpeg installed.

```sh
GOMOKU_MEDIA_CANDIDATE_URL=http://127.0.0.1:8001 \
  node docs/working/v0_7_ui_evidence/capture.mjs --readme-only
```

Use `--analysis-only` instead to update just the analysis GIF. Both modes wait
for the **4+3 combo** analysis and leave the archived comparison PNGs alone.
The captures use Chromium 156.0.8078.4 with English selected by the
`en-US` browser preference and reduced motion at 1440×1080 so
the full set of actions fits. FFmpeg 9.1 scales each loop to 960×720 at
5 fps for six seconds. The local game clock can vary between captures.

| 0.8.0 file | SHA-256 |
|---|---|
| `readme-gameplay.gif` | `f330087cc1d6275c96d62cc33d6e08f6c2c788051c5a28d272554a6c8a80eca7` |
| `readme-analysis.gif` | `35b0826da08d8f3ce6d2d7bc5fcca37798db50c166bbd642e302bd0a7a1d755a` |
| Local `gomoku_wasm_bg.wasm` | `e3d55f3405a205eff30f8e771a18ad826ba0aee2514cf71fe6735cb799fdbe4d` |

## Historical captures

The historical `media:readme` recipe writes both GIF paths. Use the recorded
0.5.5 checkout to recreate the historical Lab, Visuals, and social media.

```sh
cd gomoku-web
npm run build
npm run preview -- --host 127.0.0.1 --port 8014 --strictPort
```

Then, in a second shell:

```sh
cd gomoku-web
GOMOKU_MEDIA_BASE_URL=http://127.0.0.1:8014 npm run media:readme
```

Stop the preview with Ctrl-C after capture. Run `npm run build` again to copy
the updated public OG image into `dist/` before publishing.

The historical `media:sharing` encoder also writes `readme-analysis.gif`.
Use the recorded 0.6.2 checkout to recreate the sharing and profile captures.

For the historical sharing/profile capture, use an owned emulator-enabled
preview with a reviewed Demo Player fixture. The recipe reads that profile; it
does not seed or mutate it. The original capture used port 8013 and UID
`v061-demo-player`:

```sh
cd gomoku-web
GOMOKU_MEDIA_BASE_URL=http://127.0.0.1:8013 \
GOMOKU_MEDIA_PUBLIC_PROFILE_ID=v061-demo-player npm run media:sharing
```

The script requires loopback, an explicit UID, installed Playwright Chromium
and native FFmpeg. When Chromium runs in a container without FFmpeg, pass
`GOMOKU_MEDIA_FRAMES_ONLY=1` to the capture stage, then run
`node scripts/encode_sharing_media.mjs` on the host against the same frame
directory. Both stages honor `GOMOKU_MEDIA_TMP_DIR`. The default is ignored
`gomoku-web/test-results/v062-completion/media/`, including `capture.json`.
The original recipe's scratch files remain under `/tmp/gomoku2d-readme-media`.

Only commit the polished outputs referenced by public docs. Review the images,
GIF duration and capture metadata before replacing their provenance above.
