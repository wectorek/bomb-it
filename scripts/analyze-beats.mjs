import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { MPEGDecoder } from "mpg123-decoder";
import { DENSE_BEAT_TRACKS, NO_BEAT_TRACKS } from "../src/app/beatTracks.js";
import { beatsFromChannels } from "../src/app/detectBeats.js";

const cacheVersion = 13;
const dir = path.join(process.cwd(), "public", "audio");
const outPath = path.join(dir, "beats.json");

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
    const result = beatsFromChannels(decoded.channelData, decoded.sampleRate, { dense: DENSE_BEAT_TRACKS.has(name) });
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
