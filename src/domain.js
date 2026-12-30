export function calculateTargetStats(workouts, targetKm) {
  const attempts = workouts.filter(w => w.type === "Run" && w.source === "GPS" && w.targetType === "Distance" && w.targetReached === true && Math.abs(Number(w.targetValue) - Number(targetKm)) < 0.005);
  const valid = attempts.map(w => ({ ...w, measuredTime: Number(w.targetReachedDuration ?? w.duration) })).filter(w => Number.isFinite(w.measuredTime) && w.measuredTime > 0);
  if (!valid.length) return { fastest: 0, slowest: 0, average: 0, fastDate: "No attempts yet", slowDate: "No attempts yet", count: 0 };
  const times = valid.map(w => w.measuredTime);
  const fastest = Math.min(...times), slowest = Math.max(...times);
  return {
    fastest, slowest, average: Math.round(times.reduce((a, b) => a + b, 0) / times.length),
    fastDate: valid.find(w => w.measuredTime === fastest)?.date || "",
    slowDate: valid.find(w => w.measuredTime === slowest)?.date || "",
    count: valid.length
  };
}

export function resetAlarmProgress(alarms) {
  return alarms.map(alarm => ({ ...alarm, lastTriggered: 0, lastTriggeredKm: 0 }));
}

export function dueTimeThreshold(elapsedSeconds, intervalSeconds, lastTriggered = 0) {
  const interval = Number(intervalSeconds);
  if (!Number.isFinite(interval) || interval <= 0 || elapsedSeconds < interval) return null;
  const threshold = Math.floor(elapsedSeconds / interval) * interval;
  return threshold > Number(lastTriggered || 0) ? threshold : null;
}

export function dueDistanceThresholds(distanceKm, intervalKm, lastTriggeredKm = 0, limit = 20) {
  const interval = Number(intervalKm);
  if (!Number.isFinite(interval) || interval <= 0) return [];
  const due = [];
  let threshold = Number(lastTriggeredKm || 0) + interval;
  while (distanceKm >= threshold && due.length < limit) {
    due.push(Number(threshold.toFixed(6)));
    threshold += interval;
  }
  return due;
}

export function validateGymSession(title, exercises, durationMinutes) {
  if (!String(title || "").trim() || !Number.isFinite(Number(durationMinutes)) || Number(durationMinutes) <= 0) return false;
  if (!Array.isArray(exercises) || !exercises.length) return false;
  return exercises.every(ex => String(ex.name || "").trim() && Array.isArray(ex.sets) && ex.sets.length && ex.sets.every(set => Number.isFinite(Number(set.reps)) && Number(set.reps) > 0 && Number.isFinite(Number(set.weight)) && Number(set.weight) >= 0));
}
