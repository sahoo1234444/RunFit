import { calculateTargetStats, resetAlarmProgress, dueTimeThreshold, dueDistanceThresholds, validateGymSession } from "./domain.js";
import React, { useMemo, useState, useEffect, useRef } from "react";
import MusicScreen from "./MusicScreen.jsx";
import "./music.css";
import { createRoot } from "react-dom/client";
import { 
  Activity, CalendarDays, Clock3, Dumbbell, Footprints, History, 
  MapPin, Play, Plus, Trophy, Waves, Navigation, Compass, 
  Volume2, VolumeX, Maximize2, Pause, Square, RotateCcw, Music2, 
  CheckCircle, AlertTriangle, Radio, Share2, Target, Timer, 
  Trash2, Edit3, Eye, PlusCircle, MinusCircle, Check, ArrowRight, ArrowLeft, Bell, Settings
} from "lucide-react";
import * as maplibregl from "maplibre-gl";
import "./style.css";

const today = new Date();
const dateKey = (d) => {
  const date = d instanceof Date ? d : new Date(d);
  return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
};

const initialWorkouts = [
  { 
    id: "w1", date: "2026-12-29", type: "Run", title: "Target Run (1.6 KM)", 
    distance: 1.6, duration: 402, note: "Steady target run", source: "GPS", route: [], splits: [] 
  },
  { 
    id: "w2", date: "2026-12-27", type: "Gym", title: "Chest Workout", 
    bodyPart: "Chest", duration: 2700, note: "Bench press, incline press, fly",
    exercises: [
      { name: "Bench Press", sets: [{ reps: 12, weight: 40 }, { reps: 10, weight: 45 }] }
    ]
  },
  { 
    id: "w3", date: "2026-12-26", type: "Run", title: "Free Run", 
    distance: 5.0, duration: 1725, note: "5 km continuous", source: "GPS", route: [], splits: [] 
  }
];

const sampleAttempts = [
  { date: "2026-12-22", seconds: 402 },
  { date: "2026-12-18", seconds: 372 },
  { date: "2026-12-14", seconds: 438 },
  { date: "2026-12-10", seconds: 415 },
  { date: "2026-12-05", seconds: 525 }
];

const muscleIcons = ["◉", "▤", "◈", "◌", "◍", "⬟", "◎", "↗", "✦"];
const muscleGroups = ["Chest", "Back", "Shoulders", "Biceps", "Triceps", "Legs", "Abs", "Cardio", "Custom"];

const fmt = (s) => {
  const n = Math.max(0, Math.round(s || 0));
  const hrs = Math.floor(n / 3600);
  const mins = Math.floor((n % 3600) / 60);
  const secs = n % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
};

const pace = (seconds, km) => km > 0 ? fmt(seconds / km) + " /km" : "—";
const speedKmh = (seconds, km) => seconds > 0 ? (km / (seconds / 3600)).toFixed(1) : "0.0";

function getDistanceFromLatLonInKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function App() {
  const storageLoadFailedRef = useRef(false);
  const [tab, setTab] = useState("Overview");
  const [musicNowPlaying, setMusicNowPlaying] = useState(() => { try { return JSON.parse(localStorage.getItem("runfit_music_now") || "null"); } catch { return null; } });
  
  // Persistent workouts state
  const [workouts, setWorkouts] = useState(() => {
    try {
      const saved = localStorage.getItem("runfit_workouts");
      if (!saved && window.RunFitNative?.loadBackup) {
        const nativeBackup = window.RunFitNative.loadBackup();
        if (nativeBackup) {
          const parsed = JSON.parse(nativeBackup);
          if (Array.isArray(parsed)) return parsed;
          if (Array.isArray(parsed.workouts)) return parsed.workouts;
        }
      }
      const value = saved ? JSON.parse(saved) : [];
      if (!Array.isArray(value)) { storageLoadFailedRef.current = true; return []; }
      return value;
    } catch (e) {
      console.error("Unable to load saved RunFit workouts", e);
      storageLoadFailedRef.current = true;
      return [];
    }
  });

  const [storageError, setStorageError] = useState("");
  useEffect(() => {
    window.RunFitNative?.requestNotificationPermission?.();
  }, []);

  useEffect(() => {
    if (!window.RunFitNative?.storageStatus) return;
    const status = window.RunFitNative.storageStatus();
    if (status !== "ready") setStorageError("RunFit shared storage needs setup or permission recovery. Select the existing RunFit folder (or its Documents parent) to reconnect without creating duplicates.");
  }, []);
  useEffect(() => {
    const syncNativeBackup = () => {
      if (window.RunFitNative?.hasStorageFolder?.()) {
        const ok = window.RunFitNative.saveBackup(JSON.stringify({ version: 1, workouts }));
        setStorageError(ok ? "" : "Android shared-folder backup failed. Check folder permission and available storage.");
      }
    };
    window.addEventListener("runfit-storage-ready", syncNativeBackup);
    return () => window.removeEventListener("runfit-storage-ready", syncNativeBackup);
  }, [workouts]);

  useEffect(() => {
    if (storageLoadFailedRef.current) {
      setStorageError("Saved workout data could not be read. It has been protected from automatic overwrite. Recover the original data before continuing.");
      return;
    }
    try {
      localStorage.setItem("runfit_workouts", JSON.stringify(workouts));
      if (window.RunFitNative?.hasStorageFolder?.() && !window.RunFitNative.saveBackup(JSON.stringify({ version: 1, workouts }))) {
        setStorageError("Android shared-folder backup failed. Check folder permission and available storage.");
      } else setStorageError("");
    } catch (e) {
      console.error("Unable to save RunFit workouts", e);
      setStorageError("Workout storage is unavailable or full. Your latest changes may not persist.");
    }
  }, [workouts]);

  const [selectedDate, setSelectedDate] = useState(dateKey(new Date()));
  const [calendarMonth, setCalendarMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [historyTarget, setHistoryTarget] = useState("1.6");

  // RUNNING SCREEN MODE: "Landing", "Wizard", "Active"
  const [runMode, setRunMode] = useState("Landing");
  const [activeRunType, setActiveRunType] = useState("Normal");

  // 3-Step Target Run Wizard State
  const [wizardStep, setWizardStep] = useState(1);
  const [targetTypeChoice, setTargetTypeChoice] = useState("Distance");
  const [distanceInputVal, setDistanceInputVal] = useState("1.6");
  const [distanceUnit, setDistanceUnit] = useState("km");
  const [timeMinutesVal, setTimeMinutesVal] = useState("15");

  // Multiple Interval Alarms State
  const [alarms, setAlarms] = useState([
    { id: "a1", type: "Time", intervalSeconds: 300, label: "Every 5 minutes", enabled: true, speech: true, vibration: true, lastTriggered: 0 },
    { id: "a2", type: "Distance", intervalKm: 1.0, label: "Every 1 KM", enabled: true, speech: true, vibration: true, lastTriggeredKm: 0 }
  ]);
  const [newAlarmType, setNewAlarmType] = useState("Time");
  const [newAlarmVal, setNewAlarmVal] = useState("2");

  // Gym state
  const [gymPart, setGymPart] = useState("Chest");
  const [gymNote, setGymNote] = useState("Bench press, incline press, cable fly");
  const [showGym, setShowGym] = useState(false);

  // Live Run State
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [distance, setDistance] = useState(0);
  const [routeCoordinates, setRouteCoordinates] = useState([]);
  const [currentLocation, setCurrentLocation] = useState(null);
  const [gpsStatus, setGpsStatus] = useState("Waiting for GPS Fix"); // Permission Denied, Location Services Disabled, Waiting for GPS Fix, GPS Signal Weak, GPS Ready
  const [gpsAccuracy, setGpsAccuracy] = useState(null);
  const [mapTileStatus, setMapTileStatus] = useState("Waiting");
  const [mapRetryKey, setMapRetryKey] = useState(0);
  const [followUser, setFollowUser] = useState(true);
  const [splits, setSplits] = useState([]);
  const [targetReached, setTargetReached] = useState(false);
  const [targetReachedDuration, setTargetReachedDuration] = useState(null);
  const [alertMessage, setAlertMessage] = useState("");

  // Result state
  const [completedWorkout, setCompletedWorkout] = useState(null);
  const [showResultModal, setShowResultModal] = useState(false);

  // Manual Activity Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [activityTypeChoice, setActivityTypeChoice] = useState("Run");
  const [editingActivityId, setEditingActivityId] = useState(null);
  const [manualDist, setManualDist] = useState("3.0");
  const [manualDurationMins, setManualDurationMins] = useState("18");
  const [manualNote, setManualNote] = useState("Manual road run");
  const [gymBodyPart, setGymBodyPart] = useState("Chest");
  const [gymSessionTitle, setGymSessionTitle] = useState("Chest Strength");
  const [gymDurationMins, setGymDurationMins] = useState("45");
  const [gymExercises, setGymExercises] = useState([
    { name: "Bench Press", sets: [{ reps: 10, weight: 40 }, { reps: 10, weight: 45 }] }
  ]);
  const [viewingActivity, setViewingActivity] = useState(null);
  const [deletingActivityId, setDeletingActivityId] = useState(null);

  const watchIdRef = useRef(null);
  const gpsStartPendingRef = useRef(false);
  const gpsConnectPendingRef = useRef(false);
  const pendingRunModeRef = useRef("Normal");
  const timerRef = useRef(null);
  const lastAcceptedPointRef = useRef(null);
  const elapsedBaseRef = useRef(0);
  const elapsedStartedAtRef = useRef(null);
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);

  useEffect(() => { const sync = (event) => setMusicNowPlaying(event.detail || null); window.addEventListener("runfit-music-now-playing", sync); return () => window.removeEventListener("runfit-music-now-playing", sync); }, []);
  const stats = useMemo(() => calculateTargetStats(workouts, Number(historyTarget)), [workouts, historyTarget]);

  const selectedWorkoutsForDate = workouts.filter(w => w.date === selectedDate);
  const dashboardStats = useMemo(() => {
    const now = new Date();
    const todayKey = dateKey(now);
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    const startKey = dateKey(monday);
    const week = workouts.filter(w => w.date >= startKey && w.date <= todayKey);
    const runs = week.filter(w => w.type === "Run");
    const gyms = week.filter(w => w.type === "Gym");
    const distanceKm = runs.reduce((sum, w) => sum + (Number(w.distance) || 0), 0);
    const durationSecs = runs.reduce((sum, w) => sum + (Number(w.duration) || 0), 0);
    const validPaces = workouts.filter(w => w.type === "Run" && Number(w.distance) > 0 && Number(w.duration) > 0);
    const best = validPaces.length ? Math.min(...validPaces.map(w => Number(w.duration) / Number(w.distance))) : null;
    return { distanceKm, durationSecs, gymCount: gyms.length, bestPace: best };
  }, [workouts]);

  const activeTargetDetails = useMemo(() => {
    if (targetTypeChoice === "Distance") {
      const num = Number(distanceInputVal);
      const kmVal = distanceUnit === "m" ? num / 1000 : num;
      return { type: "Distance", label: `${num} ${distanceUnit}`, value: kmVal };
    } else {
      const mins = Number(timeMinutesVal);
      return { type: "Time", label: `${mins} minutes`, value: mins };
    }
  }, [targetTypeChoice, distanceInputVal, distanceUnit, timeMinutesVal]);

  useEffect(() => {
    const onNativeLocation = (event) => {
      const receivedAt = Number(event.detail?.timestamp) || Date.now();
      const { lat, lng, accuracy } = event.detail || {};
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      const measuredAccuracy = Number(accuracy) || 999;
      setCurrentLocation({ lat, lng, accuracy: measuredAccuracy });
      setGpsAccuracy(Math.round(measuredAccuracy));
      setGpsStatus(measuredAccuracy > 35 ? "GPS Signal Weak" : "GPS Ready");
      if (!running || paused || measuredAccuracy > 35) return;
      const point = [lng, lat];
      const previous = lastAcceptedPointRef.current;
      if (!previous) {
        lastAcceptedPointRef.current = { point, timestamp: receivedAt };
        setRouteCoordinates(prev => prev.length ? prev : [point]);
        return;
      }
      const deltaKm = getDistanceFromLatLonInKm(previous.point[1], previous.point[0], lat, lng);
      const deltaSeconds = Math.max(0.1, (receivedAt - previous.timestamp) / 1000);
      const deltaMeters = deltaKm * 1000;
      // Ignore stationary GPS drift: require movement beyond both a fixed floor
      // and the reported GPS uncertainty before adding distance to the workout.
      const movementFloorMeters = Math.max(5, measuredAccuracy * 1.5);
      const speedMps = deltaMeters / deltaSeconds;
      if (deltaMeters < movementFloorMeters || deltaSeconds < 2 || deltaKm > 0.15 || speedMps > 8) return;
      lastAcceptedPointRef.current = { point, timestamp: receivedAt };
      setDistance(value => Number((value + deltaKm).toFixed(4)));
      setRouteCoordinates(prev => [...prev, point]);
    };
    window.addEventListener("runfit-native-location", onNativeLocation);
    return () => window.removeEventListener("runfit-native-location", onNativeLocation);
  }, [running, paused]);

  // Initialize MapLibre Map
  useEffect(() => {
    if (tab === "Run" && runMode === "Active" && mapContainerRef.current && !mapRef.current) {
      try {
        const map = new maplibregl.Map({
          container: mapContainerRef.current,
          style: {
            version: 8,
            sources: {
              'runfit-voyager': {
                type: 'raster',
                tiles: [
                  'https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png'
                ],
                tileSize: 256,
                maxzoom: 19,
                attribution: '&copy; OpenStreetMap contributors &copy; CARTO'
              }
            },
            layers: [{ id: 'runfit-voyager-layer', type: 'raster', source: 'runfit-voyager', minzoom: 0, maxzoom: 19 }]
          },
          center: currentLocation ? [currentLocation.lng, currentLocation.lat] : [0, 0],
          zoom: currentLocation ? 15 : 2
        });

        map.on('load', () => {
          setMapTileStatus("Loaded");
          map.addSource('route', {
            type: 'geojson',
            data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [] } }
          });
          map.addLayer({
            id: 'route-casing', type: 'line', source: 'route',
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: { 'line-color': '#ffffff', 'line-width': 9, 'line-opacity': 0.95 }
          });
          map.addLayer({
            id: 'route-layer', type: 'line', source: 'route',
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: { 'line-color': '#1685e8', 'line-width': 5, 'line-opacity': 1 }
          });
        });

        map.on('error', (e) => setMapTileStatus("Error"));
        mapRef.current = map;
      } catch (e) {
        setMapTileStatus("Error");
      }
    }

    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markerRef.current = null;
      }
    };
  }, [tab, runMode, mapRetryKey]);

  const retryMapTiles = () => {
    setMapTileStatus("Retrying");
    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }
    setMapRetryKey(value => value + 1);
  };

  useEffect(() => {
    if (!mapRef.current) return;
    const map = mapRef.current;
    if (currentLocation) {
      const { lng, lat } = currentLocation;
      if (!markerRef.current) {
        const el = document.createElement('div');
        el.style.width = '24px';
        el.style.height = '24px';
        el.style.borderRadius = '50%';
        el.style.backgroundColor = '#bef264';
        el.style.border = '3px solid #0c110f';
        el.style.boxShadow = '0 0 12px rgba(190,242,100,0.8)';
        markerRef.current = new maplibregl.Marker({ element: el }).setLngLat([lng, lat]).addTo(map);
      } else {
        markerRef.current.setLngLat([lng, lat]);
      }
      if (followUser) map.easeTo({ center: [lng, lat], zoom: 16, duration: 600 });
    }
    if (map.getSource('route')) {
      map.getSource('route').setData({
        type: 'Feature', properties: {},
        geometry: { type: 'LineString', coordinates: routeCoordinates }
      });
    }
  }, [currentLocation, routeCoordinates, followUser]);

  // Workout Timer & Alarms Execution
  useEffect(() => {
    if (running && !paused) {
      timerRef.current = setInterval(() => {
        if (elapsedStartedAtRef.current === null) return;
        const nextElapsed = elapsedBaseRef.current + Math.floor((performance.now() - elapsedStartedAtRef.current) / 1000);
        setElapsed(nextElapsed);
        alarms.filter(a => a.enabled && a.type === "Time").forEach(alarm => {
          const intervalSecs = Number(alarm.intervalSeconds) || 300;
          const triggeredAt = dueTimeThreshold(nextElapsed, intervalSecs, alarm.lastTriggered);
          if (triggeredAt !== null) {
            setAlarms(prev => prev.map(item => item.id === alarm.id ? { ...item, lastTriggered: triggeredAt } : item));
            triggerAlarmNotification("Time Alarm: " + alarm.label + " reached (" + fmt(nextElapsed) + ")", alarm);
          }
        });
      }, 250);
    } else {
      clearInterval(timerRef.current);
    }
    return () => clearInterval(timerRef.current);
  }, [running, paused, alarms]);

  // Distance alarms & milestones
  useEffect(() => {
    if (!running || paused) return;

    const milestoneDefs = [
      { name: "400 m", km: 0.4 },
      { name: "1 KM", km: 1.0 },
      { name: "1.6 KM", km: 1.6 },
      { name: "2 KM", km: 2.0 },
      { name: "3 KM", km: 3.0 },
      { name: "5 KM", km: 5.0 },
      { name: "10 KM", km: 10.0 }
    ];

    milestoneDefs.forEach(m => {
      if (distance >= m.km && !splits.some(s => s.milestone === m.name)) {
        const newSplit = { milestone: m.name, time: fmt(elapsed), elapsed };
        setSplits(prev => [...prev, newSplit]);
        triggerAlarmNotification(`Milestone: ${m.name} completed in ${fmt(elapsed)}!`, { speech: true, vibration: true });
      }
    });

    alarms.filter(a => a.enabled && a.type === "Distance").forEach(alarm => {
      const intervalKm = Number(alarm.intervalKm) || 1.0;
      const due = dueDistanceThresholds(distance, intervalKm, alarm.lastTriggeredKm);
      due.forEach(nextThreshold => triggerAlarmNotification("Distance Alarm: " + alarm.label + " passed (" + nextThreshold.toFixed(2) + " km)", alarm));
      if (due.length) setAlarms(prev => prev.map(item => item.id === alarm.id ? { ...item, lastTriggeredKm: due[due.length - 1] } : item));
    });

    if (activeRunType === "Target" && !targetReached) {
      if (activeTargetDetails.type === "Distance" && distance >= activeTargetDetails.value) {
        setTargetReached(true);
        setTargetReachedDuration(elapsed);
        triggerAlarmNotification(`Target Reached! ${activeTargetDetails.label} completed successfully!`, { speech: true, vibration: true });
      } else if (activeTargetDetails.type === "Time" && (elapsed / 60) >= activeTargetDetails.value) {
        setTargetReached(true);
        setTargetReachedDuration(Math.round(activeTargetDetails.value * 60));
        triggerAlarmNotification(`Target Reached! Time goal of ${activeTargetDetails.label} completed!`, { speech: true, vibration: true });
      }
    }
  }, [distance, elapsed, running, paused, activeRunType, activeTargetDetails, targetReached, splits, alarms]);

  const triggerAlarmNotification = (msg, alarmSettings = { speech: true, vibration: true }) => {
    setAlertMessage(msg);
    if (alarmSettings.speech && 'speechSynthesis' in window) {
      try {
        const utterance = new SpeechSynthesisUtterance(msg);
        window.speechSynthesis.speak(utterance);
      } catch (e) {}
    }
    if (alarmSettings.vibration && 'vibrate' in navigator) {
      try { navigator.vibrate([200, 100, 200]); } catch (e) {}
    }
    window.clearTimeout(triggerAlarmNotification.timeoutId);
    triggerAlarmNotification.timeoutId = window.setTimeout(() => setAlertMessage(""), 5000);
  };

  // SINGLE CONNECT GPS BUTTON HANDLER (Handles permission, recovery, location services check, and GPS provider start)
  const connectGpsAction = () => {
    setGpsStatus("Waiting for GPS Fix");
    if (window.RunFitNative?.startTracking) {
      const started = window.RunFitNative.startTracking();
      if (!started) {
        gpsConnectPendingRef.current = true;
        setAlertMessage("Allow location access in the Android permission prompt to connect GPS.");
        return;
      }
      gpsConnectPendingRef.current = false;
      setAlertMessage("");
      return;
    }
    if (!navigator.geolocation) {
      setGpsStatus("Location Services Disabled");
      setAlertMessage("Geolocation is unavailable. Open Android app permissions and allow location access.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude, accuracy } = position.coords;
        setGpsAccuracy(Math.round(accuracy));
        setGpsStatus(accuracy > 60 ? "GPS Signal Weak" : "GPS Ready");
        setCurrentLocation({ lng: longitude, lat: latitude, accuracy });
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) setGpsStatus("Permission Denied");
        else if (error.code === error.POSITION_UNAVAILABLE) setGpsStatus("Location Services Disabled");
        else setGpsStatus("Waiting for GPS Fix");
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  // Start/restart only the location watcher. Resume never resets workout state.
  const startGpsWatch = () => {
    if (window.RunFitNative?.startTracking) {
      const started = window.RunFitNative.startTracking();
      if (!started) { setGpsStatus("Permission Denied"); setAlertMessage("Allow precise location permission to start native GPS tracking."); return false; }
      setGpsStatus("Waiting for GPS Fix");
      return true;
    }
    if (!navigator.geolocation) {
      setGpsStatus("Location Services Disabled");
      setAlertMessage("GPS is unavailable in this browser. Use a secure HTTPS page.");
      return false;
    }
    if (watchIdRef.current !== null) navigator.geolocation.clearWatch(watchIdRef.current);
    setGpsStatus("Waiting for GPS Fix");
    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const { latitude, longitude, accuracy } = position.coords;
        const timestamp = Number(position.timestamp) || Date.now();
        setGpsAccuracy(Math.round(accuracy));
        setGpsStatus(accuracy > 50 ? "GPS Signal Weak" : "GPS Ready");
        setCurrentLocation({ lng: longitude, lat: latitude, accuracy });
        if (accuracy > 50) return;
        const point = [longitude, latitude];
        const previous = lastAcceptedPointRef.current;
        if (!previous) {
          lastAcceptedPointRef.current = { point, timestamp };
          setRouteCoordinates(prev => prev.length ? prev : [point]);
          return;
        }
        const deltaKm = getDistanceFromLatLonInKm(previous.point[1], previous.point[0], latitude, longitude);
        const deltaSeconds = Math.max(0.1, (timestamp - previous.timestamp) / 1000);
        const speedMps = (deltaKm * 1000) / deltaSeconds;
        if (deltaKm < 0.001 || deltaKm > 0.15 || speedMps > 15) return;
        lastAcceptedPointRef.current = { point, timestamp };
        setDistance(value => Number((value + deltaKm).toFixed(4)));
        setRouteCoordinates(prev => [...prev, point]);
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          setGpsStatus("Permission Denied");
          setRunning(false);
          setPaused(false);
          setRunMode("Landing");
          elapsedStartedAtRef.current = null;
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          setGpsStatus("Location Services Disabled");
        } else setGpsStatus("Waiting for GPS Fix");
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
    );
    return true;
  };

  const startNormalRun = (mode = "Normal") => {
    if (!window.RunFitNative?.startTracking && !navigator.geolocation) {
      setGpsStatus("Location Services Disabled");
      setAlertMessage("GPS is unavailable in this browser.");
      return;
    }
    setAlertMessage("");
    setActiveRunType(mode);
    setRunning(true);
    setRunMode("Active");
    setPaused(false);
    setElapsed(0);
    elapsedBaseRef.current = 0;
    elapsedStartedAtRef.current = performance.now();
    setDistance(0);
    setRouteCoordinates([]);
    lastAcceptedPointRef.current = null;
    setSplits([]);
    setTargetReached(false);
    setTargetReachedDuration(null);
    setAlarms(prev => resetAlarmProgress(prev));
    if (!startGpsWatch()) {
      setRunning(false);
      setRunMode("Landing");
      if (window.RunFitNative?.startTracking) {
        gpsStartPendingRef.current = true;
        pendingRunModeRef.current = mode;
        setAlertMessage("Grant location permission. RunFit will start tracking automatically when permission is approved.");
      }
    }
  };

  useEffect(() => {
    const onLocationPermission = (event) => {
      const granted = Boolean(event.detail?.granted);
      if (granted && gpsStartPendingRef.current) {
        gpsStartPendingRef.current = false;
        startNormalRun(pendingRunModeRef.current);
      } else if (granted && gpsConnectPendingRef.current) {
        gpsConnectPendingRef.current = false;
        const started = window.RunFitNative?.startTracking?.();
        if (!started) {
          setGpsStatus("Permission Denied");
          setAlertMessage("Android did not start GPS tracking. Check location permission and device location settings.");
        } else {
          setGpsStatus("Waiting for GPS Fix");
          setAlertMessage("");
        }
      } else if (!granted) {
        gpsStartPendingRef.current = false;
        gpsConnectPendingRef.current = false;
        setGpsStatus("Permission Denied");
        setAlertMessage("Location permission was not granted. Allow precise location to track your run.");
      }
    };
    window.addEventListener("runfit-location-permission", onLocationPermission);
    return () => window.removeEventListener("runfit-location-permission", onLocationPermission);
  });

  const confirmAndStartTargetRun = () => {
    if (!Number.isFinite(activeTargetDetails.value) || activeTargetDetails.value <= 0) {
      setAlertMessage("Enter a target greater than zero before starting.");
      return;
    }
    startNormalRun("Target");
  };

  const pauseRun = () => {
    if (!running || paused) return;
    if (elapsedStartedAtRef.current !== null) {
      elapsedBaseRef.current += Math.floor((performance.now() - elapsedStartedAtRef.current) / 1000);
      setElapsed(elapsedBaseRef.current);
      elapsedStartedAtRef.current = null;
    }
    setPaused(true);
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    window.RunFitNative?.stopTracking?.();
    lastAcceptedPointRef.current = null;
  };

  const resumeRun = () => {
    if (!running || !paused) return;
    if (!startGpsWatch()) return;
    elapsedStartedAtRef.current = performance.now();
    setPaused(false);
  };

  const finishRun = () => {
    if (!running) return;
    if (watchIdRef.current !== null) {
      try { navigator.geolocation.clearWatch(watchIdRef.current); } catch (_) {}
      watchIdRef.current = null;
    }
    try { window.RunFitNative?.stopTracking?.(); } catch (_) {}
    if (elapsedStartedAtRef.current !== null) {
      elapsedBaseRef.current += Math.floor((performance.now() - elapsedStartedAtRef.current) / 1000);
      elapsedStartedAtRef.current = null;
    }
    const finalDuration = elapsedBaseRef.current;
    const isTargetRun = activeRunType === "Target";
    const hasGpsDistance = routeCoordinates.length >= 2 && distance > 0;
    const titleStr = isTargetRun ? "Target Run (" + activeTargetDetails.label + ")" : "Normal Free Run";
    const newWorkout = {
      id: "run_" + (globalThis.crypto?.randomUUID?.() || (Date.now() + "_" + Math.random().toString(36).slice(2))),
      date: dateKey(new Date()),
      type: "Run",
      title: titleStr,
      distance: hasGpsDistance ? distance : 0,
      duration: finalDuration,
      note: hasGpsDistance ? "GPS Run · " + splits.length + " splits" : "Timed run · GPS distance unavailable",
      source: hasGpsDistance ? "GPS" : "Timer",
      route: hasGpsDistance ? routeCoordinates : [],
      splits: hasGpsDistance ? splits : [],
      targetType: isTargetRun ? activeTargetDetails.type : null,
      targetValue: isTargetRun ? activeTargetDetails.value : null,
      targetLabel: isTargetRun ? activeTargetDetails.label : null,
      targetReached: isTargetRun && targetReached,
      targetReachedDuration: isTargetRun && targetReached ? targetReachedDuration : null
    };
    setRunning(false);
    setPaused(false);
    setRunMode("Landing");
    if (finalDuration > 0) {
      setWorkouts(prev => [newWorkout, ...prev]);
      setSelectedDate(newWorkout.date);
      setCompletedWorkout(newWorkout);
      setShowResultModal(true);
      setAlertMessage(hasGpsDistance ? "" : "Run saved with duration. GPS distance was unavailable, so distance and route remain zero/empty.");
    } else {
      setAlertMessage("Run ended before the timer recorded any duration; nothing was saved.");
    }
    setWizardStep(1);
    elapsedBaseRef.current = 0;
    lastAcceptedPointRef.current = null;
  };

  // Alarm management helpers
  const toggleAlarm = (id) => {
    setAlarms(prev => prev.map(a => a.id === id ? { ...a, enabled: !a.enabled } : a));
  };

  const deleteAlarm = (id) => {
    setAlarms(prev => prev.filter(a => a.id !== id));
  };

  const toggleAlarmSetting = (id, setting) => {
    setAlarms(prev => prev.map(alarm => alarm.id === id ? { ...alarm, [setting]: !alarm[setting] } : alarm));
  };

  const addCustomAlarm = () => {
    const val = Number(newAlarmVal);
    if (!Number.isFinite(val) || val <= 0) {
      setAlertMessage("Alarm interval must be greater than zero.");
      return;
    }
    const duplicate = alarms.some(a => a.type === newAlarmType && (
      newAlarmType === "Time" ? a.intervalSeconds === Math.round(val * 60) : Math.abs((a.intervalKm || 0) - val) < 0.000001
    ));
    if (duplicate) {
      setAlertMessage("That alarm interval already exists.");
      return;
    }
    if (newAlarmType === "Time") {
      const secs = Math.round(val * 60);
      setAlarms(prev => [...prev, { id: "a_" + (globalThis.crypto?.randomUUID?.() || Date.now()), type: "Time", intervalSeconds: secs, label: "Every " + val + " min", enabled: true, speech: true, vibration: true, lastTriggered: 0 }]);
    } else {
      setAlarms(prev => [...prev, { id: "a_" + (globalThis.crypto?.randomUUID?.() || Date.now()), type: "Distance", intervalKm: val, label: "Every " + val + " km", enabled: true, speech: true, vibration: true, lastTriggeredKm: 0 }]);
    }
    setNewAlarmVal("");
  };

  // Calendar manual activity handlers
  const openAddModalForDate = (dateStr, type = "Run", bodyPart = "Chest") => {
    setSelectedDate(dateStr);
    setEditingActivityId(null);
    setActivityTypeChoice(type);
    setGymBodyPart(bodyPart);
    setGymSessionTitle(bodyPart + " Workout");
    setGymDurationMins("45");
    setGymExercises([{ name: "", sets: [{ reps: 10, weight: 0 }] }]);
    setManualDist("3.0");
    setManualDurationMins("18");
    setManualNote("Manual road run");
    setShowAddModal(true);
  };

  const openEditModal = (act) => {
    setEditingActivityId(act.id);
    setSelectedDate(act.date);
    setActivityTypeChoice(act.type);
    if (act.type === "Run") {
      setManualDist(String(act.distance || 1.0));
      setManualDurationMins(String(Math.round((act.duration || 300) / 60)));
      setManualNote(act.note || "");
    } else {
      setGymBodyPart(act.bodyPart || "Chest");
      setGymSessionTitle(act.title || "Gym Session");
      setGymDurationMins(String(Math.round((act.duration || 2700) / 60)));
      setGymExercises(act.exercises ? JSON.parse(JSON.stringify(act.exercises)) : []);
    }
    setShowAddModal(true);
  };

  const executeDeleteActivity = () => {
    if (!deletingActivityId) return;
    const id = deletingActivityId;
    setWorkouts(prev => prev.filter(w => w.id !== id));
    setViewingActivity(current => current?.id === id ? null : current);
    setDeletingActivityId(null);
  };

  const saveManualActivity = () => {
    if (activityTypeChoice === "Run") {
      const distNum = Number(manualDist);
      const durationMins = Number(manualDurationMins);
      if (!Number.isFinite(distNum) || distNum <= 0 || !Number.isFinite(durationMins) || durationMins <= 0) {
        setAlertMessage("Enter a valid distance and duration greater than zero.");
        return;
      }
      const durSecs = durationMins * 60;
      const existingRun = editingActivityId ? workouts.find(w => w.id === editingActivityId) : null;
      const runItem = {
        ...(existingRun || {}),
        id: editingActivityId || ("run_m_" + (globalThis.crypto?.randomUUID?.() || Date.now())),
        date: selectedDate,
        type: "Run",
        title: existingRun?.title || "Manual Run Entry",
        distance: distNum,
        duration: durSecs,
        note: manualNote,
        source: existingRun?.source || "Manual",
        route: existingRun?.route || [],
        splits: existingRun?.splits || [],
        targetType: existingRun?.targetType ?? null,
        targetValue: existingRun?.targetValue ?? null,
        targetLabel: existingRun?.targetLabel ?? null,
        targetReached: existingRun?.targetReached ?? false
      };
      if (editingActivityId) {
        setWorkouts(prev => prev.map(w => w.id === editingActivityId ? runItem : w));
      } else {
        setWorkouts(prev => [runItem, ...prev]);
      }
    } else {
      const durationMins = Number(gymDurationMins);
      if (!Number.isFinite(durationMins) || durationMins <= 0) {
        setAlertMessage("Gym duration must be greater than zero.");
        return;
      }
      const durSecs = durationMins * 60;
      const cleanedExercises = gymExercises.map(ex => ({ name: String(ex.name || "").trim(), sets: (ex.sets || []).map(set => ({ reps: Number(set.reps), weight: Number(set.weight) })) }));
      if (!validateGymSession(gymSessionTitle, cleanedExercises, durationMins)) {
        setAlertMessage("Enter a session title, exercise names, positive reps and valid weights.");
        return;
      }
      const gymItem = {
        id: editingActivityId || ("gym_" + (globalThis.crypto?.randomUUID?.() || Date.now())),
        date: selectedDate,
        type: "Gym",
        title: gymSessionTitle,
        bodyPart: gymBodyPart,
        duration: durSecs,
        note: `${gymBodyPart} session with ${gymExercises.length} exercises`,
        exercises: cleanedExercises
      };
      if (editingActivityId) {
        setWorkouts(prev => prev.map(w => w.id === editingActivityId ? gymItem : w));
      } else {
        setWorkouts(prev => [gymItem, ...prev]);
      }
    }
    setShowAddModal(false);
  };

  const nav = [
    ["Overview", Activity], ["Calendar", CalendarDays], ["Run", Footprints],
    ["Gym", Dumbbell], ["History", History], ["Music", Music2]
  ];

  return <div className="shell">
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark"><Waves size={22}/></div>
        <div><b>RunFit</b><small>GPS • MASTER SYSTEM</small></div>
      </div>
      <div className="nav-label">WORKSPACE</div>
      {nav.map(([name, Icon]) => (
        <button key={name} className={tab === name ? "nav active" : "nav"} onClick={() => setTab(name)}>
          <Icon size={18}/>{name}
        </button>
      ))}
      <div className="side-bottom">
        <div className="sync-dot"/> GPS: {gpsStatus} <small>Native GPS when installed on Android</small>
        {window.RunFitNative?.chooseStorageFolder && <button className="secondary" style={{ marginTop: "10px", width: "100%", fontSize: "10px", padding: "8px" }} onClick={() => window.RunFitNative.chooseStorageFolder()}>{window.RunFitNative.hasStorageFolder() ? "Change RunFit storage folder" : "Set up / reconnect RunFit storage"}</button>}
      </div>
    </aside>

    <main className="main">
      {storageError && <div role="alert" style={{ margin: "12px 24px", padding: "10px 14px", borderRadius: "10px", background: "#3b2020", color: "#ffd0d0" }}>{storageError}</div>}
      <header className="topbar">
        <div>
          <div className="eyebrow">YOUR FITNESS COMMAND CENTRE</div>
          <h1>{tab === "Run" ? (running ? "Live Workout" : "Running Screen") : tab}</h1>
        </div>
        <div className="top-actions">
          <span className="status"><span/> GPS: {gpsStatus}</span>
          <button className="avatar">RF</button>
        </div>
      </header>

      {tab === "Music" && <MusicScreen onPlayLocal={(track) => window.RunFitNative?.playLocalMusic?.(track.uri)} onPauseLocal={() => window.RunFitNative?.pauseLocalMusic?.()} onResumeLocal={() => window.RunFitNative?.resumeLocalMusic?.()} onStopLocal={() => window.RunFitNative?.stopLocalMusic?.()} onImportLocal={(category, folderName) => window.RunFitNative?.pickLocalMusic?.(category, folderName)} onPlayQueue={(tracks, index) => window.RunFitNative?.playLocalQueue?.(JSON.stringify(tracks.map(t => t.uri).filter(Boolean)), index)} />}
      {/* OVERVIEW TAB */}
      {tab === "Overview" && <section className="page dashboard-page">
        <div className="dashboard-welcome">
          <div>
            <div className="eyebrow light">YOUR NEXT WORKOUT STARTS HERE</div>
            <h2>Move with purpose.<br/><span>Make every run count.</span></h2>
            <p>Track your runs, chase a target, and keep your training on track.</p>
          </div>
          <div className="welcome-art"><div className="welcome-glow"/><Footprints size={88}/><span>LET'S MOVE</span></div>
        </div>
        <div className="section-heading"><div><div className="eyebrow">QUICK ACCESS</div><h3>Choose your activity</h3></div><span>Pick a card to get started</span></div>
        <div className="action-card-grid">
          <button className="action-card action-run" onClick={() => { setTab("Run"); startNormalRun("Normal"); }}>
            <span className="action-icon"><Footprints size={27}/></span><span className="action-copy"><b>Start Run</b><small>Start tracking immediately</small></span><span className="action-arrow"><ArrowRight size={19}/></span>
          </button>
          <button className="action-card action-target" onClick={() => { setTab("Run"); setRunMode("Wizard"); setActiveRunType("Target"); setWizardStep(1); }}>
            <span className="action-icon"><Target size={27}/></span><span className="action-copy"><b>Target Run</b><small>Set a distance or time goal</small></span><span className="action-arrow"><ArrowRight size={19}/></span>
          </button>
          <button className="action-card action-calendar" onClick={() => setTab("Calendar")}>
            <span className="action-icon"><CalendarDays size={27}/></span><span className="action-copy"><b>Calendar</b><small>View your workout schedule</small></span><span className="action-arrow"><ArrowRight size={19}/></span>
          </button>
          <button className="action-card action-gym" onClick={() => setTab("Gym")}>
            <span className="action-icon"><Dumbbell size={27}/></span><span className="action-copy"><b>Gym</b><small>Record strength sessions</small></span><span className="action-arrow"><ArrowRight size={19}/></span>
          </button>
          <button className="action-card action-history" onClick={() => setTab("History")}>
            <span className="action-icon"><History size={27}/></span><span className="action-copy"><b>History & Stats</b><small>Review progress and past workouts</small></span><span className="action-arrow"><ArrowRight size={19}/></span>
          </button>
        </div>
        <button className="dashboard-music-launch" onClick={() => setTab("Music")}>
          <span className="dashboard-music-icon"><Music2 size={25}/></span>
          <span><b>Music Player</b><small>Open your workout playlists and local music</small></span>
          <ArrowRight size={20}/>
        </button>
        <div className="section-heading stats-heading"><div><div className="eyebrow">TRAINING SNAPSHOT</div><h3>Your weekly progress</h3></div></div>
        <div className="metric-grid">
          <Metric icon={Footprints} label="This week" value={dashboardStats.distanceKm.toFixed(2) + " km"} sub="Recorded running distance"/>
          <Metric icon={Clock3} label="Run time" value={fmt(dashboardStats.durationSecs)} sub="Recorded running time"/>
          <Metric icon={Dumbbell} label="Gym sessions" value={String(dashboardStats.gymCount)} sub="This week"/>
          <Metric icon={Trophy} label="Best pace" value={dashboardStats.bestPace === null ? "—" : fmt(dashboardStats.bestPace)} sub="Across saved runs"/>
        </div>
      </section>}

      {/* CALENDAR TAB WITH COMPACT DELETE DIALOG */}
      {tab === "Calendar" && <section className="page">
        <div className="calendar-layout">
          <div className="panel calendar-panel">
            <div className="panel-head">
              <div><div className="eyebrow">ACTIVITY CONSISTENCY</div><h3>{calendarMonth.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</h3></div>
              <div style={{ display: "flex", gap: "6px" }}>
                <button className="map-ctrl-btn" aria-label="Previous month" onClick={() => setCalendarMonth(m => new Date(m.getFullYear(), m.getMonth() - 1, 1))}>‹</button>
                <button className="map-ctrl-btn" aria-label="Next month" onClick={() => setCalendarMonth(m => new Date(m.getFullYear(), m.getMonth() + 1, 1))}>›</button>
              </div>
              <span className="status"><span/> Tap date to view & manage</span>
            </div>
            <Calendar selectedDate={selectedDate} setSelectedDate={setSelectedDate} workouts={workouts} month={calendarMonth}/>
            <div className="legend">
              <span><i className="green"/>Workout recorded</span>
              <span><i className="red"/>Missed day</span>
              <span><i className="white"/>Future / before start</span>
            </div>
          </div>
          <div className="panel date-panel">
            <div className="panel-head" style={{ marginBottom: "15px" }}>
              <div>
                <div className="eyebrow">SELECTED DATE DETAILS</div>
                <h3>{new Date(selectedDate + "T12:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</h3>
              </div>
              <button className="primary" style={{ padding: "8px 12px", fontSize: "11px" }} onClick={() => openAddModalForDate(selectedDate)}>
                <Plus size={14}/> Add Exercise
              </button>
            </div>
            {selectedWorkoutsForDate.length > 0 ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "12px", maxHeight: "480px", overflowY: "auto" }}>
                {selectedWorkoutsForDate.map((w) => (
                  <div key={w.id} style={{ background: "#17221a", border: "1px solid #2b3b32", borderRadius: "12px", padding: "14px", display: "flex", flexDirection: "column", gap: "8px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <div className="activity-icon" style={{ width: "30px", height: "30px", borderRadius: "8px" }}>
                          {w.type === "Run" ? <Footprints size={16}/> : <Dumbbell size={16}/>}
                        </div>
                        <div>
                          <b style={{ fontSize: "13px" }}>{w.title}</b>
                          <small style={{ display: "block", color: "#8a9a8d", fontSize: "10px" }}>
                            {w.type === "Run" ? `Run · ${w.source || "GPS"} · ${w.distance} km` : `Gym · ${w.bodyPart} · ${fmt(w.duration)}`}
                          </small>
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: "6px" }}>
                        <button className="map-ctrl-btn" title="View details" style={{ width: "30px", height: "30px" }} onClick={() => setViewingActivity(w)}><Eye size={14}/></button>
                        <button className="map-ctrl-btn" title="Edit" style={{ width: "30px", height: "30px" }} onClick={() => openEditModal(w)}><Edit3 size={14}/></button>
                        <button className="map-ctrl-btn" title="Delete" style={{ width: "30px", height: "30px", background: "#3c2020", color: "#f88" }} onClick={() => setDeletingActivityId(w.id)}><Trash2 size={14}/></button>
                      </div>
                    </div>
                    {w.note && <p style={{ fontSize: "11px", color: "#a5b4a5", margin: 0 }}>{w.note}</p>}
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty" style={{ minHeight: "220px" }}>
                <CalendarDays size={32}/>
                <b>No workouts recorded on this date</b>
                <span>Tap "Add Exercise" above to record a manual run or gym session.</span>
              </div>
            )}
          </div>
        </div>
      </section>}

      {/* RUNNING SCREEN TAB */}
      {tab === "Run" && <section className="page">
        {runMode === "Active" && musicNowPlaying && <div className="run-mini-player" style={{ marginBottom: 16 }}><Music2 size={20} color="#bef264"/><div className="music-track-info"><b>{musicNowPlaying.title || musicNowPlaying.name}</b><small>Background local music</small></div><button className="icon-btn" onClick={() => window.RunFitNative?.pauseLocalMusic?.()}><Pause size={16}/></button><button className="icon-btn" onClick={() => window.RunFitNative?.resumeLocalMusic?.()}><Play size={16}/></button></div>}
        {alertMessage && (
          <div style={{ background: "#21844d", color: "#fff", padding: "12px 20px", borderRadius: "10px", marginBottom: "16px", fontWeight: "700", display: "flex", alignItems: "center", gap: "10px" }}>
            <CheckCircle size={20}/> {alertMessage}
          </div>
        )}

        {/* GPS STATUS BANNER WITH SINGLE CONNECT GPS BUTTON (NO OPEN SETTINGS BUTTON) */}
        {!running && (gpsStatus === "Permission Denied" || gpsStatus === "Location Services Disabled" || gpsStatus === "Waiting for GPS Fix" || gpsStatus === "GPS Signal Weak") && (
          <div style={{ background: "#1b2420", border: "1px solid #33483c", borderRadius: "14px", padding: "18px 22px", marginBottom: "20px", display: "flex", flexDirection: "column", gap: "12px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", color: "#bef264" }}>
              <Radio size={20} className="animate-pulse"/>
              <b>GPS Status: {gpsStatus}</b>
            </div>
            <p style={{ fontSize: "12px", color: "#b0c2b5", margin: 0 }}>
              {gpsStatus === "Permission Denied" 
                ? "Location permission is required to track your running route." 
                : gpsStatus === "Location Services Disabled" 
                ? "Device location services are disabled. Please enable them." 
                : "Awaiting valid GPS satellite / browser fix..."}
            </p>
            <div>
              <button className="primary" style={{ padding: "11px 20px", fontSize: "12px" }} onClick={connectGpsAction}>
                CONNECT GPS
              </button>
            </div>
          </div>
        )}

        {/* RUNNING SCREEN LANDING: START RUNNING & TARGET RUN */}
        {runMode === "Landing" && !running && (
          <div className="panel" style={{ maxWidth: "700px", margin: "0 auto", padding: "40px", textAlign: "center", display: "flex", flexDirection: "column", gap: "24px" }}>
            <div className="eyebrow">RUNNING WORKFLOW</div>
            <h2>Choose Your Running Mode</h2>
            <p style={{ color: "#b0c2b5", maxWidth: "480px", margin: "0 auto" }}>Start an immediate normal run or open the 3-step target run workflow with customizable interval alarms.</p>
            
            <div style={{ display: "flex", flexDirection: "column", gap: "16px", maxWidth: "400px", margin: "10px auto 0", width: "100%" }}>
              <button className="primary" style={{ padding: "18px 24px", fontSize: "16px", justifyContent: "center" }} onClick={startNormalRun}>
                <Play size={20} fill="currentColor"/> START RUNNING
              </button>
              <button className="secondary" style={{ padding: "18px 24px", fontSize: "16px", justifyContent: "center" }} onClick={() => { setRunMode("Wizard"); setWizardStep(1); }}>
                <Target size={20}/> TARGET RUN
              </button>
            </div>
          </div>
        )}

        {/* WIZARD MODE: 3-STEP TARGET RUN */}
        {runMode === "Wizard" && !running && (
          <div className="panel" style={{ maxWidth: "750px", margin: "0 auto", padding: "30px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "25px", borderBottom: "1px solid #233129", paddingBottom: "15px" }}>
              <div>
                <div className="eyebrow">TARGET RUN WORKFLOW</div>
                <h2>Step {wizardStep} of 3: {wizardStep === 1 ? "Select Target" : wizardStep === 2 ? "Configure Alarm Intervals" : "Confirm & Start"}</h2>
              </div>
              <div style={{ display: "flex", gap: "6px" }}>
                {[1, 2, 3].map(s => (
                  <div key={s} style={{ width: "26px", height: "26px", borderRadius: "50%", background: wizardStep >= s ? "#bef264" : "#1a2820", color: wizardStep >= s ? "#0c110f" : "#7a8a7f", display: "grid", placeItems: "center", fontSize: "11px", fontWeight: "800" }}>
                    {s}
                  </div>
                ))}
              </div>
            </div>

            {/* STEP 1: SELECT TARGET */}
            {wizardStep === 1 && (
              <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
                <div style={{ display: "flex", gap: "10px" }}>
                  <button className={targetTypeChoice === "Distance" ? "primary" : "secondary"} style={{ flex: 1 }} onClick={() => setTargetTypeChoice("Distance")}>Distance Target</button>
                  <button className={targetTypeChoice === "Time" ? "primary" : "secondary"} style={{ flex: 1 }} onClick={() => setTargetTypeChoice("Time")}>Time Target (Minutes)</button>
                </div>

                {targetTypeChoice === "Distance" ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: "10px", background: "#131b17", border: "1px solid #233129", borderRadius: "12px", padding: "18px" }}>
                    <label>Enter Distance Value</label>
                    <div style={{ display: "flex", gap: "10px" }}>
                      <input type="number" step="0.1" value={distanceInputVal} onChange={e => setDistanceInputVal(e.target.value)} style={{ flex: 1, background: "#19251f", color: "#edf4ed", border: "1px solid #33463b", borderRadius: "8px", padding: "10px", fontSize: "15px" }}/>
                      <select value={distanceUnit} onChange={e => setDistanceUnit(e.target.value)} style={{ width: "130px", background: "#19251f", color: "#edf4ed", border: "1px solid #33463b", borderRadius: "8px", padding: "10px" }}>
                        <option value="km">Kilometres (km)</option>
                        <option value="m">Metres (m)</option>
                      </select>
                    </div>
                    <small style={{ color: "#7a8a7f" }}>Examples: 1 km, 1.6 km, 600 m, 1.2 km.</small>
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "10px", background: "#131b17", border: "1px solid #233129", borderRadius: "12px", padding: "18px" }}>
                    <label>Enter Time Duration (Minutes Only)</label>
                    <input type="number" value={timeMinutesVal} onChange={e => setTimeMinutesVal(e.target.value)} style={{ background: "#19251f", color: "#edf4ed", border: "1px solid #33463b", borderRadius: "8px", padding: "10px", fontSize: "15px" }}/>
                    <small style={{ color: "#7a8a7f" }}>Examples: 5, 8, 15, 30 minutes.</small>
                  </div>
                )}

                <div style={{ display: "flex", justifyContent: "space-between", marginTop: "10px" }}>
                  <button className="secondary" onClick={() => setRunMode("Landing")}><ArrowLeft size={16}/> Back to Options</button>
                  <button className="primary" onClick={() => {
                    if (!Number.isFinite(activeTargetDetails.value) || activeTargetDetails.value <= 0) {
                      setAlertMessage("Enter a target greater than zero.");
                      return;
                    }
                    setWizardStep(2);
                  }}>Next <ArrowRight size={16}/></button>
                </div>
              </div>
            )}

            {/* STEP 2: CONFIGURE ALARM INTERVALS */}
            {wizardStep === 2 && (
              <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                <div className="eyebrow">DISTANCE & TIME ALARMS</div>
                <p style={{ fontSize: "11px", color: "#8a9a8d", margin: 0 }}>Configure multiple independent alarms simultaneously.</p>

                <div style={{ display: "flex", flexDirection: "column", gap: "8px", maxHeight: "220px", overflowY: "auto" }}>
                  {alarms.map(alarm => (
                    <div key={alarm.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#19251f", border: "1px solid #2b3b32", borderRadius: "10px", padding: "10px 14px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                        <Bell size={16} color={alarm.enabled ? "#bef264" : "#7a8a7f"}/>
                        <div>
                          <b style={{ fontSize: "12px" }}>{alarm.label}</b>
                          <small style={{ display: "block", color: "#7a8a7f", fontSize: "10px" }}>{alarm.type} Alarm</small>
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                        <button className="text-button" onClick={() => toggleAlarm(alarm.id)} style={{ color: alarm.enabled ? "#bef264" : "#7a8a7f", fontSize: "11px" }}>
                          {alarm.enabled ? "Enabled" : "Disabled"}
                        </button>
                        <button className="text-button" title="Toggle voice" onClick={() => toggleAlarmSetting(alarm.id, "speech")} style={{ color: alarm.speech ? "#bef264" : "#7a8a7f" }}>{alarm.speech ? "Voice on" : "Voice off"}</button>
                        <button className="text-button" title="Toggle vibration" onClick={() => toggleAlarmSetting(alarm.id, "vibration")} style={{ color: alarm.vibration ? "#bef264" : "#7a8a7f" }}>{alarm.vibration ? "Vibrate on" : "Vibrate off"}</button>
                        <button className="map-ctrl-btn" style={{ width: "26px", height: "26px", background: "#3c2020", color: "#f88" }} onClick={() => deleteAlarm(alarm.id)}>
                          <Trash2 size={12}/>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div style={{ background: "#131b17", border: "1px solid #233129", borderRadius: "12px", padding: "12px", display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                  <select value={newAlarmType} onChange={e => setNewAlarmType(e.target.value)} style={{ background: "#19251f", color: "#edf4ed", border: "1px solid #33463b", borderRadius: "8px", padding: "8px", fontSize: "11px" }}>
                    <option value="Time">Time Interval (min)</option>
                    <option value="Distance">Distance Interval (km)</option>
                  </select>
                  <input type="number" step="0.5" value={newAlarmVal} onChange={e => setNewAlarmVal(e.target.value)} placeholder="Value" style={{ width: "85px", background: "#19251f", color: "#edf4ed", border: "1px solid #33463b", borderRadius: "8px", padding: "8px", fontSize: "11px" }}/>
                  <button className="secondary" style={{ padding: "8px 12px", fontSize: "11px" }} onClick={addCustomAlarm}><Plus size={14}/> Add Alarm</button>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", marginTop: "10px" }}>
                  <button className="secondary" onClick={() => setWizardStep(1)}><ArrowLeft size={16}/> Back</button>
                  <button className="primary" onClick={() => setWizardStep(3)}>Next <ArrowRight size={16}/></button>
                </div>
              </div>
            )}

            {/* STEP 3: CONFIRM & START */}
            {wizardStep === 3 && (
              <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
                <div style={{ background: "#15201a", border: "1px solid #283a30", borderRadius: "14px", padding: "20px", display: "flex", flexDirection: "column", gap: "10px" }}>
                  <div className="eyebrow">CONFIRM TARGET & ALARMS</div>
                  <h3 style={{ fontSize: "24px", margin: "5px 0", color: "#bef264" }}>{activeTargetDetails.label}</h3>
                  <p style={{ color: "#b0c2b5", margin: 0 }}>Target Type: <b>{activeTargetDetails.type}</b></p>
                  <p style={{ color: "#b0c2b5", margin: 0 }}>Active Alarms: <b>{alarms.filter(a => a.enabled).length} configured</b></p>
                  <p style={{ fontSize: "11px", color: "#7a8a7f" }}>Pressing Confirm & Start below initiates GPS tracking, stopwatch timer, and active alarms.</p>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", marginTop: "10px" }}>
                  <button className="secondary" onClick={() => setWizardStep(2)}><ArrowLeft size={16}/> Back / Edit</button>
                  <button className="primary" style={{ padding: "14px 24px", fontSize: "14px" }} onClick={confirmAndStartTargetRun}>
                    <Play size={16} fill="currentColor"/> Confirm & Start Run
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ACTIVE RUN DASHBOARD */}
        {running && (
          <div className="run-screen-grid">
            <div className="run-main-col">
              <div className="live-run-summary">
                <div className="live-run-duration">{fmt(elapsed)}</div>
                <div className="live-run-duration-label">DURATION</div>
                <div className="live-run-stats">
                  <div><strong>{distance.toFixed(2)}</strong><span>DISTANCE (KM)</span></div>
                  <div><strong>{speedKmh(elapsed, distance)}</strong><span>SPEED (KPH)</span></div>
                  <div><strong>{(distance * 76.8).toFixed(1)}</strong><span>CALORIES (KCAL)</span></div>
                </div>
              </div>
              <div className="map-card">
                <div className="gps-status-pill">
                  <Radio size={14} className={gpsStatus === "GPS Ready" ? "animate-pulse" : ""}/>
                  GPS: <b>{gpsStatus}</b> {gpsAccuracy ? `(±${gpsAccuracy}m)` : ""}
                </div>

                {mapTileStatus === "Error" && (
                  <div style={{ position: "absolute", bottom: "15px", left: "15px", background: "#3c2020dd", border: "1px solid #e77", color: "#fff", padding: "8px 14px", borderRadius: "10px", fontSize: "11px", zIndex: 10, display: "flex", alignItems: "center", gap: "10px" }}>
                    <AlertTriangle size={14}/> Map tile error
                    <button className="secondary" style={{ padding: "4px 8px", fontSize: "10px" }} onClick={retryMapTiles}>Retry</button>
                  </div>
                )}

                <div className="map-overlay-controls">
                  <button className="map-ctrl-btn" onClick={() => setFollowUser(true)}><Navigation size={18}/></button>
                  <button className="map-ctrl-btn" onClick={() => mapRef.current?.zoomIn()}><Maximize2 size={18}/></button>
                </div>
                <div ref={mapContainerRef} className="map-container"/>
              </div>



              <div className="run-controls-card">
                <div className="eyebrow">ACTIVE WORKOUT CONTROLS</div>
                <h3>{paused ? "Workout Paused" : (activeRunType === "Target" ? `Target: ${activeTargetDetails.label}` : "Normal Free Run")}</h3>
                <div className="run-action-row">
                  {!paused ? (
                    <button className="secondary" style={{ flex: 1 }} onClick={pauseRun}>
                      <Pause size={16}/> Pause Run
                    </button>
                  ) : (
                    <button className="primary" style={{ flex: 1 }} onClick={resumeRun}>
                      <Play size={16} fill="currentColor"/> Resume Run
                    </button>
                  )}
                  <button className="danger-btn" style={{ flex: 1 }} onClick={finishRun}>
                    <Square size={16} fill="currentColor"/> Finish Run & Save
                  </button>
                </div>
              </div>
            </div>

            <div className="run-sidebar-col">
              <div className="target-card">
                <div className="eyebrow">MODE & ALARMS</div>
                <h3>{activeRunType === "Target" ? activeTargetDetails.label : "Normal Run"}</h3>
                <div className="splits-list" style={{ marginTop: "12px" }}>
                  {alarms.filter(a => a.enabled).map(a => (
                    <div key={a.id} className="split-item">
                      <span>{a.label}</span>
                      <b>Active</b>
                    </div>
                  ))}
                </div>
              </div>

              <div className="splits-card">
                <div className="eyebrow">SPLIT MILESTONES</div>
                <h3>Recorded Splits</h3>
                <div className="splits-list">
                  {splits.length === 0 ? <small style={{ color: "#7a8a7f" }}>Splits appear at 400m, 1km, 1.6km, etc.</small> : splits.map((s, i) => (
                    <div className="split-item" key={i}>
                      <span>{s.milestone}</span>
                      <b>{s.time}</b>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>}

      {/* GYM TAB */}
      {tab === "Gym" && <section className="page">
        <div className="panel gym-hero">
          <div>
            <div className="eyebrow">STRENGTH & CONDITIONING</div>
            <h2>Build strength.<br/>Track every rep.</h2>
            <p>Plan muscle groups, record sets and reps, and store in your calendar.</p>
            <button className="primary" onClick={() => openAddModalForDate(dateKey(today), "Gym", gymPart)}><Plus size={16}/> Log Gym Session for Today</button>
          </div>
          <Dumbbell size={92}/>
        </div>
        <div className="muscle-grid">
          {muscleGroups.map((part, i) => (
            <button key={part} className="muscle-card" onClick={() => openAddModalForDate(dateKey(new Date()), "Gym", part)}>
              <span>{muscleIcons[i]}</span>
              <b>{part}</b>
              <small>Plan session + exercises</small>
            </button>
          ))}
        </div>
        <div className="panel" style={{ marginTop: "18px" }}>
          <div className="panel-head"><div><div className="eyebrow">GYM LOG</div><h3>Saved Gym Sessions</h3></div></div>
          {workouts.filter(w => w.type === "Gym").length ? workouts.filter(w => w.type === "Gym").map(w => (
            <div key={w.id} className="attempt-row" style={{ gridTemplateColumns: "100px 1fr auto auto", gap: "12px" }}>
              <span>{w.date}</span><b>{w.title}</b><small>{fmt(w.duration)}</small>
              <div style={{ display: "flex", gap: "6px" }}>
                <button className="map-ctrl-btn" title="Edit gym session" onClick={() => openEditModal(w)}><Edit3 size={13}/></button>
                <button className="map-ctrl-btn" title="Delete gym session" onClick={() => setDeletingActivityId(w.id)}><Trash2 size={13}/></button>
              </div>
            </div>
          )) : <div className="empty">No gym sessions saved yet.</div>}
        </div>
      </section>}

      {/* HISTORY TAB */}
      {tab === "History" && <section className="page">
        <div className="panel history-panel">
          <div className="panel-head">
            <div><div className="eyebrow">PERSONAL RECORDS</div><h3>Target performance</h3></div>
            <select value={historyTarget} onChange={e => setHistoryTarget(e.target.value)}>
              <option value="0.4">400 m</option><option value="1">1 KM</option><option value="1.6">1.6 KM</option><option value="3">3 KM</option><option value="5">5 KM</option>
            </select>
          </div>
          <div className="history-cards">
            <Stat label="Fastest time" value={fmt(stats.fastest)} date={stats.fastDate} tone="good"/>
            <Stat label="Slowest time" value={fmt(stats.slowest)} date={stats.slowDate} tone="bad"/>
            <Stat label="Average time" value={stats.count ? fmt(stats.average) : "—"} date={stats.count + " verified target attempts"}/>
          </div>
          <div className="eyebrow table-eyebrow">ALL RECORDED WORKOUTS ({workouts.length})</div>
          <div className="attempt-list">
            {workouts.map((w) => (
              <div key={w.id} className="attempt-row" style={{ gridTemplateColumns: "100px 1fr auto auto auto", gap: "15px" }}>
                <span>{w.date}</span>
                <b>{w.title} ({w.type})</b>
                <span style={{ color: "#bef264" }}>{w.type === "Run" ? `${w.distance} km` : `${w.bodyPart}`}</span>
                <small>{fmt(w.duration)}</small>
                <button className="map-ctrl-btn" title="Delete activity" onClick={() => setDeletingActivityId(w.id)}><Trash2 size={14}/></button>
              </div>
            ))}
          </div>
        </div>
      </section>}
    </main>

    {/* COMPACT DELETE CONFIRMATION DIALOG */}
    {deletingActivityId && (
      <div className="result-modal-backdrop">
        <div className="modal" style={{ maxWidth: "340px", padding: "20px" }}>
          <div className="eyebrow">CONFIRM DELETION</div>
          <h3 style={{ fontSize: "17px", margin: "6px 0 10px" }}>Delete Activity?</h3>
          <p style={{ fontSize: "12px", color: "#b0c2b5", margin: "0 0 16px" }}>Are you sure you want to delete this selected activity?</p>
          <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
            <button className="secondary" style={{ padding: "8px 14px", fontSize: "11px" }} onClick={() => setDeletingActivityId(null)}>Cancel</button>
            <button className="danger-btn" style={{ padding: "8px 14px", fontSize: "11px" }} onClick={executeDeleteActivity}>Yes, Delete</button>
          </div>
        </div>
      </div>
    )}

    {/* ADD / EDIT MANUAL ACTIVITY MODAL */}
    {showAddModal && (
      <div className="result-modal-backdrop">
        <div className="result-modal" style={{ width: "min(480px, 100%)", padding: "24px" }}>
          <div className="result-header">
            <div>
              <div className="eyebrow">ACTIVITY BUILDER</div>
              <h2>{editingActivityId ? "Edit Activity" : "Add Workout"} ({selectedDate})</h2>
            </div>
            <button className="close" onClick={() => setShowAddModal(false)}>×</button>
          </div>

          <div style={{ display: "flex", gap: "10px", marginBottom: "12px" }}>
            <button className={activityTypeChoice === "Run" ? "primary" : "secondary"} style={{ flex: 1, padding: "8px" }} onClick={() => setActivityTypeChoice("Run")}>Running</button>
            <button className={activityTypeChoice === "Gym" ? "primary" : "secondary"} style={{ flex: 1, padding: "8px" }} onClick={() => setActivityTypeChoice("Gym")}>Gym</button>
          </div>

          {activityTypeChoice === "Run" ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <label style={{ fontSize: "11px" }}>Distance (km)</label>
              <input type="number" step="0.1" value={manualDist} onChange={e => setManualDist(e.target.value)} style={{ background: "#19251f", color: "#edf4ed", border: "1px solid #33463b", borderRadius: "8px", padding: "8px" }}/>
              <label style={{ fontSize: "11px" }}>Duration (Minutes)</label>
              <input type="number" value={manualDurationMins} onChange={e => setManualDurationMins(e.target.value)} style={{ background: "#19251f", color: "#edf4ed", border: "1px solid #33463b", borderRadius: "8px", padding: "8px" }}/>
              <label style={{ fontSize: "11px" }}>Notes</label>
              <textarea value={manualNote} onChange={e => setManualNote(e.target.value)} style={{ background: "#19251f", color: "#edf4ed", border: "1px solid #33463b", borderRadius: "8px", padding: "8px", minHeight: "70px" }}/>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <label style={{ fontSize: "11px" }}>Session Title</label>
              <input type="text" value={gymSessionTitle} onChange={e => setGymSessionTitle(e.target.value)} style={{ background: "#19251f", color: "#edf4ed", border: "1px solid #33463b", borderRadius: "8px", padding: "8px" }}/>
              <label style={{ fontSize: "11px" }}>Body Part</label>
              <select value={gymBodyPart} onChange={e => setGymBodyPart(e.target.value)} style={{ background: "#19251f", color: "#edf4ed", border: "1px solid #33463b", borderRadius: "8px", padding: "8px" }}>
                {muscleGroups.map(m => <option key={m}>{m}</option>)}
              </select>
              <label style={{ fontSize: "11px" }}>Duration (Minutes)</label>
              <input type="number" min="1" value={gymDurationMins} onChange={e => setGymDurationMins(e.target.value)} style={{ background: "#19251f", color: "#edf4ed", border: "1px solid #33463b", borderRadius: "8px", padding: "8px" }}/>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "6px" }}>
                <b style={{ fontSize: "12px" }}>Exercises</b>
                <button className="secondary" type="button" onClick={() => setGymExercises(prev => [...prev, { name: "", sets: [{ reps: 10, weight: 0 }] }])}>+ Add Exercise</button>
              </div>
              {gymExercises.map((exercise, index) => (
                <div key={index} style={{ background: "#131b17", padding: "9px", borderRadius: "8px", display: "flex", flexDirection: "column", gap: "7px" }}>
                  <div style={{ display: "flex", gap: "7px" }}>
                    <input aria-label={"Exercise " + (index + 1)} value={exercise.name} placeholder="Exercise name" onChange={e => setGymExercises(prev => prev.map((item, i) => i === index ? { ...item, name: e.target.value } : item))} style={{ flex: 1, minWidth: 0, background: "#19251f", color: "#edf4ed", border: "1px solid #33463b", borderRadius: "6px", padding: "7px" }}/>
                    <button className="map-ctrl-btn" type="button" aria-label="Remove exercise" onClick={() => setGymExercises(prev => prev.filter((_, i) => i !== index))}><Trash2 size={13}/></button>
                  </div>
                  {(exercise.sets || []).map((set, setIndex) => (
                    <div key={setIndex} style={{ display: "grid", gridTemplateColumns: "42px 1fr 1fr 28px", gap: "6px", alignItems: "center" }}>
                      <small>Set {setIndex + 1}</small>
                      <input aria-label={"Set " + (setIndex + 1) + " reps"} type="number" min="0" value={set.reps ?? 0} onChange={e => setGymExercises(prev => prev.map((item, i) => i === index ? { ...item, sets: item.sets.map((x, j) => j === setIndex ? { ...x, reps: Number(e.target.value) } : x) } : item))} style={{ width: "100%", background: "#19251f", color: "#edf4ed", border: "1px solid #33463b", borderRadius: "6px", padding: "7px" }}/>
                      <input aria-label={"Set " + (setIndex + 1) + " weight kg"} type="number" min="0" step="0.5" value={set.weight ?? 0} onChange={e => setGymExercises(prev => prev.map((item, i) => i === index ? { ...item, sets: item.sets.map((x, j) => j === setIndex ? { ...x, weight: Number(e.target.value) } : x) } : item))} style={{ width: "100%", background: "#19251f", color: "#edf4ed", border: "1px solid #33463b", borderRadius: "6px", padding: "7px" }}/>
                      <button className="map-ctrl-btn" type="button" aria-label="Remove set" onClick={() => setGymExercises(prev => prev.map((item, i) => i === index ? { ...item, sets: item.sets.filter((_, j) => j !== setIndex) } : item))}><MinusCircle size={13}/></button>
                    </div>
                  ))}
                  <button className="text-button" type="button" onClick={() => setGymExercises(prev => prev.map((item, i) => i === index ? { ...item, sets: [...(item.sets || []), { reps: 10, weight: 0 }] } : item))}>+ Add set</button>
                </div>
              ))}
            </div>
          )}

          <button className="primary full" style={{ marginTop: "12px", padding: "10px" }} onClick={saveManualActivity}>Save Activity</button>
        </div>
      </div>
    )}

    {/* VIEW DETAILS MODAL */}
    {viewingActivity && (
      <div className="result-modal-backdrop">
        <div className="modal" style={{ width: "min(420px, 100%)", padding: "24px" }}>
          <div className="result-header">
            <div>
              <div className="eyebrow">ACTIVITY DETAILS</div>
              <h2>{viewingActivity.title}</h2>
            </div>
            <button className="close" onClick={() => setViewingActivity(null)}>×</button>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "10px", fontSize: "12px", marginTop: "10px" }}>
            <div><b>Date:</b> {viewingActivity.date}</div>
            <div><b>Type:</b> {viewingActivity.type}</div>
            <div><b>Duration:</b> {fmt(viewingActivity.duration)}</div>
            {viewingActivity.type === "Run" && <div><b>Distance:</b> {viewingActivity.distance} km</div>}
            <div><b>Notes:</b> {viewingActivity.note}</div>
            {viewingActivity.type === "Run" && <RouteReplay coordinates={viewingActivity.route || []}/>}
          </div>
          <button className="primary full" style={{ marginTop: "15px", padding: "10px" }} onClick={() => setViewingActivity(null)}>Close</button>
        </div>
      </div>
    )}

    {/* RESULT MODAL */}
    {showResultModal && completedWorkout && (
      <div className="result-modal-backdrop">
        <div className="modal" style={{ width: "min(450px, 100%)", padding: "24px" }}>
          <div className="result-header">
            <div>
              <div className="eyebrow">WORKOUT COMPLETED</div>
              <h2>Workout Saved Successfully</h2>
            </div>
            <button className="close" onClick={() => setShowResultModal(false)}>×</button>
          </div>
          <div className="result-stats-grid" style={{ margin: "15px 0" }}>
            <div className="metric-tile"><small>Distance</small><strong>{completedWorkout.distance.toFixed(2)} km</strong></div>
            <div className="metric-tile"><small>Duration</small><strong>{fmt(completedWorkout.duration)}</strong></div>
            <div className="metric-tile"><small>Average Pace</small><strong>{pace(completedWorkout.duration, completedWorkout.distance)}</strong></div>
            <div className="metric-tile"><small>Splits</small><strong>{completedWorkout.splits?.length || 0}</strong></div>
          </div>
          <button className="primary full" style={{ padding: "10px" }} onClick={() => { setShowResultModal(false); setTab("Calendar"); }}>
            View in Calendar
          </button>
        </div>
      </div>
    )}
  </div>;
}

function Metric({ icon: Icon, label, value, sub }) {
  return <div className="metric"><Icon size={19}/><small>{label}</small><b>{value}</b><span>{sub}</span></div>;
}

function RouteReplay({ coordinates }) {
  const [progress, setProgress] = useState(0);
  const [playing, setPlaying] = useState(false);
  const points = useMemo(() => {
    if (!Array.isArray(coordinates) || coordinates.length < 2) return [];
    const xs = coordinates.map(p => Number(p[0]));
    const ys = coordinates.map(p => Number(p[1]));
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const spanX = Math.max(maxX - minX, 0.000001);
    const spanY = Math.max(maxY - minY, 0.000001);
    return coordinates.map(p => ({
      x: 12 + ((Number(p[0]) - minX) / spanX) * 276,
      y: 188 - ((Number(p[1]) - minY) / spanY) * 176
    }));
  }, [coordinates]);
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      setProgress(value => {
        if (value >= 1) {
          setPlaying(false);
          return 1;
        }
        return Math.min(1, value + 0.01);
      });
    }, 100);
    return () => clearInterval(id);
  }, [playing]);
  if (points.length < 2) return <p style={{ color: "#8a9a8d", fontSize: "12px" }}>No recorded GPS route is available for this activity.</p>;
  const visibleCount = Math.max(2, Math.ceil(progress * (points.length - 1)) + 1);
  const visible = points.slice(0, visibleCount);
  const marker = visible[visible.length - 1];
  const fullLine = points.map(p => p.x + "," + p.y).join(" ");
  const playedLine = visible.map(p => p.x + "," + p.y).join(" ");
  return (
    <div style={{ marginTop: "14px", background: "#101812", border: "1px solid #2b3b32", borderRadius: "12px", padding: "10px" }}>
      <b style={{ fontSize: "12px" }}>GPS Route Replay</b>
      <svg viewBox="0 0 300 200" role="img" aria-label="Recorded GPS route replay" style={{ width: "100%", display: "block", marginTop: "8px", background: "#17221a", borderRadius: "8px" }}>
        <polyline points={fullLine} fill="none" stroke="#46564b" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
        <polyline points={playedLine} fill="none" stroke="#bef264" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>
        <circle cx={marker.x} cy={marker.y} r="6" fill="#bef264" stroke="#0c110f" strokeWidth="2"/>
      </svg>
      <input aria-label="Route replay position" type="range" min="0" max="1" step="0.01" value={progress} onChange={e => { setPlaying(false); setProgress(Number(e.target.value)); }} style={{ width: "100%" }}/>
      <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
        <button className="secondary" onClick={() => { setProgress(0); setPlaying(false); }}>Replay</button>
        <button className="primary" onClick={() => { if (progress >= 1) setProgress(0); setPlaying(value => !value); }}>{playing ? "Pause" : "Play"}</button>
      </div>
    </div>
  );
}

function Stat({ label, value, date, tone }) {
  return <div className="stat-card"><small>{label}</small><strong className={tone}>{value}</strong><span>{date}</span></div>;
}

function Calendar({ selectedDate, setSelectedDate, workouts, month }) {
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const firstDay = new Date(year, monthIndex, 1);
  const offset = (firstDay.getDay() + 6) % 7;
  const days = new Date(year, monthIndex + 1, 0).getDate();
  const firstActivityDate = workouts.reduce((min, w) => w.date && (!min || w.date < min) ? w.date : min, "");
  const todayKey = dateKey(new Date());
  return (
    <div className="calendar-grid">
      {["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"].map(x => <b key={x} className="weekday">{x}</b>)}
      {Array.from({ length: offset }, (_, i) => <span key={"blank" + i}/>)}
      {Array.from({ length: days }, (_, i) => {
        const d = new Date(year, monthIndex, i + 1), key = dateKey(d);
        const hasWorkouts = workouts.some(w => w.date === key);
        const past = firstActivityDate && key >= firstActivityDate && key < todayKey;
        const cls = hasWorkouts ? "done" : past ? "missed" : "neutral";
        return (
          <button key={key} className={"day " + cls + (selectedDate === key ? " chosen" : "")} onClick={() => setSelectedDate(key)} aria-label={key}>
            {i + 1}{hasWorkouts && <i/>}
          </button>
        );
      })}
    </div>
  );
}

createRoot(document.getElementById("root")).render(<App/>);
