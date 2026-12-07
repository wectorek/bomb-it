"use client";

import { useEffect, useRef, useState } from "react";
import { THEMES } from "./assets";
import { NO_BEAT_TRACKS } from "./beatTracks";
import styles from "./MusicToggle.module.css";
import { isSfxEnabled, setSfxEnabled } from "./sfx";
import {
  beatsEnabled,
  setBeatsEnabled,
  useBackgroundMusic,
} from "./useBackgroundMusic";

function isSpaceKey(event) {
  return (
    event.key === " " || event.key === "Spacebar" || event.code === "Space"
  );
}

export default function MusicToggle({
  themeId = "bee",
  onThemeChange,
  showBoardThemes = true,
  fullscreen = false,
  onToggleFullscreen,
  onExit = null,
  contrast = false,
  onToggleContrast,
  uiTheme = "light",
  onToggleUiTheme,
}) {
  const {
    muted,
    playing,
    track,
    tracks,
    localStatus,
    refresh,
    toggleMute,
    selectTrack,
    addLocalFile,
  } = useBackgroundMusic();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState("game");
  const [sfxOn, setSfxOn] = useState(() => isSfxEnabled());
  const [beatsOn, setBeatsOn] = useState(() => beatsEnabled());
  const rootRef = useRef(null);
  const trackLabel = track
    ? track.artist
      ? `♪ ${track.title} – ${track.artist}`
      : `♪ ${track.title}`
    : "Muzyka";

  useEffect(() => {
    setBeatsOn(beatsEnabled());
  }, []);

  useEffect(() => {
    function onKeyDown(event) {
      if (event.key === "Escape") {
        setOpen(false);
        return;
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    function onPointerDown(event) {
      if (!rootRef.current?.contains(event.target)) {
        setOpen(false);
      }
    }

    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  function keepSpaceForBombs(event) {
    if (isSpaceKey(event)) {
      event.preventDefault();
    }
  }

  return (
    <div className={styles.root} ref={rootRef}>
      {playing ? (
        <span className={styles.nowPlaying} title={trackLabel}>
          {trackLabel}
        </span>
      ) : null}
      {open ? (
        <div className={styles.menu} role="dialog" aria-label="Ustawienia">
          <div
            className={styles.tabs}
            role="tablist"
            aria-label="Rodzaj ustawień"
          >
            <button
              type="button"
              className={`${styles.tab} ${tab === "game" ? styles.tabOn : ""}`}
              role="tab"
              aria-selected={tab === "game"}
              onClick={() => setTab("game")}
              onKeyDown={keepSpaceForBombs}
            >
              Gra
            </button>
            <button
              type="button"
              className={`${styles.tab} ${tab === "music" ? styles.tabOn : ""}`}
              role="tab"
              aria-selected={tab === "music"}
              onClick={() => {
                setTab("music");
                refresh();
              }}
              onKeyDown={keepSpaceForBombs}
            >
              Muzyka
            </button>
          </div>
          {tab === "game" ? (
            <div role="tabpanel" aria-label="Ustawienia gry">
              <button
                type="button"
                className={styles.menuItem}
                onClick={(event) => {
                  onToggleFullscreen?.(event);
                  setOpen(false);
                }}
                onKeyDown={keepSpaceForBombs}
              >
                {fullscreen ? "Zamknij pełny ekran" : "Pełny ekran"}
              </button>
              <button
                type="button"
                className={styles.menuItem}
                aria-pressed={contrast}
                onClick={() => onToggleContrast?.()}
                onKeyDown={keepSpaceForBombs}
              >
                {contrast ? "Wyłącz wysoki kontrast" : "Włącz wysoki kontrast"}
              </button>
              <button
                type="button"
                className={styles.menuItem}
                aria-pressed={uiTheme === "dark"}
                onClick={() => onToggleUiTheme?.()}
                onKeyDown={keepSpaceForBombs}
              >
                {uiTheme === "dark" ? "☀ Motyw jasny" : "☾ Motyw ciemny"}
              </button>
              {onExit ? (
                <button
                  type="button"
                  className={styles.menuItem}
                  onClick={() => {
                    setOpen(false);
                    onExit();
                  }}
                  onKeyDown={keepSpaceForBombs}
                >
                  Menu główne
                </button>
              ) : null}
              {(showBoardThemes ? THEMES : []).map((theme) => (
                <button
                  key={theme.id}
                  type="button"
                  className={styles.menuItem}
                  aria-pressed={theme.id === themeId}
                  onClick={() => onThemeChange?.(theme.id)}
                  onKeyDown={keepSpaceForBombs}
                >
                  <span aria-hidden="true">▣</span>
                  <span>{theme.name}</span>
                </button>
              ))}
              <button
                type="button"
                className={styles.menuItem}
                aria-pressed={sfxOn}
                onClick={() => {
                  setSfxEnabled(!sfxOn);
                  setSfxOn(!sfxOn);
                }}
                onKeyDown={keepSpaceForBombs}
              >
                {sfxOn ? "Wyłącz efekty dźwiękowe" : "Włącz efekty dźwiękowe"}
              </button>
            </div>
          ) : (
            <div role="tabpanel" aria-label="Muzyka">
              <button
                type="button"
                className={`${styles.menuItem} ${styles.musicSwitch} ${muted ? "" : styles.musicSwitchOn}`}
                aria-pressed={!muted}
                onClick={() => {
                  toggleMute();
                }}
                onKeyDown={keepSpaceForBombs}
              >
                {muted ? "Włącz muzykę" : "Wyłącz muzykę"}
              </button>
              <button
                type="button"
                className={styles.menuItem}
                aria-pressed={beatsOn}
                onClick={() => {
                  const next = !beatsOn;
                  setBeatsEnabled(next);
                  setBeatsOn(next);
                }}
                onKeyDown={keepSpaceForBombs}
              >
                {beatsOn ? "Wyłącz bicia planszy" : "Włącz bicia planszy"}
              </button>
              <p className={styles.beatWarning}>
                Nieprzeznaczone dla epileptyków.
              </p>
              <p className={styles.sectionLabel}>Z komputera</p>
              <label className={styles.menuItem}>
                <span aria-hidden="true">＋</span>
                <span>Wybierz plik z komputera</span>
                <input
                  className={styles.fileInput}
                  type="file"
                  accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) {
                      addLocalFile(file);
                    }
                  }}
                />
              </label>
              <p className={styles.beatWarning}>
                {localStatus || "Plik zostaje w tej przeglądarce i słychać go tylko u Ciebie."}
              </p>
              <p className={styles.sectionLabel}>Utwór</p>
              {tracks.length === 0 ? (
                <p className={styles.empty}>
                  Wrzuć plik mp3 do folderu public/audio.
                </p>
              ) : null}
              {tracks.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={styles.menuItem}
                  aria-pressed={item.id === track?.id}
                  onClick={() => {
                    selectTrack(item);
                  }}
                  onKeyDown={keepSpaceForBombs}
                >
                  <span aria-hidden="true">♪</span>
                  <span>
                    {item.title}
                    {item.artist ? (
                      <span className={styles.artist}>{item.artist}</span>
                    ) : null}
                    {NO_BEAT_TRACKS.has(item.id) ? (
                      <span className={styles.noBeat}>bez bicia</span>
                    ) : null}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : null}
      <button
        type="button"
        className={styles.button}
        aria-label="Ustawienia"
        aria-expanded={open}
        aria-haspopup="menu"
        title={trackLabel}
        onClick={(event) => {
          setOpen((current) => {
            if (!current) {
              refresh();
            }
            return !current;
          });
          event.currentTarget.blur();
        }}
        onKeyDown={keepSpaceForBombs}
      >
        <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="currentColor"
            d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.61l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7.2 7.2 0 0 0-1.63-.94l-.36-2.54a.5.5 0 0 0-.5-.42h-3.84a.5.5 0 0 0-.49.42l-.36 2.54c-.59.22-1.13.53-1.63.94l-2.39-.96a.5.5 0 0 0-.6.22L2.74 8.87a.5.5 0 0 0 .12.61l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94l-2.03 1.58a.5.5 0 0 0-.12.61l1.92 3.32c.13.22.39.31.61.22l2.39-.96c.5.41 1.04.72 1.63.94l.36 2.54c.05.24.26.42.49.42h3.84c.24 0 .44-.18.5-.42l.36-2.54c.59-.22 1.13-.53 1.63-.94l2.39.96c.22.08.47 0 .6-.22l1.92-3.32a.5.5 0 0 0-.12-.61l-2.03-1.58zM12 15.6A3.6 3.6 0 1 1 12 8.4a3.6 3.6 0 0 1 0 7.2z"
          />
        </svg>
      </button>
    </div>
  );
}

