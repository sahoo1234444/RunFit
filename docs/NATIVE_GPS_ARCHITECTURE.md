# RunFit Native Android GPS Architecture

Status: Architecture baseline. This document does not claim that a native Android app or GPS engine has already been implemented.

## 1. Technology decisions

- Language: Kotlin
- UI: Jetpack Compose + Material 3
- Architecture: MVVM, use cases, repositories, dependency injection
- Map engine: MapLibre Native Android
- Location: Google Play services Fused Location Provider, with Android LocationManager fallback where appropriate
- Background tracking: Android foreground service of type location
- Clock: SystemClock.elapsedRealtime() for workout elapsed time
- Persistence: Room for indexed workout data plus durable route-point files in the user-authorized RunFit shared folder
- Video: Android MediaCodec / MediaMuxer pipeline; map frames rendered from the saved route, not screen recording
- Async work: Kotlin coroutines and Flow

MapLibre is the selected map renderer. MapLibre itself does not provide map data or a free unlimited tile service. A compliant tile/style provider must be configured, with attribution and provider usage limits respected.

## 2. Proposed project structure

```
android/
  settings.gradle.kts
  build.gradle.kts
  app/
    build.gradle.kts
    src/main/
      AndroidManifest.xml
      java/com/runfit/
        RunFitApplication.kt
        MainActivity.kt
        core/
          location/LocationProvider.kt
          location/FusedLocationProvider.kt
          location/LocationQualityFilter.kt
          time/WorkoutClock.kt
          storage/RunFitStorageAccess.kt
          storage/RouteFileStore.kt
          permissions/TrackingPermissionCoordinator.kt
        tracking/
          RunTrackingService.kt
          RunTrackingController.kt
          TrackingNotification.kt
          TrackingState.kt
          GpsSample.kt
          AcceptedRoutePoint.kt
          GpsTrackProcessor.kt
          DistanceAccumulator.kt
          SpeedPaceCalculator.kt
          SplitMilestoneEngine.kt
        data/
          db/RunFitDatabase.kt
          db/WorkoutDao.kt
          db/RoutePointDao.kt
          db/WorkoutEntity.kt
          db/RoutePointEntity.kt
          repository/WorkoutRepositoryImpl.kt
          repository/RouteRepositoryImpl.kt
        domain/
          model/Workout.kt
          model/RoutePoint.kt
          model/WorkoutSummary.kt
          usecase/StartRun.kt
          usecase/PauseRun.kt
          usecase/ResumeRun.kt
          usecase/FinishRun.kt
        map/
          RunMapScreen.kt
          MapLibreRouteLayer.kt
          RouteCameraController.kt
        result/
          RunResultScreen.kt
          RouteReplayController.kt
          RouteReplayScreen.kt
        video/
          RouteVideoRenderer.kt
          MapFrameRenderer.kt
          Mp4Encoder.kt
          VideoExportWorker.kt
        ui/
          navigation/
          theme/
      res/
        drawable/
        values/
    src/test/
    src/androidTest/
```

Package name is intentionally provisional until the Android application identity is confirmed.

## 3. Tracking lifecycle

1. User taps Start.
2. App checks location permission and notification permission; it explains background tracking before starting.
3. Tracking controller creates a workout ID and starts RunTrackingService.
4. The service enters foreground mode with a persistent notification.
5. Location provider emits timestamped GPS samples.
6. GpsTrackProcessor validates samples and accepts or rejects them with a recorded reason.
7. Accepted points are appended to durable route storage and exposed through Flow.
8. Distance, speed, pace and split engines consume accepted points.
9. Compose UI and MapLibre render the current location and route.
10. Pause freezes workout time and distance accumulation while preserving the session; resume starts a new active segment.
11. Finish closes the session, flushes pending route writes, computes summary and opens the result screen.

The foreground service owns the tracking lifecycle; a composable screen must never be the only owner of GPS collection.

## 4. GPS validation policy

Each raw sample includes latitude, longitude, horizontal accuracy, provider speed (when available), altitude (when available), and wall-clock timestamp. The processor also records elapsed-realtime timestamp for ordering and duration calculations.

Initial configurable policy:
- Reject invalid coordinates and non-monotonic timestamps.
- Reject samples with horizontal accuracy worse than the configured threshold (initial candidate: 25 m; tune from device testing).
- Ignore duplicate or near-identical stationary noise where movement is below the accuracy-derived noise floor.
- Detect implausible jumps using elapsed time, displacement, accuracy and speed; do not apply a single hard speed threshold without considering sample quality.
- Avoid smoothing away real turns. Keep raw samples separately where practical, and mark accepted/rejected decisions for diagnostics.
- If GPS quality degrades, show a visible weak-signal state and preserve the last valid point; never fabricate a route segment.
- Recalculate cumulative distance from accepted point pairs using geodesic distance, with uncertainty-aware handling of small movements.

