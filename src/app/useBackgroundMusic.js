"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { NO_BEAT_TRACKS, SACRED_BEAT_TRACKS } from "./beatTracks";
import { MUSIC_VOLUME } from "./config";

const BEAT_KEY = "bomb-it-beats";
const STRONG_BEAT = 1;

export function beatsEnabled() {
  if (typeof window === "undefined") {
    return false;
  }
  return window.localStorage.getItem(BEAT_KEY) === "on";
}

export function setBeatsEnabled(value) {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.setItem(BEAT_KEY, value ? "on" : "off");
  if (!value) {
    document.documentElement.classList.remove("musicBeat", "papalStrong");
  }
}

function pulseBoard(strength, turn) {
  if (!beatsEnabled() || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return;
  }
  const root = document.documentElement;
  const papal = root.dataset.beatMotif === "sacred" && strength >= STRONG_BEAT;
  const ms = Math.round((papal ? 560 : 260) + strength * (papal ? 90 : 50));
  root.style.setProperty("--beat", strength.toFixed(3));
  root.style.setProperty("--beat-turn", turn > 0 ? "1" : "-1");
  root.style.setProperty("--beat-ms", `${ms}ms`);
  root.classList.remove("musicBeat", "papalStrong");
  void root.offsetWidth;
  root.classList.add("musicBeat");
  if (papal) {
    root.classList.add("papalStrong");
  }
  window.clearTimeout(pulseBoard.timer);
  pulseBoard.timer = window.setTimeout(() => {
    root.classList.remove("musicBeat", "papalStrong");
  }, ms);
}

export function useBackgroundMusic() {
  const audioRef = useRef(null);
  const tracksRef = useRef([]);
  const beatsRef = useRef({});
  const activeBeatsRef = useRef([]);
  const cursorRef = useRef(0);
  const lastTimeRef = useRef(0);
  const loopRef = useRef(0);
  const [muted, setMuted] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [tracks, setTracks] = useState([]);
  const [trackId, setTrackId] = useState(null);

  const track = tracks.find((item) => item.id === trackId) ?? tracks[0] ?? null;
  tracksRef.current = tracks;

  useEffect(() => {
    const audio = new Audio();
    audio.loop = true;
    audio.volume = MUSIC_VOLUME;
    audio.preload = "none";
    audioRef.current = audio;

    function onError() {
      setPlaying(false);
    }

    audio.addEventListener("error", onError);

    return () => {
      audio.removeEventListener("error", onError);
      audio.pause();
      audio.src = "";
      audioRef.current = null;
      cancelAnimationFrame(loopRef.current);
      loopRef.current = 0;
      document.documentElement.classList.remove("musicBeat", "papalStrong");
    };
  }, []);

  const stopBeatWatch = useCallback(() => {
    cancelAnimationFrame(loopRef.current);
    loopRef.current = 0;
  }, []);

  const startBeatWatch = useCallback((audio) => {
    stopBeatWatch();
    cursorRef.current = 0;
    lastTimeRef.current = audio.currentTime;
    const step = () => {
      const current = audioRef.current;
      if (!current) {
        return;
      }
      const time = current.currentTime;
      if (time + 0.25 < lastTimeRef.current) {
        cursorRef.current = 0;
      }
      lastTimeRef.current = time;
      const beats = activeBeatsRef.current;
      let index = cursorRef.current;
      while (index < beats.length && beats[index].t <= time + 0.03) {
        if (time - beats[index].t < 0.12) {
          pulseBoard(beats[index].s, index % 2 === 0 ? 1 : -1);
        }
        index += 1;
      }
      cursorRef.current = index;
      loopRef.current = requestAnimationFrame(step);
    };
    loopRef.current = requestAnimationFrame(step);
  }, [stopBeatWatch]);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/audio/tracks.json", { cache: "no-store" });
      if (!response.ok) {
        return;
      }
      const next = await response.json();
      if (!Array.isArray(next)) {
        return;
      }
      setTracks(next);
      setTrackId((current) => {
        if (current && next.some((item) => item.id === current)) {
          return current;
        }
        return next[0]?.id ?? null;
      });
    } catch {
      setTracks([]);
    }
    try {
      const response = await fetch("/audio/beats.json", { cache: "no-store" });
      if (!response.ok) {
        return;
      }
      const parsed = await response.json();
      const files = parsed?.files;
      if (!files || typeof files !== "object") {
        return;
      }
      const next = {};
      for (const [id, entry] of Object.entries(files)) {
        if (!Array.isArray(entry?.beats)) {
          continue;
        }
        next[id] = entry.beats.map(([t, s]) => ({ t, s }));
      }
      beatsRef.current = next;
    } catch {
      beatsRef.current = {};
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const syncBeatTrack = useCallback((id) => {
    if (beatsEnabled() && !NO_BEAT_TRACKS.has(id)) {
      activeBeatsRef.current = beatsRef.current[id] ?? [];
      return;
    }
    activeBeatsRef.current = [];
    document.documentElement.classList.remove("musicBeat", "papalStrong");
  }, []);

  const playTrack = useCallback((nextTrack) => {
    const audio = audioRef.current;
    const chosen =
      nextTrack ??
      tracksRef.current.find((item) => item.id === trackId) ??
      tracksRef.current[0];
    if (!audio || !chosen) {
      return;
    }

    if (!audio.src.endsWith(chosen.src)) {
      audio.src = chosen.src;
    }
    setTrackId(chosen.id);
    syncBeatTrack(chosen.id);
    if (SACRED_BEAT_TRACKS.has(chosen.id)) {
      document.documentElement.dataset.beatMotif = "sacred";
    } else {
      delete document.documentElement.dataset.beatMotif;
      document.documentElement.classList.remove("papalStrong");
    }
    audio
      .play()
      .then(() => {
        setMuted(false);
        setPlaying(true);
        startBeatWatch(audio);
      })
      .catch(() => {
        setMuted(true);
        setPlaying(false);
      });
  }, [startBeatWatch, syncBeatTrack, trackId]);

  const toggleMute = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || tracksRef.current.length === 0) {
      return;
    }

    if (muted || audio.paused) {
      playTrack();
      return;
    }

    audio.pause();
    stopBeatWatch();
    setMuted(true);
    setPlaying(false);
  }, [muted, playTrack, stopBeatWatch]);

  return {
    muted: muted || !playing,
    playing,
    track,
    tracks,
    refresh,
    toggleMute,
    selectTrack: playTrack,
  };
}
