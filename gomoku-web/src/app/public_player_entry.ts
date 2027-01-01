import { lazy } from "react";
import { matchRoutes } from "react-router-dom";

export const publicPlayerPath = "/player";

async function load() {
  // Start discovery of the decoder's Wasm alongside the route. The catalog
  // imports the decoder itself, so only the route needs to gate rendering.
  // A stalled or failed preload wrapper must not block a working route.
  const screen = import("../routes/PublicPlayerRoute");
  void import("../replay/portable_replay_codec").catch(() => {});
  const route = await screen;
  return { default: route.PublicPlayerRoute };
}

let initial: ReturnType<typeof load> | undefined;

// A direct visit can load the route alongside the shell. Only the mounted
// route reads player data, so retries and navigation always use fresh reads.
export function preparePublicPlayer(pathname: string, basename?: string) {
  if (!matchRoutes([{ path: publicPlayerPath }], { pathname }, basename)) return;
  initial ??= load();
  // React will surface the original rejection in PageRecovery when it mounts.
  void initial.catch(() => {});
}

export const PublicPlayerRoute = lazy(() => initial ?? load());
