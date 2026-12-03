const { existsSync, readFileSync } = require("fs");

const site = process.env.BOMB_IT_SITE || "https://bomb-it.pages.dev";
const ip = existsSync(".bomb-it-host")
  ? readFileSync(".bomb-it-host", "utf8").trim()
  : "";

async function check(label, url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
    const body = await response.text();
    const ok = response.ok && body.includes('"ok":true');
    console.log(`${ok ? "ok" : "błąd"}  ${label}  ${response.status}  ${body.slice(0, 120)}`);
    return ok;
  } catch (error) {
    console.log(`błąd  ${label}  ${error.message}`);
    return false;
  }
}

async function main() {
  const checks = [check("strona", `${site}/ws`)];
  if (ip) {
    checks.push(check("serwer", `http://${ip}:8787/health`));
  } else {
    console.log("brak .bomb-it-host, pomijam bezpośredni adres");
  }
  const results = await Promise.all(checks);
  if (results.some((ok) => !ok)) {
    process.exit(1);
  }
}

main();
