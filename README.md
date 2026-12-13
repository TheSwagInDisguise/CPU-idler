# CPU Idler

An idle / incremental game about building a computer from a single transistor up to a reality-simulating kernel. It runs on Android and iOS (via [Capacitor](https://capacitorjs.com)) and in any browser. It also has a built-in **mod menu**.

## Features

- **Tap the CPU** to generate data. Every amount is shown in bytes, from B through KB, MB… up to QB, with critical taps.
- **16 hardware tiers**, from Transistor to Reality Kernel. Buy them in ×1, ×10, ×100 or MAX amounts. Owning 25, 50, 100… of one part doubles its output.
- **About 180 upgrades**: per-hardware multipliers, global boosts, tap power, tap-scaling macros, crit chance, cooling, overclock unlocks, extra job slots and golden-packet luck.
- **Heat and overclocking**: run up to 5 overclock levels for big multipliers. Keep cooling ahead of heat, or **thermal throttling** cuts production to 10% for 20 seconds.
- **Golden packets**: catch one for a lucky payout, a ×7 Compute Frenzy, a ×50 Tap Storm or an instant cooldown.
- **Malware events**: a virus halves production until you purge it by tapping. Purging it pays a bounty.
- **Jobs board**: rotating contracts (compile a kernel, fold a protein, train a language model…) that pay data, timed buffs or wafers.
- **Prestige ("tape-out")**: from 1 TB total you can reset for **silicon wafers** and shrink the process node (180nm → 1Å). Each node gives ×1.5 production and each wafer earned gives +2%.
- **Research tree**: 15 permanent upgrades bought with wafers, including auto-buyers, offline earnings, cheaper hardware and seed funding.
- **About 100 achievements**, each adding a production bonus.
- **Offline progress** with a cap and efficiency you can upgrade. Autosave every 10 seconds and when the app is backgrounded.
- **Statistics**, a choice of number formats (bytes / short / scientific / engineering), sound effects synthesized with WebAudio, haptics, and save export / import.

### Mod menu

Tap the pink **MOD** button. You can hide it in *More → Settings*; tap the version text 5 times to bring it back. Options:

| Group | Options |
|---|---|
| Resources | +1 MB / TB / EB, +1 hour / +1 day of production, ×1000 data, +10 / +1K wafers, set data to 0 |
| Game speed | ×1 to ×100 |
| Multipliers | Production and tap ×1 to ×1B |
| Auto-tapper | Off to 100 taps/sec |
| Toggles | Free shopping, no heat, auto-buy everything, instant jobs, no malware, golden-packet rain |
| Unlocks | +10 or +100 of every hardware, all upgrades, max research, all achievements, max overclock |
| Events | Spawn a golden packet or malware, cool down, frenzy, finish jobs, new contracts, simulate 8h offline, force a tape-out, reset mods |

## Downloads

Every tagged release has these files under **Releases**:

- `CPU-Idler-vX.Y.Z.apk`: install it on Android directly (allow "install unknown apps").
- `CPU-Idler-vX.Y.Z.aab`: an Android App Bundle for the Play Store.
- `CPU-Idler-vX.Y.Z-unsigned.ipa`: sideload it on iOS with AltStore, Sideloadly or a similar tool, which re-signs it with your Apple ID. If you configure iOS signing secrets, a signed `.ipa` is built as well.
- `CPU-Idler-vX.Y.Z-web.zip`: a static web build you can host anywhere.

## Making a release

Do one of the following:

- Push a tag: `git tag v1.0.0 && git push origin v1.0.0`
- Or go to **Actions → Build & Release → Run workflow**, enter a version and leave "Publish a GitHub Release" ticked.

Every push and pull request also builds all platforms. The files are attached to the workflow run as artifacts.

### Optional signing secrets

Set these under *Settings → Secrets and variables → Actions*.

**Android.** Without these secrets, each build is signed with a new throwaway key. That means a new APK won't install over an old one; you have to uninstall first, which loses your save unless you export it.

| Secret | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | `base64 -w0 release.jks` |
| `ANDROID_KEYSTORE_PASSWORD` | keystore password |
| `ANDROID_KEY_ALIAS` | optional, defaults to `cpuidler` |
| `ANDROID_KEY_PASSWORD` | optional, defaults to the keystore password |

To create a keystore: `keytool -genkeypair -keystore release.jks -alias cpuidler -keyalg RSA -keysize 2048 -validity 10000`

**iOS** (optional; the unsigned IPA is always built):

| Secret | Value |
|---|---|
| `IOS_CERT_P12_BASE64` | base64 of your Apple Distribution certificate (.p12) |
| `IOS_CERT_PASSWORD` | .p12 password |
| `IOS_PROVISION_PROFILE_BASE64` | base64 of a provisioning profile for `io.github.cpuidler.game` |
| `IOS_TEAM_ID` | your Apple team ID |
| `IOS_EXPORT_METHOD` | `release-testing` (ad hoc, the default), `app-store-connect` or `enterprise` |

## Development

```bash
npm install
npm run dev       # play in the browser at http://localhost:5173
npm test          # engine unit tests (vitest)
npm run build     # production web build in dist/
```

The native `android/` and `ios/` projects are generated in CI and are not committed. To build locally you need Node 24 or later:

```bash
npm run build
npx cap add android && npx cap add ios
node scripts/patch-native.mjs 1.0.0 1      # version, portrait lock
npx capacitor-assets generate              # icons + splash from assets/
npx cap sync
npx cap open android   # or: npx cap open ios
```

`scripts/render-assets.cjs` renders `public/icon.svg` into the PNG icon and splash sources in `assets/`.

### Code layout

| File | Purpose |
|---|---|
| `src/data.js` | All game content: hardware, upgrades, jobs, research, achievements |
| `src/game.js` | Engine with no DOM code: economy, heat, events, prestige, offline progress |
| `src/ui.js` | Rendering and tab views |
| `src/mod.js` | Mod menu |
| `src/platform.js` | Capacitor haptics, status bar, back button and lifecycle |
| `src/save.js` | Local save, export and import |
| `tests/` | Vitest unit tests for the engine |