No algorithm can guarantee exact distance in tunnels, dense buildings, severe multipath or poor satellite conditions. Accuracy must be measured on real devices and routes.

## 5. Timing and metrics

- Use SystemClock.elapsedRealtime() for active elapsed time, not wall-clock time.
- Track active segments so pause intervals are excluded.
- Derive speed from accepted point displacement and elapsed-realtime delta; compare with provider speed as a quality signal.
- Calculate pace from a stable moving window and expose instantaneous pace separately from average pace.
- Keep distance in metres internally and format units only in UI.
- Record exact milestone timestamps and cumulative distance without ending the run.
- Keep target completion separate from workout termination.

## 6. Persistence and recovery

The user-selected shared folder is the durable export/archive location, for example Documents/RunFit/Routes and Documents/RunFit/Reports. Use Storage Access Framework and persist URI permissions when Android grants them. Do not assume a raw filesystem path or unrestricted access to Documents.

Room provides queryable metadata and an index. Route point data is written in append-friendly chunks to the authorized folder, with periodic flushes and checksums. A session manifest links workout ID, route chunks, schema version and summary.

Recovery rules:
- Flush route points periodically and on pause/finish.
- On process restart, detect an unfinished session and offer recovery.
- Never silently delete or overwrite existing user records.
- If shared-folder access is revoked, retain pending data safely in app-private staging and ask the user to re-authorize the existing RunFit folder; do not create a duplicate.
- Verify copied/read-back data before any migration or repository cutover.

## 7. MapLibre rendering

- Render the configured style with required attribution.
- Draw accepted route points as a GeoJSON LineString.
- Update the line incrementally rather than rebuilding the whole map on every GPS callback.
- Use a current-position symbol and optional accuracy circle.
- Follow the runner with a camera controller; provide a user toggle to stop following.
- Keep map rendering independent from the GPS service so tracking continues if the map screen is closed.
- Cache only within the selected provider's terms.

## 8. Route replay and MP4 export

The result screen offers View Route and Create Route Video.

Replay pipeline:
1. Load the saved route and timing samples.
2. Normalize timestamps and build cumulative distance/speed samples.
3. Fit the route to the video viewport.
4. Interpolate the marker between recorded points for smooth playback, without changing recorded workout statistics.
5. Render map frames with route progress, moving marker, elapsed time, distance and speed overlays.
6. Encode frames using MediaCodec and mux to MP4 using MediaMuxer.
7. Write to Documents/RunFit/Reports through SAF; provide export/share action after successful verification.

Use WorkManager for export jobs that may outlive the result screen. Display progress, cancellation and failure messages. Never call an export complete until the MP4 is finalized and read-back verified.

## 9. Permissions and device behaviour

Declare only permissions required by the target SDK and feature set. Request foreground location first, then background location only when justified by the supported tracking experience and current Android rules. Handle notification permission on applicable Android versions. Start the location foreground service from a visible user action and comply with Android foreground-service restrictions.

Provide a Redmi/Xiaomi device setup guide for battery restrictions, but do not imply that users must disable all battery protections. Test screen-off tracking and process recreation on supported Android versions.

## 10. Test and acceptance criteria

- Stationary phone: no meaningful distance accumulation from GPS drift.
- Known measured route: compare distance against a trusted reference over multiple runs and environments.
- Poor signal: visible warning, no fabricated route.
- Screen off: route points continue to be recorded.
- Pause/resume: paused duration excluded; route segments remain ordered.
- Milestones: 400 m, 1 km, 1.6 km and subsequent splits recorded once, with workout continuing.
- Process death: recoverable unfinished workout with no corrupted route file.
- Storage permission revoked: clear reauthorization path, no duplicate folder and no data loss.
- Route replay: marker follows recorded route and overlays align with timestamps.
- MP4 export: valid playable file, correct duration and verified save location.

## 11. Delivery gates

1. Native project foundation and permission flow.
2. GPS service and raw sample diagnostics.
3. Validated distance and timing engine.
4. MapLibre live route rendering.
5. Durable route persistence and recovery.
6. Splits, target milestones and result summary.
7. Route replay.
8. MP4 export.
9. Real-device accuracy, battery and recovery testing.

Do not call GPS tracking production-ready until the real-device acceptance tests pass.
