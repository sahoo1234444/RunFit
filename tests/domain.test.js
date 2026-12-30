import test from "node:test";
import assert from "node:assert/strict";
import { calculateTargetStats, resetAlarmProgress, dueTimeThreshold, dueDistanceThresholds, validateGymSession } from "../src/domain.js";

test("target history uses target achievement time, not full workout duration", () => {
  const rows = [
    { type:"Run", source:"GPS", targetType:"Distance", targetReached:true, targetValue:1.6, targetReachedDuration:390, duration:900, date:"2026-12-01" },
    { type:"Run", source:"GPS", targetType:"Distance", targetReached:true, targetValue:1.6, targetReachedDuration:420, duration:700, date:"2026-12-02" }
  ];
  assert.deepEqual(calculateTargetStats(rows, 1.6), { fastest:390, slowest:420, average:405, fastDate:"2026-12-01", slowDate:"2026-12-02", count:2 });
});
test("target history excludes unfinished and different targets", () => {
  const rows = [{ type:"Run", source:"GPS", targetType:"Distance", targetReached:false, targetValue:1.6, duration:400 }];
  assert.equal(calculateTargetStats(rows, 1.6).count, 0);
});
test("new run resets both time and distance alarm progress", () => {
  const reset = resetAlarmProgress([{lastTriggered:300,lastTriggeredKm:2,type:"Time"}]);
  assert.equal(reset[0].lastTriggered, 0);
  assert.equal(reset[0].lastTriggeredKm, 0);
});
test("time alarm emits one latest crossed threshold", () => {
  assert.equal(dueTimeThreshold(640, 300, 300), 600);
  assert.equal(dueTimeThreshold(250, 300, 0), null);
  assert.equal(dueTimeThreshold(640, 300, 600), null);
});
test("distance alarm catches up all missed intervals", () => {
  assert.deepEqual(dueDistanceThresholds(3.2, 1, 0), [1,2,3]);
  assert.deepEqual(dueDistanceThresholds(2.2, 0, 0), []);
});
test("gym validation rejects blank exercise, empty sets and invalid reps", () => {
  assert.equal(validateGymSession("Chest", [{name:"Bench",sets:[{reps:10,weight:40}]}], 45), true);
  assert.equal(validateGymSession("Chest", [{name:"",sets:[{reps:10,weight:40}]}], 45), false);
  assert.equal(validateGymSession("Chest", [{name:"Bench",sets:[]}], 45), false);
  assert.equal(validateGymSession("Chest", [{name:"Bench",sets:[{reps:0,weight:40}]}], 45), false);
});
