import { useContext, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useStore } from "zustand";

import { UndoStory } from "../app/UndoStory";
import { LanguagePicker, useLanguageId, useMessages } from "../i18n/Language";
import { setup } from "../i18n/setup";
import { useDocumentTitle } from "../app/useDocumentTitle";
import {
  BOT_DEPTHS,
  BOT_PRESET_IDS,
  BOT_WIDTHS,
  customConfigForBot,
  isBotWidthAllowed,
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
import { game } from "../i18n/game";
import { Icon } from "../ui/Icon";
import { confirmLocalMatchReplacement } from "./confirm_local_match_replacement";
import styles from "./SettingsRoute.module.css";

const COMPACT_SETTINGS_QUERY = "(max-width: 760px)";
const MOBILE_TOUCH_QUERY =
  "(max-width: 720px) and (orientation: portrait) and (hover: none) and (pointer: coarse)";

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
  const t = useMessages(setup);
  return (
    <div className={styles.labRow}>
      <div className={styles.labCopy}>
        <p className={styles.labLabel}>{label}</p>
        <p className={styles.labHint}>{hint}</p>
      </div>
      <div
        aria-label={t.hintLabel(label)}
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

export function SettingsRoute() {
  const t = useMessages(setup);
  const g = useMessages(game);
  useDocumentTitle(t.settings);
  const language = useLanguageId();
  const story = useContext(UndoStory);

  const immediateOptions: HintOption<ImmediateHintMode>[] = [
    { label: t.off, value: "off" },
    { label: t.win, value: "win" },
    { label: t.block, name: t.winBlock, value: "win_threat" },
  ];

  const imminentOptions: HintOption<ImminentHintMode>[] = [
    { label: t.off, value: "off" },
    { label: t.threat, value: "threat" },
    { label: t.counter, name: t.threatCounter, value: "threat_counter" },
  ];

  const evidenceOptions: HintOption<EvidenceHintMode>[] = [
    { label: t.off, value: "off" },
    { label: t.on, value: "on" },
  ];

  const navigate = useNavigate();
  const [compactSettingsLayout, setCompactSettingsLayout] = useState(false);
  const [showTouchControls, setShowTouchControls] = useState(false);
  const settings = useStore(localProfileStore, (state) => state.settings);
  const [advancedOpen, setAdvancedOpen] = useState(() => settings.botConfig.mode === "custom");
  const matchStore = useStore(localMatchSessionStore, (state) => state.matchStore);
  const activeMatch = matchStore?.getState() ?? null;
  const playLabel = activeMatch ? t.backToGame : t.play;
  const custom = customConfigForBot(settings.botConfig);
  const currentBotLabel = g.opponent(settings.botConfig);
  const currentVariantLabel = g.variant(settings.gameConfig.ruleset);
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
          <p className="uiPageEyebrow">{t.setup}</p>
          <h1 className={styles.title}>{t.settings}</h1>
        </div>
        <div className={styles.headerActions}>
          <Link aria-label={playLabel} className="uiAction uiActionPrimary" to="/match/local">
            <Icon className="uiIconDesktop" name="play" />
            <span className="uiActionLabel">{playLabel}</span>
          </Link>
          <Link aria-label={t.profile} className="uiAction uiActionSecondary" to="/profile">
            <Icon className="uiIconDesktop" name="profile" />
            <span className="uiActionLabel">{t.profile}</span>
          </Link>
          <Link aria-label={t.home} className="uiAction uiActionNeutral" to="/">
            <Icon className="uiIconDesktop" name="home" />
            <span className="uiActionLabel">{t.home}</span>
          </Link>
        </div>
      </header>

      <section className={styles.layout}>
        {showSummaryPanel ? (
          <aside className={styles.summaryPanel}>
            {showCurrentSummary ? (
              <div className={styles.summaryCurrent}>
                <p className="uiSectionLabel">{activeSetupDiffers ? t.nextGame : t.gameSettings}</p>
                <div className={styles.summaryStack} aria-label={`${currentVariantLabel} ${currentBotLabel}`} role="group">
                  <section className={styles.summaryGroup}>
                    <p className={styles.summaryKicker}>{t.game}</p>
                    <h2 className={styles.summaryTitle}>{currentVariantLabel}</h2>
                  </section>
                  <section className={styles.summaryGroup}>
                    <p className={styles.summaryKicker}>{t.bot}</p>
                    <h2 className={styles.summaryTitle}>{currentBotLabel}</h2>
                    <p className={styles.summaryText}>{g.summary(settings.botConfig)}</p>
                  </section>
                </div>
              </div>
            ) : null}

            {activeSetupDiffers ? (
              <div className={styles.applyPanel}>
                <p className={styles.applyTitle}>{t.changes}</p>
                <p className={styles.applyText}>
                  {t.applies}
                </p>
                <div className={styles.applyActions}>
                  <Link className="uiAction uiActionPrimary" to="/match/local">
                    <span className="uiActionLabel">{playLabel}</span>
                  </Link>
                  <button
                    className="uiAction uiActionAccent"
                    onClick={() => {
                      if (!confirmLocalMatchReplacement(t.replaceGame)) return;
                      const started = startLocalMatchWithSavedSetup();
                      story?.startRound(started, language, "new");
                      navigate("/match/local");
                    }}
                    type="button"
                  >
                    <span className="uiActionLabel">{t.newGame}</span>
                  </button>
                </div>
              </div>
            ) : null}
          </aside>
        ) : null}

        <section className={styles.controlsPanel}>
          <LanguagePicker variant="settings" />
          <section className={styles.controlSection}>
            <div className={styles.sectionHeader}>
              <p className="uiSectionLabel">{t.game}</p>
            </div>
            <div className={styles.labRow}>
              <div className={styles.labCopy}>
                <p className={styles.labLabel}>{t.rule}</p>
                <p className={styles.labHint}>{activeMatch?.moves.length ? t.nextOnly : t.choose}</p>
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
                    {g.variant(variant)}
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
                  <p className="uiSectionLabel">{t.controls}</p>
                </div>
                <div className={styles.labRow}>
                  <div className={styles.labCopy}>
                    <p className={styles.labLabel}>{t.touch}</p>
                    <p className={styles.labHint}>{settings.touchControl === "pointer"
                      ? t.pointerHint
                      : t.touchpadHint}</p>
                  </div>
                  <div className={styles.segmentGrid}>
                    <button
                      aria-pressed={settings.touchControl === "pointer"}
                      className={settings.touchControl === "pointer" ? "uiSegment uiSegmentActive" : "uiSegment"}
                      onClick={() => updateSetup({ touchControl: "pointer" })}
                      type="button"
                    >
                      {t.pointer}
                    </button>
                    <button
                      aria-pressed={settings.touchControl === "touchpad"}
                      className={settings.touchControl === "touchpad" ? "uiSegment uiSegmentActive" : "uiSegment"}
                      onClick={() => updateSetup({ touchControl: "touchpad" })}
                      type="button"
                    >
                      {t.touchpad}
                    </button>
                  </div>
                </div>
              </section>

              <div className="uiDivider" />
            </>
          ) : null}

          <section className={styles.controlSection}>
            <div className={styles.sectionHeader}>
              <p className="uiSectionLabel">{t.hints}</p>
            </div>
            <div className={styles.labRows}>
              <HintModeRow
                hint={t.immediateHint}
                label={t.immediate}
                onSelect={(immediate) => updateBoardHints({ immediate })}
                options={immediateOptions}
                selected={settings.boardHints.immediate}
              />
              <HintModeRow
                hint={t.imminentHint}
                label={t.imminent}
                onSelect={(imminent) => updateBoardHints({ imminent })}
                options={imminentOptions}
                selected={settings.boardHints.imminent}
              />
              <HintModeRow
                hint={t.evidenceHint}
                label={t.evidence}
                onSelect={(evidence) => updateBoardHints({ evidence })}
                options={evidenceOptions}
                selected={settings.boardHints.evidence}
              />
            </div>
          </section>

          <div className="uiDivider" />

          <section className={styles.controlSection}>
            <div className={styles.sectionHeader}>
              <p className="uiSectionLabel">{t.bot}</p>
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
                    <span className={styles.presetName}>{g.difficulty(config)}</span>
                    <span className={styles.presetDetails}>{t.preset[preset]}</span>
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
                <span className={styles.presetName}>{t.custom}</span>
                <span className={styles.presetDetails}>{t.customHint}</span>
              </button>
            </div>
          </section>

          <details
            className={`${styles.controlSection} ${styles.labSection}`}
            onToggle={(event) => setAdvancedOpen(event.currentTarget.open)}
            open={advancedOpen}
          >
            <summary className={styles.advancedSummary}>{t.advanced}</summary>

            <div className={styles.labRows}>
              <div className={styles.labRow}>
                <div className={styles.labCopy}>
                  <p className={styles.labLabel}>{t.depth}</p>
                  <p className={styles.labHint}>{t.depthHint}</p>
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
                  <p className={styles.labLabel}>{t.width}</p>
                  <p className={styles.labHint}>{t.widthHint}
                    {custom.depth === 7 ? t.depth7 : custom.depth === 5 ? t.depth5 : ""}</p>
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
                      {width === "full" ? t.full : `W${width}`}
                    </button>
                  ))}
                </div>
              </div>

              <div className={styles.labRow}>
                <div className={styles.labCopy}>
                  <p className={styles.labLabel}>{t.scoring}</p>
                  <p className={styles.labHint}>{t.scoringHint}</p>
                </div>
                <div className={styles.segmentGrid}>
                  <button
                    aria-pressed={custom.scoring === "simple"}
                    className={custom.scoring === "simple" ? "uiSegment uiSegmentActive" : "uiSegment"}
                    onClick={() => updateCustomBot({ scoring: "simple" })}
                    type="button"
                  >
                    {t.simple}
                  </button>
                  <button
                    aria-pressed={custom.scoring === "pattern"}
                    className={custom.scoring === "pattern" ? "uiSegment uiSegmentActive" : "uiSegment"}
                    onClick={() => updateCustomBot({ scoring: "pattern" })}
                    type="button"
                  >
                    {t.pattern}
                  </button>
                </div>
              </div>

              <div className={styles.labRow}>
                <div className={styles.labCopy}>
                  <p className={styles.labLabel}>{t.extra}</p>
                  <p className={styles.labHint}>{t.extraHint}</p>
                </div>
                <div className={styles.segmentGrid}>
                  <button
                    aria-pressed={custom.extraPass === "none"}
                    className={custom.extraPass === "none" ? "uiSegment uiSegmentActive" : "uiSegment"}
                    onClick={() => updateCustomBot({ extraPass: "none" })}
                    type="button"
                  >
                    {t.none}
                  </button>
                  <button
                    aria-pressed={custom.extraPass === "corridor_proof"}
                    className={custom.extraPass === "corridor_proof" ? "uiSegment uiSegmentActive" : "uiSegment"}
                    onClick={() => updateCustomBot({ extraPass: "corridor_proof" })}
                    type="button"
                  >
                    {t.proof}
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
