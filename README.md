# Guitarbek

Guitarbek is an offline-first guitar training app for the browser and Android. Fretboard Trainer asks you to mark every other occurrence of the red source note. An unsuccessful check reports the total number of errors. Revealing the answer marks correct selections, missing answers, and incorrect selections with distinct symbols.

## Development

Use Node.js 24 and pnpm 12.16.1.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm e2e
```

The Playwright suite serves the production build at `/Guitarbek/` using a static server with no route rewrites. Run `pnpm build` before rerunning browser tests. Use `pnpm format` to format application and test files.

## Project structure

- `src/shared/music.ts` computes standard-tuning pitch classes, valid positions, and symmetric-difference errors.
- `src/features/fretboard-trainer` owns round state transitions and a reusable SVG fretboard with HTML interaction targets.
- `src/app/modules.ts` registers training entry screens, metadata, and configuration. A future module can add its entry to the registry and extend the current result schema with its own module discriminator.
- Zustand coordinates the current UI snapshot. Async repositories store the same revisioned state in Dexie/IndexedDB and native SQLite. Each write atomically commits the round, its attempts, and settings, with revision checks to reject stale writes from another browser tab.
- `src/features/fretboard-trainer/statistics.ts` derives statistics from saved history. Rates use finished rounds as the denominator, average success time uses successful rounds, and training time includes abandoned rounds. Durations measure wall-clock time from start to finish, including interruptions.
- `android/` contains the Capacitor project and native bridge.

The database saves each accepted interaction. An unfinished round resumes with the same source, selection, and checks. Changes to fret count or open strings abandon the current exercise and generate a new one. Web browsers require a user gesture to enter actual fullscreen, so the web focused preference starts with reduced interface chrome and the fullscreen button enters browser fullscreen.

Settings exports a versioned JSON backup containing history and preferences. Import validates the data and preserves existing round IDs. Applying imported preferences requires explicit confirmation. Active exercises stay on the originating device. Android exports through the share sheet. Browser data belongs to its origin and browser profile, and clearing site data removes it.

## Cloud sync

From the repository root, sign into Cloudflare and create the D1 database:

```sh
pnpm dlx wrangler login
pnpm dlx wrangler d1 create guitarbek-sync
```

Copy the returned database ID into `worker/wrangler.jsonc` in place of `REPLACE_WITH_DATABASE_ID`. Keep the binding name `DB`. Run the migration and deploy the Worker:

```sh
pnpm dlx wrangler d1 migrations apply guitarbek-sync --remote --config worker/wrangler.jsonc
pnpm dlx wrangler deploy --config worker/wrangler.jsonc
```

Generate a 64-character key with Node, keep it in your password manager, and paste it into the Wrangler secret prompt:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
pnpm dlx wrangler secret put SYNC_KEY --config worker/wrangler.jsonc
```

Use the Worker URL printed by deploy (for example, `https://guitarbek-sync.YOUR-SUBDOMAIN.workers.dev`). Open **Settings → Cloud sync** in the updated web app and Android app, enter that URL and the same key, and select **Connect**. Verify the setup by finishing a Fretboard Trainer round on one device and selecting **Sync now** on the other after the first device has synced.

The key grants read and write access to synced settings and progress. Keep it out of source code, build variables, and shared links. Each device stores its connection settings locally so sync can resume after restart. To rotate the key, run `wrangler secret put` again and disconnect and reconnect each device with the new key.

Guitarbek syncs on startup, every five minutes while visible and online, and on return to the app or network. Sync includes app settings, custom tunings, tuner preferences, metronome settings and presets, completed Fretboard Trainer rounds, Name the Note scores, Note Finder completions, Workbook progress and practice results, and Training exercises, sets, and workout history. Active rounds, workout sessions, and playback stay on the device. Name the Note, Note Finder, and Workbook practice results start accumulating after this update. If you used Google Drive sync before, start with a device that already has the old history locally or import a JSON backup before syncing.

For an existing Worker, apply the new D1 migration and redeploy with the same commands above before updating the web app and APK. Use the existing database, Worker URL, and key.

## GitHub Pages

1. Push the project to the `main` branch of your GitHub repository.
2. In **Settings → Pages**, choose **GitHub Actions** as the source.
3. In **Actions → Verify and deploy**, choose **Run workflow** and select `main`. Pull requests run verification checks. Deployment starts from a manual run on `main`.

The workflow installs from the frozen pnpm lockfile, runs linting and tests, checks TypeScript, builds the web bundle, and deploys `dist/`. Relative asset URLs and hash routes keep links working under `https://USERNAME.github.io/Guitarbek/#/fretboard`. Use HTTPS in production.

## Android

### Signing APKs published by GitHub Actions

Create a PKCS12 signing key once using JDK 21. In PowerShell:

```powershell
keytool -genkeypair -storetype PKCS12 -keystore "$env:USERPROFILE/guitarbek-signing.p12" -alias guitarbek -keyalg RSA -keysize 2048 -validity 10000
Set-Clipboard -Value ([Convert]::ToBase64String([IO.File]::ReadAllBytes("$env:USERPROFILE/guitarbek-signing.p12")))
```

In **Settings → Secrets and variables → Actions**, add `GUITARBEK_KEYSTORE_BASE64` with the clipboard value and `GUITARBEK_KEYSTORE_PASSWORD` with the password chosen in `keytool`. Clear the clipboard after pasting and back up the keystore and password securely. Use the same keystore on every build. The workflow sets Android's version code to its run number plus one. A rerun of the same workflow run keeps its version code.

When switching from a previous APK signed with a different key, export training history and preferences before uninstalling it. Install the first APK signed with the persistent key, then import the backup. Subsequent APKs signed with that key can update the app in place.

### Building the APK

To build an APK on GitHub, open **Actions → Build Android APK → Run workflow**. The APK uses Android version `1.0.<run number>` and a matching filename, such as `guitarbek-1.0.42.apk`. Successful runs on `main` publish it to GitHub Releases along with an identical copy named `guitarbek.apk` for the permanent URL ending in `/releases/latest/download/guitarbek.apk`.

Install Android Studio with JDK 21 and Android SDK Platform 35. Configure the SDK through Android Studio or `ANDROID_HOME`. Use an up-to-date Android System WebView on the device. The installed app bundles its web assets and stores progress in native SQLite. A network connection may be needed for the first dependency and build downloads.

```sh
pnpm install --frozen-lockfile
pnpm android:sync
pnpm exec cap open android
```

For a debug APK on Windows PowerShell:

```powershell
cd android
.\gradlew.bat assembleDebug
```

On macOS or Linux, run `./gradlew assembleDebug` from `android/`. The APK is under `android/app/build/outputs/apk/debug/`.

For a signed release, open the project in Android Studio and select **Build → Generate Signed Bundle / APK**. Choose **APK** for sideloading or **Android App Bundle** for distribution. Select the `app` module and `release` variant, then create or select a private keystore kept outside the repository. Store signing credentials securely and increment `versionCode` before shipping an update. Re-run `pnpm android:sync` before building whenever web code or Capacitor plugin dependencies change.

See the [Capacitor Android guide](https://capacitorjs.com/docs/v7/android) and [Android command-line building guide](https://developer.android.com/build/building-cmdline).

