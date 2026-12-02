import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { MPEGDecoder } from "mpg123-decoder";
import { DENSE_BEAT_TRACKS, NO_BEAT_TRACKS } from "../src/app/beatTracks.js";

const cacheVersion = 13;
const dir = path.join(process.cwd(), "public", "audio");
const outPath = path.join(dir, "beats.json");

function envelopes(samples, sampleRate) {
  const hop = Math.max(1, Math.round(sampleRate * 0.01));
  const win = hop * 2;
  const dt = 1 / sampleRate;
  const alpha = dt / (dt + 1 / (2 * Math.PI * 120));
  const bassFrames = [];
  const fullFrames = [];
  const bassWindow = new Float32Array(win);
  const fullWindow = new Float32Array(win);
  let low = 0;
  let bassAcc = 0;
  let fullAcc = 0;
  let filled = 0;
  let wpos = 0;

  for (let index = 0; index < samples.length; index += 1) {
    const sample = samples[index];
    low += alpha * (sample - low);
    bassAcc -= bassWindow[wpos];
    fullAcc -= fullWindow[wpos];
    const bassPower = low * low;
    const fullPower = sample * sample;
    bassWindow[wpos] = bassPower;
    fullWindow[wpos] = fullPower;
    bassAcc += bassPower;
    fullAcc += fullPower;
    wpos = (wpos + 1) % win;
    filled += 1;
    if (filled >= win && (filled - win) % hop === 0) {
      bassFrames.push(Math.sqrt(bassAcc / win));
      fullFrames.push(Math.sqrt(fullAcc / win));
    }
  }

  return { bassFrames, fullFrames, hopSec: hop / sampleRate };
}

function mixOnset(bassFrames, fullFrames) {
  const onset = new Float32Array(bassFrames.length);
  for (let index = 1; index < bassFrames.length; index += 1) {
    const bass = Math.max(0, bassFrames[index] - bassFrames[index - 1]);
    const full = Math.max(0, fullFrames[index] - fullFrames[index - 1]);
    onset[index] = bass * 2.2 + full * 0.3;
  }
  return onset;
}

function correlation(onset, lag) {
  let sum = 0;
  let left = 0;
  let right = 0;
  for (let index = lag; index < onset.length; index += 1) {
    const current = onset[index];
    const previous = onset[index - lag];
    sum += current * previous;
    left += current * current;
    right += previous * previous;
  }
  return sum / Math.sqrt(left * right + 1e-8);
}

function bestPhase(onset, period) {
  let phase = 0;
  let best = -1;
  for (let candidate = 0; candidate < period; candidate += 1) {
    let sum = 0;
    for (let index = candidate; index < onset.length; index += period) {
      sum += onset[index];
    }
    if (sum > best) {
      best = sum;
      phase = candidate;
    }
  }
  return phase;
}

function centered(onset) {
  let mean = 0;
  for (const value of onset) {
    mean += value;
  }
  mean /= onset.length || 1;
  const out = new Float32Array(onset.length);
  for (let index = 0; index < onset.length; index += 1) {
    out[index] = onset[index] - mean;
  }
  return out;
}

function choosePeriod(onset, hopSec) {
  const signal = centered(onset);
  const minLag = Math.max(2, Math.round(60 / 176 / hopSec));
  const searchMax = Math.min(signal.length - 2, Math.round(60 / 70 / hopSec));
  const maxLag = Math.min(signal.length - 2, Math.round(60 / 40 / hopSec));
  const scores = new Float32Array(maxLag + 2);
  for (let lag = minLag; lag <= maxLag; lag += 1) {
    scores[lag] = correlation(signal, lag);
  }

  let bestLag = Math.round(60 / 120 / hopSec);
  let best = -Infinity;
  for (let lag = minLag + 1; lag < searchMax; lag += 1) {
    if (scores[lag] < scores[lag - 1] || scores[lag] < scores[lag + 1]) {
      continue;
    }
    let score = scores[lag];
    if (lag * 2 <= maxLag) {
      score += scores[lag * 2] * 0.55;
    }
    if (lag * 3 <= maxLag) {
      score += scores[lag * 3] * 0.3;
    }
    const bpm = 60 / (lag * hopSec);
    const weight = 0.9 + 0.1 * Math.exp(-0.5 * ((bpm - 120) / 40) ** 2);
    score *= weight;
    if (score > best) {
      best = score;
      bestLag = lag;
    }
  }
  return bestLag;
}

function followBeats(onset, period) {
  const hits = [];
  const back = Math.max(1, Math.round(period * 0.22));
  const ahead = Math.max(1, Math.round(period * 0.22));
  const minStep = Math.max(1, Math.round(period * 0.62));
  let cursor = bestPhase(onset, period);

  while (cursor < onset.length) {
    let from = Math.max(0, cursor - back);
    const to = Math.min(onset.length - 1, cursor + ahead);
    if (hits.length) {
      from = Math.max(from, hits[hits.length - 1] + minStep);
    }
    if (from > to) {
      break;
    }
    let at = from;
    let value = -1;
    for (let index = from; index <= to; index += 1) {
      if (onset[index] > value) {
        value = onset[index];
        at = index;
      }
    }
    hits.push(at);
    cursor = at + period;
  }
  return hits;
}

