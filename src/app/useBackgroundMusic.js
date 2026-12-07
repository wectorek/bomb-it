"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { NO_BEAT_TRACKS, SACRED_BEAT_TRACKS } from "./beatTracks";
import { MUSIC_VOLUME } from "./config";
import { beatsFromChannels } from "./detectBeats";

const BEAT_KEY = "bomb-it-beats";
const STRONG_BEAT = 1;
const SACRED_LEAD_SRC = `/audio/cues/${encodeURIComponent("Można jak najbardziej.mp3")}`;
const SACRED_EXIT_SRC = `/audio/cues/${encodeURIComponent("1203 (2).mp3")}`;

const LOCAL_TRACK_ID = "local-file";
const LOCAL_FILE_LIMIT = 20 * 1024 * 1024;

function sameMedia(audio, src) {
  if (!audio?.src || !src) {
    return false;
  }
  if (audio.src.startsWith("blob:") || String(src).startsWith("blob:")) {
    return audio.src === src;
  }
  try {
    const current = decodeURIComponent(new URL(audio.src).pathname);
    const next = decodeURIComponent(new URL(src, window.location.origin).pathname);
    return current === next;
  } catch {
    return false;
  }
}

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
  if (
    !beatsEnabled() ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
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
  const leadSongRef = useRef(null);
  const leadCueRef = useRef(null);
  const startSongRef = useRef(null);
  const beginCueRef = useRef(null);
  const localUrlRef = useRef(null);
  const [muted, setMuted] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [tracks, setTracks] = useState([]);
  const [localTrack, setLocalTrack] = useState(null);
  const [localStatus, setLocalStatus] = useState("");
  const [trackId, setTrackId] = useState(null);

  const playlist = localTrack ? [...tracks, localTrack] : tracks;
  const track = playlist.find((item) => item.id === trackId) ?? playlist[0] ?? null;
  tracksRef.current = playlist;

  useEffect(() => {
    const audio = new Audio();
    audio.loop = true;
    audio.volume = MUSIC_VOLUME;
    audio.preload = "none";
    audioRef.current = audio;

    function finishCue() {
      const song = leadSongRef.current;
      const cue = leadCueRef.current;
      if (!song || !cue || !sameMedia(audio, cue)) {
        return false;
      }
      leadSongRef.current = null;
      leadCueRef.current = null;
      if (cue === SACRED_EXIT_SRC && SACRED_BEAT_TRACKS.has(song.id)) {
        beginCueRef.current?.(SACRED_LEAD_SRC, song);
        return true;
      }
      startSongRef.current?.(song);
      return true;
    }

    function onError() {
      if (finishCue()) {
        return;
      }
      setPlaying(false);
    }

    function onEnded() {
      finishCue();
    }

    audio.addEventListener("error", onError);
    audio.addEventListener("ended", onEnded);

    return () => {
      audio.removeEventListener("error", onError);
      audio.removeEventListener("ended", onEnded);
      audio.pause();
      audio.src = "";
      audioRef.current = null;
      if (localUrlRef.current) {
        URL.revokeObjectURL(localUrlRef.current);
        localUrlRef.current = null;
      }
      cancelAnimationFrame(loopRef.current);
      loopRef.current = 0;
      document.documentElement.classList.remove("musicBeat", "papalStrong");
    };
  }, []);

  const stopBeatWatch = useCallback(() => {
    cancelAnimationFrame(loopRef.current);
    loopRef.current = 0;
  }, []);

  const startBeatWatch = useCallback(
    (audio) => {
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
    },
    [stopBeatWatch],
  );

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
      const localBeats = beatsRef.current[LOCAL_TRACK_ID];
      beatsRef.current = next;
      if (localBeats) {
        beatsRef.current[LOCAL_TRACK_ID] = localBeats;
      }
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

  const markMotif = useCallback((id) => {
    if (SACRED_BEAT_TRACKS.has(id)) {
      document.documentElement.dataset.beatMotif = "sacred";
      return;
    }
    delete document.documentElement.dataset.beatMotif;
    document.documentElement.classList.remove("papalStrong");
  }, []);

  const startSong = useCallback(
    (chosen) => {
      const audio = audioRef.current;
      if (!audio || !chosen) {
        return;
      }
      leadSongRef.current = null;
      audio.loop = true;
      if (!sameMedia(audio, chosen.src)) {
        audio.src = chosen.src;
      }
      setTrackId(chosen.id);
      syncBeatTrack(chosen.id);
      markMotif(chosen.id);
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
    },
    [markMotif, startBeatWatch, syncBeatTrack],
  );

  startSongRef.current = startSong;

  const beginCue = useCallback(
    (cueSrc, chosen) => {
      const audio = audioRef.current;
      if (!audio || !chosen) {
        return;
      }
      stopBeatWatch();
      audio.pause();
      leadSongRef.current = chosen;
      leadCueRef.current = cueSrc;
      audio.loop = false;
      audio.src = cueSrc;
      try {
        audio.currentTime = 0;
      } catch {
        // Nowy plik i tak startuje od początku.
      }
      setTrackId(chosen.id);
      syncBeatTrack(null);
      if (SACRED_BEAT_TRACKS.has(chosen.id) || cueSrc === SACRED_EXIT_SRC) {
        document.documentElement.dataset.beatMotif = "sacred";
      }
      audio
        .play()
        .then(() => {
          setMuted(false);
          setPlaying(true);
        })
        .catch(() => {
          leadSongRef.current = null;
          leadCueRef.current = null;
          if (cueSrc === SACRED_EXIT_SRC && SACRED_BEAT_TRACKS.has(chosen.id)) {
            beginCueRef.current?.(SACRED_LEAD_SRC, chosen);
            return;
          }
          startSong(chosen);
        });
    },
    [startSong, stopBeatWatch, syncBeatTrack],
  );

  beginCueRef.current = beginCue;

  const playTrack = useCallback(
    (nextTrack) => {
      const audio = audioRef.current;
      const chosen =
        nextTrack ??
        tracksRef.current.find((item) => item.id === trackId) ??
        tracksRef.current[0];
      if (!audio || !chosen) {
        return;
      }

      const sacred = SACRED_BEAT_TRACKS.has(chosen.id);
      const leavingSacred =
        SACRED_BEAT_TRACKS.has(trackId) && trackId !== chosen.id;
      const songAlreadyLoaded = sameMedia(audio, chosen.src);
      const leadInProgress =
        leadSongRef.current?.id === chosen.id &&
        leadCueRef.current &&
        sameMedia(audio, leadCueRef.current);

      if (songAlreadyLoaded || leadInProgress) {
        if (audio.paused) {
          audio
            .play()
            .then(() => {
              setMuted(false);
              setPlaying(true);
              if (songAlreadyLoaded) {
                startBeatWatch(audio);
              }
            })
            .catch(() => {
              setMuted(true);
              setPlaying(false);
            });
        }
        return;
      }

      if (leavingSacred) {
        beginCue(SACRED_EXIT_SRC, chosen);
        return;
      }

      if (sacred) {
        beginCue(SACRED_LEAD_SRC, chosen);
        return;
      }

      stopBeatWatch();
      startSong(chosen);
    },
    [beginCue, startBeatWatch, startSong, stopBeatWatch, trackId],
  );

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

  const addLocalFile = useCallback(
    async (file) => {
      if (!file) {
        return;
      }
      if (file.size > LOCAL_FILE_LIMIT) {
        setLocalStatus("Plik jest za duży. Limit to 20 MB.");
        return;
      }
      setLocalStatus("Liczenie uderzeń…");
      const url = URL.createObjectURL(file);
      const title = file.name.replace(/\.[^.]+$/, "") || "Własny utwór";
      try {
        const bytes = await file.arrayBuffer();
        const context = new AudioContext();
        let decoded;
        try {
          decoded = await context.decodeAudioData(bytes.slice(0));
        } finally {
          await context.close();
        }
        const channels = [];
        for (let index = 0; index < decoded.numberOfChannels; index += 1) {
          channels.push(decoded.getChannelData(index));
        }
        const result = beatsFromChannels(channels, decoded.sampleRate);
        beatsRef.current[LOCAL_TRACK_ID] = result.beats.map(([t, s]) => ({ t, s }));
        if (localUrlRef.current && localUrlRef.current !== url) {
          URL.revokeObjectURL(localUrlRef.current);
        }
        localUrlRef.current = url;
        const chosen = {
          id: LOCAL_TRACK_ID,
          title,
          artist: "z komputera",
          src: url,
          local: true,
        };
        setLocalTrack(chosen);
        setLocalStatus(
          result.beats.length
            ? `${result.beats.length} uderzeń, ${result.bpm} bpm. Słychać tylko u Ciebie.`
            : "Brak wyraźnych uderzeń. Słychać tylko u Ciebie.",
        );
        stopBeatWatch();
        startSong(chosen);
      } catch {
        URL.revokeObjectURL(url);
        if (localUrlRef.current === url) {
          localUrlRef.current = null;
        }
        setLocalStatus("Nie da się odtworzyć tego pliku.");
      }
    },
    [startSong, stopBeatWatch],
  );

  return {
    muted: muted || !playing,
    playing,
    track,
    tracks: playlist,
    localStatus,
    refresh,
    toggleMute,
    selectTrack: playTrack,
    addLocalFile,
  };
}
