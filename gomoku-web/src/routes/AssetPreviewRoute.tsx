import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useDocumentTitle } from "../app/useDocumentTitle";
import { loadAssetManifest, type AssetManifest } from "../reports/asset_manifest";
import { IconInspector } from "../developer/IconInspector";
import { SpriteInspector } from "../developer/SpriteInspector";
import "../developer/assets.css";

export function AssetPreviewRoute() {
  const [params] = useSearchParams(),
    selected = params.get("view"),
    view = selected === "icons" || selected === "sprites" ? selected : "style";
  const title = view === "icons" ? "Icons" : view === "sprites" ? "Sprites" : "How the board is drawn";
  useDocumentTitle(view === "style" ? "Visual design" : `${title} | Visual design`);
  const needsManifest = view !== "icons";
  const [manifest, setManifest] = useState<AssetManifest | null>(null),
    [error, setError] = useState("");
  useEffect(() => {
    if (!needsManifest || manifest) return;

    let active = true;
    setError("");
    loadAssetManifest()
      .then((value) => {
        if (active) setManifest(value);
      })
      .catch(() => {
        if (active) setError("We couldn’t load the design files. Reload to try again.");
      });
    return () => {
      active = false;
    };
  }, [manifest, needsManifest]);
  return (
    <>
      <header className="dev-heading">
        <p className="dev-eyebrow">Visual design</p>
        <h1>{title}</h1>
        <p className="dev-lead">
          {view === "icons" ? "Compare the shapes behind the game controls."
            : view === "sprites" ? "Step through the frames behind stones, hints and replay markers."
            : "See how color, type and spacing distinguish stones, hints and controls."}
        </p>
      </header>
      <nav className="dev-views" aria-label="Asset views">
        {["style", "icons", "sprites"].map((id) => (
          <Link
            key={id}
            to={`/visuals/?view=${id}`}
            aria-current={view === id ? "page" : undefined}
          >
            {id}
          </Link>
        ))}
      </nav>
      {view === "icons" ? (
        <IconInspector />
      ) : error ? (
        <section>
          <h2>Assets unavailable</h2>
          <p>{error}</p>
          <button className="dev-tool" onClick={() => window.location.reload()}>
            Reload
          </button>
        </section>
      ) : !manifest ? (
        <p aria-busy="true">Loading assets…</p>
      ) : view === "sprites" ? (
        <SpriteInspector manifest={manifest} />
      ) : (
        <StyleReference manifest={manifest} />
      )}
    </>
  );
}
function StyleReference({ manifest }: { manifest: AssetManifest }) {
  const [tokens, setTokens] = useState<Record<string, string>>({});
  useEffect(() => {
    const css = getComputedStyle(document.documentElement);
    setTokens(
      Object.fromEntries(
        manifest.guide.palette.flatMap((g) =>
          g.tokens.map((t) => [t.name, css.getPropertyValue(t.name).trim()]),
        ),
      ),
    );
  }, [manifest]);
  return (
    <>
      <section>
        <h2>Reading a replay</h2>
        <div className="asset-replay-example">
          <figure>
            <img
              src={`${import.meta.env.BASE_URL}reviews/core-screens-062/replay-desktop.png`}
              width={1280}
              height={900}
              alt="Replay board with played stones and a dark next-move marker beside them."
            />
            <figcaption className="dev-meta">Replay, move 4 of 9 · v0.6.2</figcaption>
          </figure>
          <div className="dev-readable">
            <p>
              The large stones are already on the board. The small marker to their right
              shows where the next stone goes. The green Play button advances the replay.
            </p>
            <p>
              <Link to="/visuals/?view=sprites&animation=hover&tint=black" state={{ focusSprite: true }}>
                Inspect the next-move marker
              </Link>
            </p>
            <p><Link to="/dev/reviews/core-screens-062/?pair=replay">View the v0.6.2 replay reference</Link></p>
          </div>
        </div>
      </section>
      <section>
        <h2>Colors and their roles</h2>
        <p className="dev-muted dev-readable">
          Each swatch shows the CSS variable, its current value and where the game uses it.
        </p>
        {manifest.guide.palette.map((group) => (
          <div className="asset-palette-group" key={group.title}>
            <h3>{group.title}</h3>
            <div className="asset-palette">
              {group.tokens.map((token) => (
                <div className="asset-swatch" key={token.name}>
                  <span style={{ background: `var(${token.name})` }} />
                  <div>
                    {token.label}
                    <code>
                      {token.name} · {tokens[token.name] ?? "…"}
                    </code>
                    <small>{token.role}</small>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </section>
      <section className="dev-section">
        <h2>Buttons and states</h2>
        <p className="dev-muted">
          Hover, press or use Tab to see how the game’s buttons respond.
        </p>
        <div className="asset-controls">
          {["Primary", "Secondary", "Neutral", "Danger", "Accent"].map((role) => (
            <button key={role} className={`uiAction uiAction${role}`}>
              {role}
            </button>
          ))}
          <button className="uiAction uiActionNeutral" disabled>
            Disabled
          </button>
        </div>
      </section>
      <section className="dev-section">
        <h2>Type for labels and moves</h2>
        <div className="asset-inventory">
          {manifest.guide.font_roles.map((font) => (
            <article key={font.file}>
              <h3>{font.role}</h3>
              {font.role === "Sequence" ? (
                <dl className="asset-number-specimens">
                  <div>
                    <dt className="dev-meta">1–2 digits</dt>
                    <dd style={{ fontFamily: font.family }}>7 42</dd>
                  </div>
                  <div>
                    <dt className="dev-meta">3 digits</dt>
                    <dd style={{ fontFamily: "var(--font-display)" }}>102</dd>
                  </div>
                </dl>
              ) : (
                <p lang={font.lang} style={{ fontFamily: font.family }}>{font.sample}</p>
              )}
              <p className="dev-meta">{font.note}</p>
              <a href={`${import.meta.env.BASE_URL}assets/${font.file}`}>
                {font.file.split("/").pop()}
              </a>
            </article>
          ))}
        </div>
        <p className="dev-meta">
          <a href={`${import.meta.env.BASE_URL}assets/fonts/LICENSE.txt`}>PixelOperator license</a>
          {" · "}
          <a href={`${import.meta.env.BASE_URL}assets/fonts/GomokuHan-OFL.txt`}>Gomoku Han and Picker licenses</a>
        </p>
      </section>
      <section className="dev-section">
        <h2>Design choices</h2>
        <div className="asset-inventory">
          {manifest.guide.principles.map((item) => (
            <article key={item.title}>
              <h3>{item.title}</h3>
              <p className="dev-muted">{item.description}</p>
            </article>
          ))}
        </div>
        <p>
          <Link to="/dev/reviews/core-screens-062/">
            See the v0.6.2 screen reference
          </Link>
        </p>
      </section>
      <details className="dev-disclosure">
        <summary>Source files</summary>
        <div className="dev-readable">
          <p>
            The colors come from this build’s CSS. Follow the icon and sprite links to the
            original files. The icon set includes some shapes the game doesn’t currently use.
          </p>
          <a href={`${import.meta.env.BASE_URL}assets/asset_manifest.json`}>Asset manifest</a>
        </div>
      </details>
    </>
  );
}
