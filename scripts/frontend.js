const { spawn } = require("child_process");
const { writeFileSync } = require("fs");

const GAME_PORT = 8787;

function fail(message) {
  console.error(message);
  console.error(
    [
      "Użycie:",
      "  npm run dev -- --local",
      "  npm run dev -- --aws --ip <adres>",
      "  npm run build -- --local",
      "  npm run build -- --aws --ip <adres>",
    ].join("\n"),
  );
  process.exit(1);
}

function isIpv4(value) {
  if (typeof value !== "string" || value.length === 0) {
    return false;
  }
  const parts = value.split(".");
  if (parts.length !== 4) {
    return false;
  }
  return parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255);
}

function takeValue(argv, index, flag) {
  const inline = argv[index].slice(flag.length + 1);
  if (argv[index].startsWith(`${flag}=`)) {
    if (!inline) {
      fail(`Flaga ${flag} wymaga wartości.`);
    }
    return { value: inline, next: index };
  }
  const value = argv[index + 1];
  if (!value || value.startsWith("--")) {
    fail(`Flaga ${flag} wymaga wartości.`);
  }
  return { value, next: index + 1 };
}

function parseArgs(argv) {
  let command = null;
  let mode = null;
  let ip = null;
  const nextArgs = [];

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (!command && (arg === "dev" || arg === "build" || arg === "start")) {
      command = arg;
      continue;
    }

    if (arg === "--local") {
      if (mode && mode !== "local") {
        fail("Podaj jeden tryb: --local albo --aws.");
      }
      mode = "local";
      continue;
    }

    if (arg === "--aws") {
      if (mode && mode !== "aws") {
        fail("Podaj jeden tryb: --local albo --aws.");
      }
      mode = "aws";
      continue;
    }

    if (arg === "--mode" || arg.startsWith("--mode=")) {
      const taken = takeValue(argv, index, "--mode");
      index = taken.next;
      if (taken.value !== "local" && taken.value !== "aws") {
        fail(`Nieznany tryb „${taken.value}”. Użyj local albo aws.`);
      }
      if (mode && mode !== taken.value) {
        fail("Podaj jeden tryb: --local albo --aws.");
      }
      mode = taken.value;
      continue;
    }

    if (arg === "--ip" || arg.startsWith("--ip=")) {
      const taken = takeValue(argv, index, "--ip");
      index = taken.next;
      ip = taken.value;
      continue;
    }

    nextArgs.push(arg);
  }

  if (!command) {
    fail("Brak komendy next: dev, build albo start.");
  }

  if (!mode) {
    mode = "local";
  }

  if (mode === "aws") {
    if (!ip) {
      fail("Tryb aws wymaga flagi --ip z adresem instancji.");
    }
    if (!isIpv4(ip)) {
      fail(`„${ip}” nie jest adresem IPv4.`);
    }
  } else if (ip) {
    fail("Flaga --ip jest tylko dla trybu aws.");
  }

  return { command, mode, ip, nextArgs };
}

const { command, mode, ip, nextArgs } = parseArgs(process.argv.slice(2));
const target =
  mode === "aws" ? `ws://${ip}:${GAME_PORT}` : `ws://127.0.0.1:${GAME_PORT}`;

const env = { ...process.env, NEXT_PUBLIC_BOMB_IT_MODE: mode };
if (mode === "aws") {
  env.NEXT_PUBLIC_BOMB_IT_HOST = ip;
} else {
  delete env.NEXT_PUBLIC_BOMB_IT_HOST;
}

console.log(`Połączenie ${mode} → ${target}`);
if (command === "build" && mode === "aws") {
  writeFileSync(".bomb-it-host", `${ip}\n`);
}

const nextBin = require.resolve("next/dist/bin/next");
const child = spawn(process.execPath, [nextBin, command, ...nextArgs], {
  stdio: "inherit",
  env,
  cwd: process.cwd(),
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 1);
});
