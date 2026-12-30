# RunFit

**GPS Running & Fitness Tracker** — running, gym training, PET preparation, calendar consistency, and performance history.

## Project structure
- `preview/`: browser preview synchronized with the current React implementation.
- `android/`: native Android application source is not yet present; browser GPS cannot provide Android foreground/background tracking.

## Product requirements
- Accurate GPS distance and monotonic-clock timing, with filtering and clear accuracy indicators.
- Free Run, Target Run, and Interval Training. Reaching a target records a milestone and never ends the workout; only manual Finish ends the session.
- Automatic 400 m, 1 km, and 1.6 km milestones and cumulative elapsed times.
- Calendar: green = workout recorded; red = elapsed day after tracking start with no workout; white = before tracking start or future date.
- Calendar date details show all running and gym sessions for that date.
- Target-wise history: fastest, slowest, average, date of each, attempts, and trend. Keep exact target attempts distinct from milestones within longer runs.
- Gym planner and log: body part, exercises, sets, reps, weights, duration, notes, and future plans.
- Persistent data in a user-selected shared internal-storage folder using Android Storage Access Framework. Preserve data across app updates; handle permission recovery without creating duplicates or overwriting data.
- Online services may enhance maps and sync, but workout recording must work offline.

## Preview
Open `preview/index.html` in a browser, or import this repository into Google AI Studio and use the `preview` directory as the web preview.

## Native Android app
- `android/` contains a native Android WebView host, a foreground location service using Fused Location Provider, and a persisted Storage Access Framework folder grant.
- The web build is packaged into the Android app assets by CI. Native GPS location events are bridged into the React tracker.
- Workouts are mirrored to `runfit-backup.json` in the selected shared folder and can be restored on first launch when browser storage is empty.
- Select a persistent folder through the native `RunFitNative.chooseStorageFolder()` bridge. Android may require the user to re-grant folder access after reinstall.
- Route replay remains an interactive SVG replay. Native MP4 export is not implemented in this release.
- Device-level permission, background tracking, OEM battery restrictions, storage recovery, and APK installation still require real-device testing.

## Verification
- `npm test` runs the Node.js domain test suite.
- GitHub Actions builds the root web app, browser preview, and Android debug APK.
