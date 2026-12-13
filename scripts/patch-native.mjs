// Patches the generated android/ and ios/ projects after `cap add`.
// Usage: node scripts/patch-native.mjs <versionName> <buildNumber>
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const versionName = process.argv[2] || JSON.parse(readFileSync('package.json', 'utf8')).version;
const build = String(parseInt(process.argv[3] || '1', 10));

function patch(file, fn) {
  if (!existsSync(file)) return;
  const before = readFileSync(file, 'utf8');
  const after = fn(before);
  writeFileSync(file, after);
  console.log(`patched ${file}${before === after ? ' (no change)' : ''}`);
}

// ---------- Android ----------
patch('android/app/build.gradle', s => s
  .replace(/versionCode \d+/, `versionCode ${build}`)
  .replace(/versionName "[^"]*"/, `versionName "${versionName}"`));

patch('android/app/src/main/AndroidManifest.xml', s =>
  s.includes('android:screenOrientation') ? s : s.replace('android:name=".MainActivity"', 'android:name=".MainActivity"\n            android:screenOrientation="portrait"'));

// ---------- iOS ----------
patch('ios/App/App/Info.plist', s => s
  .replace(/<key>UISupportedInterfaceOrientations<\/key>\s*<array>[\s\S]*?<\/array>/,
    '<key>UISupportedInterfaceOrientations</key>\n\t<array>\n\t\t<string>UIInterfaceOrientationPortrait</string>\n\t</array>')
  .replace(/<key>UISupportedInterfaceOrientations~ipad<\/key>\s*<array>[\s\S]*?<\/array>/,
    '<key>UISupportedInterfaceOrientations~ipad</key>\n\t<array>\n\t\t<string>UIInterfaceOrientationPortrait</string>\n\t\t<string>UIInterfaceOrientationPortraitUpsideDown</string>\n\t</array>')
  .replace('<key>UIViewControllerBasedStatusBarAppearance</key>', '<key>UIRequiresFullScreen</key>\n\t<true/>\n\t<key>ITSAppUsesNonExemptEncryption</key>\n\t<false/>\n\t<key>UIViewControllerBasedStatusBarAppearance</key>'));

patch('ios/App/App.xcodeproj/project.pbxproj', s => s
  .replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${versionName};`)
  .replace(/CURRENT_PROJECT_VERSION = [^;]+;/g, `CURRENT_PROJECT_VERSION = ${build};`));
