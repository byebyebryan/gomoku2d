# Hong Kong static preview

These tools reproduce the historical comparison on two test sites.
The [production frontend](../edge/README.md) uses Cloudflare. The
[pilot notes](../../docs/working/v0_9_mainland_access_pilot.md) record the
decision to end the Tencent hosting trial for Gomoku2D. No preview
publication or Hong Kong infrastructure is required for a game release.

| Site | Hong Kong directly | Routing experiment |
|---|---|---|
| Gomoku2D | [Play as a guest](https://gomoku2d-hk.byebyebryan.com/) | [Test play](https://gomoku2d-test.byebyebryan.com/) |
| 榆浦 | [Read](https://yupu-hk.byebyebryan.com/) | [Test reading](https://yupu-test.byebyebryan.com/) |

Each origin has its own browser storage. Both previews accept reads, block
indexing and limit the page to same-origin connections. Use guest games,
shared replays and reading. Sign-in, cloud saves, analytics and guestbook
submissions are outside this test.

## Publish or roll back

Run the commands from this repository root with Python 3.10+ on Linux.
Replace the example SSH alias with an existing, trusted operator connection.
The SSH option checks the known host key, uses batch mode and calls the
publisher through noninteractive sudo. It does not create keys or grant
access. Use a trusted console adapter with `--runner /path/to/adapter`
instead if one is already configured. It receives the remote command as
individual arguments and must return the one JSON receipt on stdout.

```sh
tool=scripts/hk-preview/ship.py
python3 -IB "$tool" --ssh hk-preview status gomoku2d
python3 -IB "$tool" --ssh hk-preview publish gomoku2d . --version 0.8.2
python3 -IB "$tool" --ssh hk-preview publish yupu ../yupu
```

The Tencent console works without setting up SSH. Use `--print-command`
in place of a transport to print the remote command. Run the printed
status command on the intended machine first. Supply its full `active`
digest as `--expect` when printing a publish or rollback command.

```sh
python3 -IB "$tool" --print-command status yupu
python3 -IB "$tool" --print-command publish yupu ../yupu --expect "$active"
```

Both publish paths resolve the local committed revision, defaulting to
`HEAD`. Use `--revision` to pin another commit. Uncommitted changes are
excluded. The game needs its matching archived release manifest and the
same bytes on Pages. 榆浦 uses the tracked `docs/` tree from its public
GitHub archive. The host checks the complete tree digest before switching.
A changed source, a stale active digest, a linked file or an incomplete
download aborts publication. Check the receipt and a public browser visit.

Keep the returned `previous` and `active` values. To reverse a release,
pass the full digests from that same receipt, for the same site.

```sh
python3 -IB "$tool" --ssh hk-preview rollback yupu --target "$previous" --expect "$active"
```

The host serializes releases per site, stages on the same filesystem and
atomically replaces the `current` symlink. It checks HTTPS through loopback
with the public hostname and certificate validation. A failed activation
probe restores the preceding pointer. A transport timeout can occur after
activation. Check status before retrying. Old directories are kept for
rollback. Only remove an obsolete snapshot after checking the current link
and preserving at least one known-good rollback.

## Host layout

The Ubuntu host runs the packaged Caddy systemd service as `caddy`.
Only TCP 80 and 443 are needed for the sites. Preserve the operator's
management access. The Caddy admin endpoint binds to loopback. Caddy
manages public certificates automatically. Keep its systemd data directory
persistent. BBR is a host-wide TCP setting and is independent of the
publication scripts.

- Install `mirror.py` and [`asset_tree.py`](../edge/asset_tree.py) together
  in `/usr/local/lib/web-preview/`. Keep both files and the directory
  root-owned and read-only to the publisher. Keep the publisher account
  `mirrorpub` separate from Caddy, without a login shell.
- Use a root-owned `/srv/web-preview`. Create the two site directories
  `gomoku2d` and `yupu` under it, writable by the publisher and readable by
  Caddy. Keep credentials, backups and logs outside the web roots.
- Only on a new, empty host, obtain the local plan with
  `python3 -IB scripts/hk-preview/mirror.py plan gomoku2d . --version 0.8.2`
  or `python3 -IB scripts/hk-preview/mirror.py plan yupu ../yupu`.
  Run the installed helper as the publisher with `publish`, the site,
  matching `--commit` and `--target`, the game version if applicable, and
  `--expect empty --bootstrap`. This initial step has no TLS check.
- Validate the supplied Caddyfile, confirm both direct names resolve to
  the intended host, then enable the service. Check both status receipts,
  public HTTPS, HTTP redirects, a direct game link and a book chapter.
  Never bootstrap over a running site.

## Serve one independent build

The two test names also support a release that never fetches the public
sites at request time. This is the current `edge` experiment. Build a
private upload package outside both worktrees.

```sh
out=$(mktemp -d)
python3 -IB scripts/hk-preview/bundle.py --version 0.8.2 --book-repo ../yupu --out "$out/release"
```

Add `--game-dir /path/to/pages-artifact` to work from a local artifact.
The default downloads the game from Pages and verifies the archived
manifest. The book checkout must match its committed `docs/` tree.
The output contains one module, two release pins, upload metadata and
deduplicated public objects. Only these objects are web content.
Never point a static server at the entire package.

Use the [Workers direct upload API](https://developers.cloudflare.com/workers/static-assets/direct-upload/)
for the existing preview script. Check its name, both attached domains
and latest deployment first. Stop if another release has intervened.

1. Send `manifest.json` under the `manifest` field to the asset session
   endpoint. Each public path has a site prefix. Do not rewrite the
   object identifiers. The built module uses them to look up byte lengths
   for Range responses when the binding omits Content-Length.
2. For each returned bucket, send the matching base64-encoded files from
   `objects/` as multipart fields keyed by the requested IDs. Use the
   media type from `objects.json`. Authenticate just these uploads with
   the temporary asset token. An empty bucket list skips this step.
3. In memory, set `assets.jwt` in the generated `metadata.json` to the
   completion token. Deploy that metadata with the generated `worker.mjs`.
   Keep `run_worker_first` enabled so the host checks, read restrictions
   and indexing policy apply to every path. Never save tokens in the
   package or in source control.
4. Check `X-Preview-Origin: edge`, both home pages, a directory link,
   a 404, a rejected write and a 206 range response for the PDF and
   Wasm. Check the guest library and reading position. Keep the
   previous Worker version with its matching assets available for rollback.
   A Hong Kong release and an edge release are independent operations.

For a Worker rollback, select the previously verified version at 100%
on the two test names. Verify the latest deployment and its referenced
version's bindings. The script settings can still show the last upload.
Check actual responses from Shanghai and the US. Re-select the original
version when the rehearsal ends. This does not change production DNS.

## Routing rehearsal

The Worker accepts only the two test hostnames in `route.mjs`. It reads
the provider's country, strips incoming cookies, authorization and query
strings from origin requests, and keeps redirects on the preview hostname.
It reports the source and decision as `X-Preview-Origin` and `X-Preview-Route`.
Keep the HTTPS fetch compatibility flag. Removing it on this zone produced
unexpected redirects.

To repeat the original Pages comparison without an assets binding, use
`route.mjs` as the module `worker.mjs` and the checked-in
`worker-metadata.json` as metadata. Use only the existing preview
script and its two test custom domains. Never attach this code unchanged
to the production names. Its Pages targets are the production names, and
the default GitHub project URLs redirect back to them.

With `MODE=geo`, CN requests go to Hong Kong. The other requests and
Hong Kong transport or HTTP 5xx failures go to the bound build when
present, otherwise to Pages. A missing file remains a 404.
`MODE=pages` sends everyone to Pages. `MODE=edge` requires the
verified bundle and serves it to everyone. Check both sites until
their routes agree over successive reads. A script change can reach
different requests at different times. Deploy byte-identical versions
before switching, and test fresh and returning browser sessions.

## Checks and retirement

```sh
python3 -IB scripts/hk-preview/test_mirror.py
node --test scripts/hk-preview/route.test.mjs
```

Before retiring the prepaid host, switch off Hong Kong routing, verify
both preview sites, then remove the two direct A records before releasing
the address. Remove the two test custom domains and their Worker if the
test ends. Leave production DNS and the two repositories' Pages settings
alone. Check renewal separately for each prepaid service.
