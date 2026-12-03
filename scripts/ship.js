const { existsSync, readFileSync } = require("fs");
const { spawnSync } = require("child_process");

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!existsSync(".bomb-it-host")) {
  fail("Brak .bomb-it-host. Najpierw: npm run build -- --aws --ip ADRES");
}

const ip = readFileSync(".bomb-it-host", "utf8").trim();
if (!/^(\d{1,3}\.){3}\d{1,3}$/.test(ip)) {
  fail(`W .bomb-it-host nie ma adresu IPv4: „${ip}”.`);
}

function run(args) {
  const result = spawnSync("npm", args, { stdio: "inherit", shell: true });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

console.log(`Wdrażam stronę na serwer ${ip}`);
run(["run", "build", "--", "--aws", "--ip", ip]);
run(["run", "deploy"]);
