// CI: Version/Build in app.json setzen, bevor `expo prebuild` das Xcode-Projekt erzeugt.
// node tools/set_version.js <version> <build>
const fs = require('fs');
const path = require('path');
const file = path.join(__dirname, '..', 'app.json');
const cfg = JSON.parse(fs.readFileSync(file, 'utf8'));
const [version, build] = process.argv.slice(2);
if (version) cfg.expo.version = version;
if (build) cfg.expo.ios.buildNumber = String(build);
fs.writeFileSync(file, JSON.stringify(cfg, null, 2) + '\n');
console.log(`version ${cfg.expo.version} build ${cfg.expo.ios.buildNumber}`);