function insertHit(hits, index, minGap) {
  let at = 0;
  while (at < hits.length && hits[at] < index) {
    at += 1;
  }
  const previous = at > 0 ? hits[at - 1] : -Infinity;
  const next = at < hits.length ? hits[at] : Infinity;
  if (index - previous < minGap || next - index < minGap) {
    return;
  }
  hits.splice(at, 0, index);
}

function addClearPeaks(onset, hits, hopSec, dense) {
  const chosen = [...hits];
  const levels = chosen.map((index) => onset[index]).sort((left, right) => left - right);
  const mid = levels[Math.floor(levels.length / 2)] || 1e-6;
  const clearLine = mid * (dense ? 0.65 : 0.9);
  const minGap = Math.max(8, Math.round(0.12 / hopSec));
  const radius = 4;

  for (let index = radius; index < onset.length - radius; index += 1) {
    const value = onset[index];
    if (value < clearLine) {
      continue;
    }
    let peak = true;
    for (let neighbor = index - radius; neighbor <= index + radius; neighbor += 1) {
      if (onset[neighbor] > value) {
        peak = false;
        break;
      }
    }
    if (peak) {
      insertHit(chosen, index, minGap);
    }
  }
  return chosen;
}

function beatsFor(channelData, sampleRate, dense = false) {
  const length = channelData[0]?.length ?? 0;
  if (!length) {
    return { bpm: 0, beats: [] };
  }
  const mono = new Float32Array(length);
  const scale = 1 / channelData.length;
  for (const channel of channelData) {
    for (let index = 0; index < length; index += 1) {
      mono[index] += channel[index] * scale;
    }
  }

  const { bassFrames, fullFrames, hopSec } = envelopes(mono, sampleRate);
  const onset = mixOnset(bassFrames, fullFrames);
  if (onset.length < 16) {
    return { bpm: 0, beats: [] };
  }

  const natural = choosePeriod(onset, hopSec);
  const period = natural;
  const grid = followBeats(onset, period);
  const gridValues = grid.map((index) => onset[index]).sort((left, right) => left - right);
  const gridMid = gridValues[Math.floor(gridValues.length / 2)] || 1e-6;
  const keptGrid = grid.filter((index) => onset[index] >= gridMid * 0.55);
  const indexes = addClearPeaks(onset, keptGrid, hopSec, dense);
  const values = indexes.map((index) => onset[index]).sort((left, right) => left - right);
  const mid = values[Math.floor(values.length / 2)] || 1e-6;
  const loud = values[Math.min(values.length - 1, Math.floor(values.length * 0.86))] || mid;
  const beats = [];
  for (const index of indexes) {
    const above = Math.max(0, onset[index] - loud);
    const strength =
      onset[index] <= loud
        ? 0.38 + 0.62 * (onset[index] / loud)
        : Math.min(2.6, 1 + above / loud);
    beats.push([
      Math.round(index * hopSec * 1000) / 1000,
      Math.round(strength * 100) / 100,
    ]);
  }

  return {
    bpm: Math.round(60 / (period * hopSec)),
    beats,
  };
}

async function loadCache() {
  try {
    const parsed = JSON.parse(await readFile(outPath, "utf8"));
    return parsed.files && typeof parsed.files === "object" ? parsed.files : {};
  } catch {
    return {};
  }
}

async function main() {
  const names = (await readdir(dir))
    .filter((name) => name.toLowerCase().endsWith(".mp3"))
    .sort((left, right) => left.localeCompare(right, "pl"));
  const cache = await loadCache();
  const decoder = new MPEGDecoder();
  await decoder.ready;
  const files = {};

  for (const name of names) {
    const filePath = path.join(dir, name);
    const info = await stat(filePath);
    const cached = cache[name];
    if (
      cached &&
      cached.version === cacheVersion &&
      cached.size === info.size &&
      cached.mtimeMs === info.mtimeMs
    ) {
      files[name] = cached;
      console.log(`${cached.bpm} bpm  ${cached.beats.length} uderzeń  ${name} (z pamięci)`);
      continue;
    }

    const mpeg = new Uint8Array(await readFile(filePath));
    if (NO_BEAT_TRACKS.has(name)) {
      files[name] = {
        version: cacheVersion,
        size: info.size,
        mtimeMs: info.mtimeMs,
        bpm: 0,
        beats: [],
      };
      console.log(`bez bicia  ${name}`);
      continue;
    }

    const decoded = decoder.decode(mpeg);
    await decoder.reset();
    const result = beatsFor(decoded.channelData, decoded.sampleRate, DENSE_BEAT_TRACKS.has(name));
    files[name] = {
      version: cacheVersion,
      size: info.size,
      mtimeMs: info.mtimeMs,
      bpm: result.bpm,
      beats: result.beats,
    };
    console.log(`${result.bpm} bpm  ${result.beats.length} uderzeń  ${name}`);
  }

  decoder.free();
  await writeFile(outPath, `${JSON.stringify({ files })}\n`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
