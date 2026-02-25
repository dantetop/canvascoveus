const fs = require('fs');
const path = './app.json';

const MIN_VERSION_CODE = 1290;

const appJson = JSON.parse(fs.readFileSync(path, 'utf8'));

if (!appJson.expo || !appJson.expo.android) {
  console.error('❌ app.json is missing required expo.android fields.');
  process.exit(1);
}

const currentCode = appJson.expo.android.versionCode || 1;
const nextCode = Math.max(currentCode + 1, MIN_VERSION_CODE);

appJson.expo.android.versionCode = nextCode;

fs.writeFileSync(path, JSON.stringify(appJson, null, 2));

console.log(`✅ Android versionCode bumped to: ${nextCode}`);
