import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useStore } from "zustand";

import { useDocumentTitle } from "../app/useDocumentTitle";
import {
  BOT_DEPTHS,
  BOT_PRESET_IDS,
  BOT_WIDTHS,
  customConfigForBot,
  isBotWidthAllowed,
  botConfigSummary,
  botLabel,
  botPlayerName,
  type BotConfig,
} from "../core/bot_config";
import {
  localMatchSessionStore,
  startLocalMatchWithSavedSetup,
} from "../game/local_match_session";
import { localProfileStore } from "../profile/local_profile_store";
import {
  type EvidenceHintMode,
  type ImmediateHintMode,
  type ImminentHintMode,
} from "../profile/profile_settings";
import { variantLabel } from "../replay/local_replay";
import { Icon } from "../ui/Icon";
import { confirmLocalMatchReplacement } from "./confirm_local_match_replacement";

import styles from "./SettingsRoute.module.css";

const COMPACT_SETTINGS_QUERY = "(max-width: 760px)";
const MOBILE_TOUCH_QUERY =
  "(max-width: 720px) and (orientation: portrait) and (hover: none) and (pointer: coarse)";

function setupSummary(config: BotConfig): string {
  return botConfigSummary(config);
}

function settingsEqual(left: BotConfig, right: BotConfig): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

type HintOption<TMode extends string> = { label: string; name?: string; value: TMode };

