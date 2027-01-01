import { lazy } from "react";
import { matchRoutes } from "react-router-dom";

export const publicPlayerPath = "/player";

async function load() {
  // Catalog rows already need the decoder. Starting it here avoids waiting for
  // the route and catalog modules in sequence before discovering its Wasm.
  const [route] = await Promise.all([
    import("../routes/PublicPlayerRoute"),
    import("../replay/portable_replay_codec"),
  ]);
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
