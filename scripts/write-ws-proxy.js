const { existsSync, mkdirSync, readFileSync, writeFileSync } = require("fs");
const path = require("path");

const root = process.cwd();
const hostFile = path.join(root, ".bomb-it-host");
const outDir = path.join(root, "out");

if (!existsSync(outDir)) {
  console.error("Brak katalogu out. Najpierw: npm run build -- --aws --ip <adres>");
  process.exit(1);
}

if (!existsSync(hostFile)) {
  console.error("Build nie był w trybie aws. Uruchom: npm run build -- --aws --ip <adres>");
  process.exit(1);
}

const ip = readFileSync(hostFile, "utf8").trim();
if (!/^(\d{1,3}\.){3}\d{1,3}$/.test(ip)) {
  console.error(`W .bomb-it-host nie ma adresu IPv4: „${ip}”.`);
  process.exit(1);
}

const dir = path.join(root, "functions");
mkdirSync(dir, { recursive: true });
writeFileSync(
  path.join(dir, "ws.js"),
  `export async function onRequest(context) {
  const target = new URL(context.request.url);
  target.protocol = "http:";
  target.hostname = ${JSON.stringify(`${ip}.nip.io`)};
  target.port = "8787";
  target.pathname = "/";
  target.search = "";
  return fetch(target, context.request);
}
`,
);

console.log(`Proxy /ws → ws://${ip}.nip.io:8787`);