function HintModeRow<TMode extends string>({
  hint,
  label,
  onSelect,
  options,
  selected,
}: {
  hint: string;
  label: string;
  onSelect: (value: TMode) => void;
  options: HintOption<TMode>[];
  selected: TMode;
}) {
  return (
    <div className={styles.labRow}>
      <div className={styles.labCopy}>
        <p className={styles.labLabel}>{label}</p>
        <p className={styles.labHint}>{hint}</p>
      </div>
      <div
        aria-label={`${label} hints`}
        className={options.length === 2 ? styles.segmentGrid : styles.hintOptions}
        role="group"
      >
        {options.map((option) => (
          <button
            aria-label={option.name}
            aria-pressed={selected === option.value}
            className={selected === option.value ? "uiSegment uiSegmentActive" : "uiSegment"}
            key={option.value}
            onClick={() => onSelect(option.value)}
            type="button"
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const IMMEDIATE_HINT_OPTIONS: HintOption<ImmediateHintMode>[] = [
  { label: "Off", value: "off" },
  { label: "Win", value: "win" },
  { label: "+ Block", name: "Win + Block", value: "win_threat" },
];

const IMMINENT_HINT_OPTIONS: HintOption<ImminentHintMode>[] = [
  { label: "Off", value: "off" },
  { label: "Threat", value: "threat" },
  { label: "+ Counter", name: "Threat + Counter threat", value: "threat_counter" },
];

const EVIDENCE_HINT_OPTIONS: HintOption<EvidenceHintMode>[] = [
  { label: "Off", value: "off" },
  { label: "On", value: "on" },
];

const PRESET_DESCRIPTION = {
  easy: "Searches one move ahead.",
  normal: "Searches three moves ahead with pattern scoring.",
  hard: "Searches seven moves ahead. May take longer.",
};

export function SettingsRoute() {
  useDocumentTitle("Settings");

  const navigate = useNavigate();
  const [compactSettingsLayout, setCompactSettingsLayout] = useState(false);
  const [showTouchControls, setShowTouchControls] = useState(false);
  const settings = useStore(localProfileStore, (state) => state.settings);
  const [advancedOpen, setAdvancedOpen] = useState(() => settings.botConfig.mode === "custom");
  const matchStore = useStore(localMatchSessionStore, (state) => state.matchStore);
  const activeMatch = matchStore?.getState() ?? null;
  const playLabel = activeMatch ? "Back to game" : "Play";
  const custom = customConfigForBot(settings.botConfig);
  const currentBotLabel = botPlayerName(settings.botConfig);
  const currentVariantLabel = variantLabel(settings.gameConfig.ruleset);
  const activeSetupDiffers = Boolean(
    activeMatch
      && (
        activeMatch.currentVariant !== settings.gameConfig.ruleset
        || !settingsEqual(activeMatch.currentBotConfig, settings.botConfig)
      ),
  );

  useEffect(() => {
    localProfileStore.getState().ensureLocalProfile();
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return undefined;
    }

    const compactQuery = window.matchMedia(COMPACT_SETTINGS_QUERY);
    const mediaQuery = window.matchMedia(MOBILE_TOUCH_QUERY);
    const syncCompact = () => setCompactSettingsLayout(compactQuery.matches);
    const syncTouch = () => setShowTouchControls(mediaQuery.matches);

    syncCompact();
    syncTouch();
    compactQuery.addEventListener("change", syncCompact);
    mediaQuery.addEventListener("change", syncTouch);
    return () => {
      compactQuery.removeEventListener("change", syncCompact);
      mediaQuery.removeEventListener("change", syncTouch);
    };
  }, []);

  const updateSetup = (patch: Partial<typeof settings>) => {
    localProfileStore.getState().updateSettings(patch);
  };

  const updateBot = (botConfig: BotConfig) => {
    updateSetup({ botConfig });
  };

  const updateCustomBot = (patch: Partial<Omit<ReturnType<typeof customConfigForBot>, "mode" | "version">>) => {
    updateBot({
      ...custom,
      ...patch,
      mode: "custom",
      version: 1,
    });
  };
  const updateGameRuleset = (ruleset: typeof settings.gameConfig.ruleset) => {
    updateSetup({ gameConfig: { ...settings.gameConfig, ruleset } });
  };
  const updateBoardHints = (boardHints: Partial<typeof settings.boardHints>) => {
    updateSetup({ boardHints: { ...settings.boardHints, ...boardHints } });
  };
  const showCurrentSummary = !compactSettingsLayout;
  const showSummaryPanel = showCurrentSummary || activeSetupDiffers;

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerCopy}>
          <p className="uiPageEyebrow">Play setup</p>
          <h1 className={styles.title}>Settings</h1>
        </div>
        <div className={styles.headerActions}>
          <Link aria-label={playLabel} className="uiAction uiActionPrimary" to="/match/local">
            <Icon className="uiIconDesktop" name="play" />
            <span className="uiActionLabel">{playLabel}</span>
          </Link>
          <Link aria-label="Profile" className="uiAction uiActionSecondary" to="/profile">
            <Icon className="uiIconDesktop" name="profile" />
            <span className="uiActionLabel">Profile</span>
          </Link>
          <Link aria-label="Home" className="uiAction uiActionNeutral" to="/">
            <Icon className="uiIconDesktop" name="home" />
            <span className="uiActionLabel">Home</span>
          </Link>
        </div>
      </header>

      <section className={styles.layout}>
        {showSummaryPanel ? (
          <aside className={styles.summaryPanel}>
            {showCurrentSummary ? (
              <div className={styles.summaryCurrent}>
                <p className="uiSectionLabel">{activeSetupDiffers ? "Next game" : "Game settings"}</p>
                <div className={styles.summaryStack} aria-label={`${currentVariantLabel} ${currentBotLabel}`} role="group">
                  <section className={styles.summaryGroup}>
                    <p className={styles.summaryKicker}>Game</p>
                    <h2 className={styles.summaryTitle}>{currentVariantLabel}</h2>
                  </section>
                  <section className={styles.summaryGroup}>
                    <p className={styles.summaryKicker}>Bot</p>
                    <h2 className={styles.summaryTitle}>{currentBotLabel}</h2>
                    <p className={styles.summaryText}>{setupSummary(settings.botConfig)}</p>
                  </section>
                </div>
              </div>
            ) : null}

            {activeSetupDiffers ? (
              <div className={styles.applyPanel}>
                <p className={styles.applyTitle}>Changes for the next game</p>
                <p className={styles.applyText}>
                  The current game keeps its rules and bot. Start a new game to use these settings.
                </p>
                <div className={styles.applyActions}>
                  <Link className="uiAction uiActionPrimary" to="/match/local">
                    <span className="uiActionLabel">{playLabel}</span>
                  </Link>
                  <button
                    className="uiAction uiActionAccent"
                    onClick={() => {
                      if (!confirmLocalMatchReplacement()) return;
                      startLocalMatchWithSavedSetup();
                      navigate("/match/local");
                    }}
                    type="button"
                  >
                    <span className="uiActionLabel">New game</span>
                  </button>
                </div>
              </div>
            ) : null}
          </aside>
        ) : null}

        <section className={styles.controlsPanel}>
          <section className={styles.controlSection}>
            <div className={styles.sectionHeader}>
              <p className="uiSectionLabel">Game</p>
            </div>
            <div className={styles.labRow}>
              <div className={styles.labCopy}>
                <p className={styles.labLabel}>Rule</p>
                <p className={styles.labHint}>{activeMatch?.moves.length ? "Applies to your next game." : "Choose how to win."}</p>
              </div>
              <div className={styles.segmentGrid}>
                {(["freestyle", "renju"] as const).map((variant) => (
                  <button
                    aria-pressed={settings.gameConfig.ruleset === variant}
                    className={settings.gameConfig.ruleset === variant ? "uiSegment uiSegmentActive" : "uiSegment"}
                    key={variant}
                    onClick={() => updateGameRuleset(variant)}
                    type="button"
                  >
                    {variantLabel(variant)}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <div className="uiDivider" />

          {showTouchControls ? (
            <>
              <section className={styles.controlSection}>
                <div className={styles.sectionHeader}>
                  <p className="uiSectionLabel">Controls</p>
                </div>
                <div className={styles.labRow}>
                  <div className={styles.labCopy}>
                    <p className={styles.labLabel}>Touch control</p>
                    <p className={styles.labHint}>{settings.touchControl === "pointer"
                      ? "Tap or drag to aim. Tap Place to play."
                      : "Drag anywhere on the board to move the cursor. Tap Place to play."}</p>
                  </div>
                  <div className={styles.segmentGrid}>
                    <button
                      aria-pressed={settings.touchControl === "pointer"}
                      className={settings.touchControl === "pointer" ? "uiSegment uiSegmentActive" : "uiSegment"}
                      onClick={() => updateSetup({ touchControl: "pointer" })}
                      type="button"
                    >
                      Pointer
                    </button>
                    <button
                      aria-pressed={settings.touchControl === "touchpad"}
                      className={settings.touchControl === "touchpad" ? "uiSegment uiSegmentActive" : "uiSegment"}
                      onClick={() => updateSetup({ touchControl: "touchpad" })}
                      type="button"
                    >
                      Touchpad
                    </button>
                  </div>
                </div>
              </section>

              <div className="uiDivider" />
            </>
          ) : null}

          <section className={styles.controlSection}>
            <div className={styles.sectionHeader}>
              <p className="uiSectionLabel">Hints</p>
            </div>
            <div className={styles.labRows}>
              <HintModeRow
                hint="One-move wins and must-block threats."
                label="Immediate"
                onSelect={(immediate) => updateBoardHints({ immediate })}
                options={IMMEDIATE_HINT_OPTIONS}
                selected={settings.boardHints.immediate}
              />
              <HintModeRow
                hint="Forcing threes and their counter threats."
                label="Imminent"
                onSelect={(imminent) => updateBoardHints({ imminent })}
                options={IMMINENT_HINT_OPTIONS}
                selected={settings.boardHints.imminent}
              />
              <HintModeRow
                hint="Highlight the stones behind each hint."
                label="Evidence"
                onSelect={(evidence) => updateBoardHints({ evidence })}
                options={EVIDENCE_HINT_OPTIONS}
                selected={settings.boardHints.evidence}
              />
            </div>
          </section>

          <div className="uiDivider" />

          <section className={styles.controlSection}>
            <div className={styles.sectionHeader}>
              <p className="uiSectionLabel">Bot</p>
            </div>
            <div className={styles.presetGrid}>
              {BOT_PRESET_IDS.map((preset) => {
                const config: BotConfig = { mode: "preset", preset, version: 1 };
                return (
                  <button
                    aria-pressed={settings.botConfig.mode === "preset" && settings.botConfig.preset === preset}
                    className={
                      settings.botConfig.mode === "preset" && settings.botConfig.preset === preset
                        ? `${styles.presetCard} ${styles.presetCardActive}`
                        : styles.presetCard
                    }
                    key={preset}
                    onClick={() => updateBot(config)}
                    type="button"
                  >
                    <span className={styles.presetName}>{botLabel(config)}</span>
                    <span className={styles.presetDetails}>{PRESET_DESCRIPTION[preset]}</span>
                  </button>
                );
              })}
              <button
                aria-pressed={settings.botConfig.mode === "custom"}
                className={
                  settings.botConfig.mode === "custom"
                    ? `${styles.presetCard} ${styles.presetCardActive}`
                    : styles.presetCard
                }
                onClick={() => {
                  setAdvancedOpen(true);
                  updateBot({
                    ...custom,
                    mode: "custom",
                    version: 1,
                  });
                }}
                type="button"
              >
                <span className={styles.presetName}>Custom</span>
                <span className={styles.presetDetails}>Choose your own search settings.</span>
              </button>
            </div>
          </section>

          <details
            className={`${styles.controlSection} ${styles.labSection}`}
            onToggle={(event) => setAdvancedOpen(event.currentTarget.open)}
            open={advancedOpen}
          >
            <summary className={styles.advancedSummary}>Advanced controls</summary>

            <div className={styles.labRows}>
              <div className={styles.labRow}>
                <div className={styles.labCopy}>
                  <p className={styles.labLabel}>Depth</p>
                  <p className={styles.labHint}>How far the bot searches before scoring a position.</p>
                </div>
                <div className={styles.segmentGridFour}>
                  {BOT_DEPTHS.map((depth) => (
                    <button
                      aria-pressed={custom.depth === depth}
                      className={custom.depth === depth ? "uiSegment uiSegmentActive" : "uiSegment"}
                      key={depth}
                      onClick={() => updateCustomBot({ depth })}
                      type="button"
                    >
                      D{depth}
                    </button>
                  ))}
                </div>
              </div>

              <div className={styles.labRow}>
                <div className={styles.labCopy}>
                  <p className={styles.labLabel}>Width</p>
                  <p className={styles.labHint}>Limits the moves searched at each step.
                    {custom.depth === 7 ? " D7 uses W8." : custom.depth === 5 ? " D5 allows W8 or W16." : ""}</p>
                </div>
                <div className={styles.segmentGridThree}>
                  {BOT_WIDTHS.map((width) => (
                    <button
                      aria-pressed={custom.width === width}
                      className={custom.width === width ? "uiSegment uiSegmentActive" : "uiSegment"}
                      disabled={!isBotWidthAllowed(custom.depth, width)}
                      key={width}
                      onClick={() => updateCustomBot({ width })}
                      type="button"
                    >
                      {width === "full" ? "full" : `W${width}`}
                    </button>
                  ))}
                </div>
              </div>

              <div className={styles.labRow}>
                <div className={styles.labCopy}>
                  <p className={styles.labLabel}>Scoring</p>
                  <p className={styles.labHint}>How the bot judges a position at the search limit.</p>
                </div>
                <div className={styles.segmentGrid}>
                  <button
                    aria-pressed={custom.scoring === "simple"}
                    className={custom.scoring === "simple" ? "uiSegment uiSegmentActive" : "uiSegment"}
                    onClick={() => updateCustomBot({ scoring: "simple" })}
                    type="button"
                  >
                    Simple
                  </button>
                  <button
                    aria-pressed={custom.scoring === "pattern"}
                    className={custom.scoring === "pattern" ? "uiSegment uiSegmentActive" : "uiSegment"}
                    onClick={() => updateCustomBot({ scoring: "pattern" })}
                    type="button"
                  >
                    Pattern
                  </button>
                </div>
              </div>

              <div className={styles.labRow}>
                <div className={styles.labCopy}>
                  <p className={styles.labLabel}>Extra pass</p>
                  <p className={styles.labHint}>Optional forced-line proof after the main search.</p>
                </div>
                <div className={styles.segmentGrid}>
                  <button
                    aria-pressed={custom.extraPass === "none"}
                    className={custom.extraPass === "none" ? "uiSegment uiSegmentActive" : "uiSegment"}
                    onClick={() => updateCustomBot({ extraPass: "none" })}
                    type="button"
                  >
                    None
                  </button>
                  <button
                    aria-pressed={custom.extraPass === "corridor_proof"}
                    className={custom.extraPass === "corridor_proof" ? "uiSegment uiSegmentActive" : "uiSegment"}
                    onClick={() => updateCustomBot({ extraPass: "corridor_proof" })}
                    type="button"
                  >
                    Corridor proof
                  </button>
                </div>
              </div>
            </div>
          </details>
        </section>
      </section>
    </main>
  );
}
