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

## Status
The browser preview supports browser geolocation only. It is not a native Android app and cannot guarantee background GPS while the browser is suspended. Native Android foreground-service GPS, persistent SAF storage, and native MP4 export remain unimplemented and require a Kotlin/Jetpack Compose project. Browser route replay is available for recorded routes; no MP4 export is provided by the browser preview. All GPS results require real-device validation.
