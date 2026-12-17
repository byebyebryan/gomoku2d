import { useEffect, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import type {
  AssetManifest,
  AssetSpriteAnimation,
  AssetSpriteZCase,
  AssetSpriteZLayer,
} from "../reports/asset_manifest";
import { COLOR, FRAME_SIZE } from "../board/constants";
import { multiplyTintRgbaPixels } from "../board/board_sprite_resolver";

// The same RGB multiplication as the board, never a luminance approximation.
export const spriteTints: Record<string, number> = {
  white: COLOR.STONE_WHITE,
  black: COLOR.STONE_BLACK,
  green: COLOR.WIN_MOVE,
  red: COLOR.FORBIDDEN,
  gray: COLOR.SUBTEXT,
  pink: COLOR.IMMINENT_THREAT,
  purple: COLOR.COUNTER_THREAT,
  teal: 0x5fc7c2,
};
const spriteUseNotes: Record<string, string> = {
  "marker-warning": "On the board, green marks a winning move, red an immediate threat, pink an imminent threat and purple a counter threat.",
  "marker-P": "In a replay, a green P marks a possible escape within the search limit. Bot lab shows the same P in teal.",
  "marker-F": "This F is on the source sheet. Replay shows forbidden replies with the caution sprite.",
  "marker-question": "This question mark is on the source sheet. Replay hides unknown proof markers.",
  hover: "The next-move marker takes the color of the side to play.",
};
const featuredBoardCases = new Set(["preferred-pointer-over-marker", "result-winning-line"]);
const sheets = new Map<string, Promise<HTMLImageElement>>();
function loadSheet(file: string) {
  let promise = sheets.get(file);
  if (!promise) {
    promise = new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => {
        sheets.delete(file);
        reject(new Error(`Unable to load ${file}`));
      };
      image.src = `${import.meta.env.BASE_URL}assets/${file}`;
    });
    sheets.set(file, promise);
  }
  return promise;
}
export function SpriteCanvas({
  layers,
  scale = 5,
  sequence,
  label,
}: {
  layers: AssetSpriteZLayer[];
  scale?: number;
  sequence?: string;
  label: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    [error, setError] = useState("");
  const identity = JSON.stringify(layers);
  useEffect(() => {
    let active = true;
    if (canvas.current) canvas.current.dataset.ready = "false";
    setError("");
    Promise.all(layers.map((layer) => loadSheet(layer.file)))
      .then((images) => {
        if (!active) return;
        const target = canvas.current,
          context = target?.getContext("2d");
        if (!target || !context) return;
        context.clearRect(0, 0, FRAME_SIZE, FRAME_SIZE);
        const scratch = document.createElement("canvas");
        scratch.width = scratch.height = FRAME_SIZE;
        const source = scratch.getContext("2d", { willReadFrequently: true });
        if (!source) return;
        layers.forEach((layer, index) => {
          const frame = layer.frame ?? layer.start ?? 0;
          source.clearRect(0, 0, FRAME_SIZE, FRAME_SIZE);
          source.drawImage(
            images[index],
            (frame % layer.cols) * FRAME_SIZE,
            Math.floor(frame / layer.cols) * FRAME_SIZE,
            FRAME_SIZE,
            FRAME_SIZE,
            0,
            0,
            FRAME_SIZE,
            FRAME_SIZE,
          );
          const pixels = source.getImageData(0, 0, FRAME_SIZE, FRAME_SIZE);
          pixels.data.set(
            multiplyTintRgbaPixels(
              pixels.data,
              spriteTints[layer.tint ?? "white"] ?? COLOR.STONE_WHITE,
            ),
          );
          source.putImageData(pixels, 0, 0);
          context.drawImage(scratch, 0, 0);
        });
        target.dataset.ready = "true";
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Sprite unavailable");
      });
    return () => {
      active = false;
    };
    // Identity tracks semantic layer values, not the caller's array identity.
  }, [identity]);
  return (
    <div
      className="asset-sprite-cell"
      style={{ width: FRAME_SIZE * scale, height: FRAME_SIZE * scale }}
    >
      <canvas
        ref={canvas}
        width={FRAME_SIZE}
        height={FRAME_SIZE}
        role="img"
        aria-label={label}
        data-frame={layers[0]?.frame ?? layers[0]?.start ?? 0}
      />
      {sequence && <span className="asset-sequence">{sequence}</span>}
      {error && <span role="alert">{error}</span>}
    </div>
  );
}
function BoardCase({ item }: { item: AssetSpriteZCase }) {
  return (
    <article>
      <SpriteCanvas
        layers={item.layers}
        sequence={item.sequence}
        label={`${item.title} layer preview`}
      />
      <h3>{item.title}</h3>
      <p className="dev-meta">{item.note}</p>
      <ol>
        {item.layers.map((layer) => <li key={layer.name}>{layer.name}</li>)}
      </ol>
    </article>
  );
}

export function SpriteInspector({ manifest }: { manifest: AssetManifest }) {
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const focusOnOpen = (state as { focusSprite?: boolean } | null)?.focusSprite === true;
  const animation =
    manifest.sprites.animations.find((item) => item.name === params.get("animation")) ??
    manifest.sprites.animations[0];
  const tint = Object.prototype.hasOwnProperty.call(spriteTints, params.get("tint") ?? "")
    ? params.get("tint")!
    : (animation.tint ?? "white");
  const [offset, setOffset] = useState(0),
    [playing, setPlaying] = useState(false),
    [reduced, setReduced] = useState(false),
    [visible, setVisible] = useState(true),
    [scale, setScale] = useState(10);
  const stage = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const focusSelectedAnimation = useRef(false);
  const key = animation.name;
  const animationGroups = new Map<string, AssetSpriteAnimation[]>();
  for (const item of manifest.sprites.animations) {
    const group = animationGroups.get(item.group) ?? [];
    group.push(item);
    animationGroups.set(item.group, group);
  }
  const groups = Array.from(animationGroups);
  useEffect(() => {
    setOffset(0);
    setPlaying(false);
    if (focusSelectedAnimation.current) {
      focusSelectedAnimation.current = false;
      heading.current?.focus();
    }
  }, [key]);
  useEffect(() => {
    if (focusOnOpen) heading.current?.focus();
  }, [focusOnOpen]);
  useEffect(() => {
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      setReduced(query.matches);
      if (query.matches) setPlaying(false);
    };
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    const update = () => {
      if (document.hidden) setPlaying(false);
    };
    document.addEventListener("visibilitychange", update);
    const observer = new IntersectionObserver((entries) =>
      setVisible(entries[0]?.isIntersecting ?? false),
    );
    if (stage.current) observer.observe(stage.current);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  useEffect(() => {
    if (!playing || reduced || !visible) return;
    const timer = setInterval(
      () => setOffset((n) => (n + 1) % (animation.end - animation.start + 1)),
      1000 / animation.fps,
    );
    return () => clearInterval(timer);
  }, [playing, reduced, visible, animation]);
  function update(values: Record<string, string>) {
    const next = new URLSearchParams(params);
    next.set("view", "sprites");
    for (const [k, v] of Object.entries(values)) next.set(k, v);
    setParams(next, { preventScrollReset: true });
  }
  function select(item: AssetSpriteAnimation) {
    update({ animation: item.name, tint: item.tint ?? "white" });
  }
  const frame = animation.start + (offset % (animation.end - animation.start + 1));
  return (
    <>
      <h2 ref={heading} tabIndex={-1}>{animation.role}</h2>
      <div className="asset-sprite-workbench">
        <div className="asset-sprite-stage" ref={stage}>
          <SpriteCanvas
            layers={[{ ...animation, z: "stone", frame, tint }]}
            scale={scale}
            label={`${animation.name} frame ${frame}, ${tint}`}
          />
        </div>
        <div>
          <label className="asset-field">
            Animation
            <select
              value={key}
              onChange={(event) =>
                select(manifest.sprites.animations.find((a) => a.name === event.target.value)!)
              }
            >
              {groups.map(([name, items]) => (
                <optgroup key={name} label={name}>
                  {items.map((item) => <option key={item.name}>{item.name}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
          <p className="dev-meta" id="asset-preview-tint-label">Preview tint</p>
          <div className="dev-tools" role="group" aria-labelledby="asset-preview-tint-label">
            {Object.keys(spriteTints).map((value) => (
              <button
                key={value}
                className="dev-tool"
                aria-pressed={tint === value}
                onClick={() => update({ tint: value })}
              >
                {value}
              </button>
            ))}
          </div>
          <div className="dev-tools">
            <button
              className="dev-tool"
              aria-pressed={playing}
              disabled={reduced}
              onClick={() => setPlaying(!playing)}
            >
              {playing ? "Pause animation" : "Play animation"}
            </button>
            <button
              className="dev-tool"
              onClick={() => {
                setPlaying(false);
                setOffset((n) => (n + 1) % (animation.end - animation.start + 1));
              }}
            >
              Next frame
            </button>
            <button
              className="dev-tool"
              onClick={() => {
                setPlaying(false);
                setOffset(0);
              }}
            >
              Reset frame
            </button>
            <label>
              Scale
              <select value={scale} onChange={(event) => setScale(Number(event.target.value))}>
                {[1, 2, 5, 10].map((value) => (
                  <option key={value} value={value}>
                    {value}×
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="dev-meta">
            Frame {frame} · {animation.start}–{animation.end} · {animation.fps} fps ·{" "}
            <a href={`${import.meta.env.BASE_URL}assets/${animation.file}`}>Source sheet</a>
          </p>
          {spriteUseNotes[key] && <p>{spriteUseNotes[key]}</p>}
          <p className="dev-meta">
            {reduced ? "Reduced motion is on. Step through the frames one at a time."
              : playing && visible ? "The preview loops. In a game, the sprite can pause between loops."
              : playing ? "The preview pauses while it’s offscreen."
              : "Choose Play animation to loop the preview, or Next frame to step through it."}
          </p>
          <p className="dev-meta">
            Each frame is 16 × 16 pixels. The tint changes the RGB values and preserves transparency.
          </p>
        </div>
      </div>
      <section className="dev-section">
        <h2>Board layering</h2>
        <p className="dev-readable dev-muted">
          These still frames show how the pointer, stones, move numbers and next-move marker
          overlap on the board.
        </p>
        <div className="asset-inventory">
          {manifest.sprites.z_cases.filter((item) => featuredBoardCases.has(item.name)).map((item) => (
            <BoardCase key={item.name} item={item} />
          ))}
        </div>
        <details className="dev-disclosure">
          <summary>More board examples</summary>
          <div className="asset-inventory">
            {manifest.sprites.z_cases.filter((item) => !featuredBoardCases.has(item.name)).map((item) => (
              <BoardCase key={item.name} item={item} />
            ))}
          </div>
        </details>
      </section>
      <section className="dev-section">
        <h2>Animation inventory</h2>
        <p className="dev-meta">
          Choose one of {manifest.sprites.animations.length} animations to inspect its frames.
        </p>
        {groups.map(([name, items]) => (
          <div key={name}>
            <h3>{name}</h3>
            <div className="asset-animation-list">
              {items.map((item) => (
                <button
                  className="dev-tool"
                  key={item.name}
                  aria-pressed={key === item.name}
                  onClick={() => {
                    if (item.name === key) heading.current?.focus();
                    else focusSelectedAnimation.current = true;
                    select(item);
                  }}
                >
                  {item.name}
                </button>
              ))}
            </div>
          </div>
        ))}
      </section>
      <section className="dev-section">
        <h2>Static poses</h2>
        <div className="asset-inventory">
          {manifest.sprites.static_poses.map((item) => (
            <article key={item.name}>
              <SpriteCanvas layers={[{ ...item, z: "stone" }]} label={item.name} />
              <h3>{item.name}</h3>
              <p className="dev-meta">
                {item.role} · frame {item.frame}
              </p>
            </article>
          ))}
        </div>
      </section>
      <details className="dev-disclosure">
        <summary>Seven original source sheets</summary>
        <div className="asset-inventory">
          {manifest.sprites.sheets.map((sheet) => (
            <article key={sheet.file}>
              <h3>{sheet.file.split("/").pop()}</h3>
              <a href={`${import.meta.env.BASE_URL}assets/${sheet.file}`}>
                <img
                  className="asset-source-sheet"
                  src={`${import.meta.env.BASE_URL}assets/${sheet.file}`}
                  alt={sheet.label}
                />
              </a>
              <p className="dev-meta">
                {sheet.cols} × {sheet.rows} frames · {sheet.label}
              </p>
            </article>
          ))}
        </div>
      </details>
    </>
  );
}
