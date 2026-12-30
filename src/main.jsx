import React, { useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { Activity, CalendarDays, ChartNoAxesCombined, Clock3, Dumbbell, Footprints, History, MapPin, Play, Plus, Target, Timer, Trophy, Waves } from "lucide-react";
import "./style.css";

const today = new Date();
const dateKey = (d) => d.toISOString().slice(0, 10);
const initialWorkouts = [
  { date: "2026-12-29", type: "Run", title: "Target Run", distance: 3.2, duration: 1198, note: "Steady run" },
  { date: "2026-12-27", type: "Gym", title: "Chest", distance: 0, duration: 2700, note: "Bench press, incline press, fly" },
  { date: "2026-12-26", type: "Run", title: "Free Run", distance: 5, duration: 1725, note: "5 km continuous" },
  { date: "2026-12-24", type: "Gym", title: "Legs", distance: 0, duration: 3000, note: "Squats, lunges, calf raises" },
  { date: "2026-12-22", type: "Run", title: "PET 1.6 KM", distance: 1.6, duration: 402, note: "Target milestone" }
];
const sampleAttempts = [
  { date: "2026-12-22", seconds: 402 },
  { date: "2026-12-18", seconds: 372 },
  { date: "2026-12-14", seconds: 438 },
  { date: "2026-12-10", seconds: 415 },
  { date: "2026-12-05", seconds: 525 }
];
const muscleIcons = ["◉", "▤", "◈", "◌", "◍", "⬟", "◎", "↗"];
const muscleGroups = ["Chest", "Back", "Shoulders", "Biceps", "Triceps", "Legs", "Abs", "Cardio"];

const fmt = (s) => {
  const n = Math.max(0, Math.round(s || 0));
  return `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
};
const pace = (seconds, km) => km > 0 ? fmt(seconds / km) + " /km" : "—";

function App() {
  const [tab, setTab] = useState("Overview");
  const [workouts, setWorkouts] = useState(initialWorkouts);
  const [selectedDate, setSelectedDate] = useState("2026-12-29");
  const [target, setTarget] = useState("1.6 KM");
  const [gymPart, setGymPart] = useState("Chest");
  const [gymNote, setGymNote] = useState("Bench press, incline press, cable fly");
  const [showGym, setShowGym] = useState(false);
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [distance, setDistance] = useState(0);

  const stats = useMemo(() => {
    const times = sampleAttempts.map(x => x.seconds);
    const fastest = Math.min(...times), slowest = Math.max(...times);
    return {
      fastest, slowest, average: Math.round(times.reduce((a, b) => a + b, 0) / times.length),
      fastDate: sampleAttempts.find(x => x.seconds === fastest)?.date || "",
      slowDate: sampleAttempts.find(x => x.seconds === slowest)?.date || ""
    };
  }, []);

  const selected = workouts.filter(w => w.date === selectedDate);
  const addGym = () => {
    setWorkouts(prev => [{ date: dateKey(today), type: "Gym", title: gymPart, distance: 0, duration: 3600, note: gymNote }, ...prev]);
    setSelectedDate(dateKey(today));
    setShowGym(false);
    setTab("Calendar");
  };

  const nav = [
    ["Overview", Activity], ["Calendar", CalendarDays], ["Run", Footprints],
    ["Gym", Dumbbell], ["History", History]
  ];
  const start = () => { setRunning(true); setTab("Run"); };
  const finishDemo = () => {
    setWorkouts(prev => [{ date: dateKey(today), type: "Run", title: "Free Run", distance: distance || 1.6, duration: elapsed || 420, note: "Preview workout" }, ...prev]);
    setRunning(false); setElapsed(0); setDistance(0); setTab("Calendar"); setSelectedDate(dateKey(today));
  };

  return <div className="shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><Waves size={22}/></div><div><b>RunFit</b><small>RUN • TRAIN • IMPROVE</small></div></div>
      <div className="nav-label">WORKSPACE</div>
      {nav.map(([name, Icon]) => <button key={name} className={tab === name ? "nav active" : "nav"} onClick={() => setTab(name)}><Icon size={18}/>{name}</button>)}
      <div className="side-bottom"><div className="sync-dot"/> Local-first workout records <small>Preview mode · sample data</small></div>
    </aside>
    <main className="main">
      <header className="topbar"><div><div className="eyebrow">YOUR FITNESS COMMAND CENTRE</div><h1>{tab}</h1></div><div className="top-actions"><span className="status"><span/> Ready to train</span><button className="avatar">RF</button></div></header>
      {tab === "Overview" && <section className="page">
        <div className="hero"><div><div className="eyebrow light">CONSISTENCY BUILDS PERFORMANCE</div><h2>Every session<br/>moves you forward.</h2><p>Track your runs, gym sessions and PET preparation in one place.</p><button className="primary" onClick={start}><Play size={16} fill="currentColor"/> Start running</button></div><div className="hero-art"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><Footprints size={76}/><span>RUNFIT</span></div></div>
        <div className="metric-grid"><Metric icon={Footprints} label="This week" value="12.4 km" sub="Running distance"/><Metric icon={Clock3} label="Run time" value="1h 18m" sub="Total moving time"/><Metric icon={Dumbbell} label="Gym sessions" value="3" sub="This week"/><Metric icon={Trophy} label="1.6 KM best" value="06:12" sub="Personal best · sample"/></div>
        <div className="two-col"><div className="panel"><div className="panel-head"><div><div className="eyebrow">RECENT ACTIVITY</div><h3>Latest sessions</h3></div><button className="text-button" onClick={() => setTab("Calendar")}>View calendar ↗</button></div>{workouts.slice(0, 4).map((w, i) => <div className="activity-row" key={i}><div className="activity-icon">{w.type === "Run" ? <Footprints/> : <Dumbbell/>}</div><div className="activity-info"><b>{w.title}</b><small>{w.date} · {w.type}</small></div><strong>{w.type === "Run" ? w.distance.toFixed(1) + " km" : fmt(w.duration)}</strong></div>)}</div><div className="panel goal-panel"><div className="eyebrow">PET PREPARATION</div><h3>1.6 KM target</h3><div className="goal-time">06:12</div><p>Personal best · sample history</p><div className="progress"><i/></div><div className="goal-foot"><span>5 recorded attempts</span><span>View history →</span></div></div></div>
      </section>}
      {tab === "Calendar" && <section className="page"><div className="calendar-layout"><div className="panel calendar-panel"><div className="panel-head"><div><div className="eyebrow">ACTIVITY CONSISTENCY</div><h3>December 2026</h3></div><span className="status"><span/> Tracking active</span></div><Calendar selectedDate={selectedDate} setSelectedDate={setSelectedDate} workouts={workouts}/><div className="legend"><span><i className="green"/>Workout completed</span><span><i className="red"/>Missed day</span><span><i className="white"/>Before start / future</span></div></div><div className="panel date-panel"><div className="eyebrow">SELECTED DATE</div><h3>{new Date(selectedDate + "T12:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</h3>{selected.length ? selected.map((w, i) => <div className="date-workout" key={i}><div className="activity-icon">{w.type === "Run" ? <Footprints/> : <Dumbbell/>}</div><div><b>{w.title}</b><p>{w.note}</p><strong>{w.type === "Run" ? w.distance.toFixed(2) + " km · " + fmt(w.duration) : fmt(w.duration) + " duration"}</strong></div></div>) : <div className="empty"><CalendarDays size={30}/><b>No workout recorded</b><span>This date has no saved activity in the preview.</span></div>}</div></div></section>}
      {tab === "Run" && <section className="page"><div className="run-layout"><div className="panel run-panel"><div className="eyebrow">LIVE WORKOUT · DEMO CONTROLS</div><h3>{running ? "Workout in progress" : "Ready when you are"}</h3><div className="run-stats"><div><small>Elapsed time</small><strong>{fmt(elapsed)}</strong></div><div><small>Distance</small><strong>{distance.toFixed(2)} <em>km</em></strong></div><div><small>Average pace</small><strong>{pace(elapsed, distance)}</strong></div></div><div className="map-placeholder"><div className="map-grid"/><div className="route-line"/><MapPin className="map-pin" size={25}/><span>GPS route preview · connect device GPS in Android app</span></div><div className="run-controls"><button className="primary" onClick={() => { setRunning(!running); if (!running) { setElapsed(v => v + 1); setDistance(v => v + .01); } }}>{running ? "Pause" : "Start / Resume"}</button><button className="secondary" onClick={() => { setElapsed(v => v + 60); setDistance(v => v + .4); }}>+ 400 m demo</button><button className="secondary" onClick={finishDemo}>Finish demo</button></div><p className="hint">Preview controls simulate a workout. Production GPS tracking will use Android location services and a monotonic timer.</p></div><div className="panel"><div className="eyebrow">AUTO MILESTONES</div><h3>Target splits</h3>{["400 m", "1 KM", "1.6 KM", "2 KM", "3 KM", "5 KM"].map((x, i) => <div key={x} className="split-row"><span>{x}</span><b>{i < 2 ? "01:" + String(35 + i * 22) : "—:—"}</b><small>{i < 2 ? "Sample" : "Awaiting milestone"}</small></div>)}</div></div></section>}
      {tab === "Gym" && <section className="page">
        <div className="panel gym-hero"><div><div className="eyebrow">STRENGTH & CONDITIONING</div><h2>Build strength.<br/>Track every rep.</h2><p>Plan muscle groups, record sets and reps, and follow your progress.</p><button className="primary" onClick={() => setShowGym(true)}><Plus size={16}/> Log gym workout</button></div><Dumbbell size={92}/></div>
        <div className="muscle-grid">
          {muscleGroups.map((part, i) => {
            const iconChar = muscleIcons[i] || "◉";
            return (
              <button key={part} className="muscle-card" onClick={() => { setGymPart(part); setShowGym(true); }}>
                <span>{iconChar}</span>
                <b>{part}</b>
                <small>Plan session + exercises</small>
              </button>
            );
          })}
        </div>
        {showGym && <div className="modal-backdrop"><div className="modal"><button className="close" onClick={() => setShowGym(false)}>×</button><div className="eyebrow">NEW GYM SESSION</div><h3>Log your workout</h3><label>Muscle group</label><select value={gymPart} onChange={e => setGymPart(e.target.value)}>{muscleGroups.map(x => <option key={x}>{x}</option>)}</select><label>Exercises and notes</label><textarea value={gymNote} onChange={e => setGymNote(e.target.value)}/><button className="primary full" onClick={addGym}>Save workout</button></div></div>}
      </section>}
      {tab === "History" && <section className="page"><div className="panel history-panel"><div className="panel-head"><div><div className="eyebrow">PERSONAL RECORDS</div><h3>Target performance</h3></div><select value={target} onChange={e => setTarget(e.target.value)}><option>400 m</option><option>1 KM</option><option>1.6 KM</option><option>2 KM</option><option>3 KM</option><option>5 KM</option></select></div><div className="history-cards"><Stat label="Fastest time" value={fmt(stats.fastest)} date={stats.fastDate} tone="good"/><Stat label="Slowest time" value={fmt(stats.slowest)} date={stats.slowDate} tone="bad"/><Stat label="Average time" value={fmt(stats.average)} date="Across 5 sample attempts"/></div><div className="eyebrow table-eyebrow">RECORDED ATTEMPTS · SAMPLE DATA</div><div className="attempt-list">{sampleAttempts.map((a, i) => <div key={i} className="attempt-row"><span>{a.date}</span><b>{fmt(a.seconds)}</b><small>{i === 1 ? "Personal best" : i === 4 ? "Slowest attempt" : "Completed"}</small></div>)}</div><p className="hint">Fastest means the shortest elapsed time; slowest means the longest. Average uses completed records for the selected exact target only.</p></div></section>}
    </main>
  </div>;
}
function Metric({ icon: Icon, label, value, sub }) { return <div className="metric"><Icon size={19}/><small>{label}</small><b>{value}</b><span>{sub}</span></div>; }
function Stat({ label, value, date, tone }) { return <div className="stat-card"><small>{label}</small><strong className={tone}>{value}</strong><span>{date}</span></div>; }
function Calendar({ selectedDate, setSelectedDate, workouts }) {
  const start = new Date(2026, 11, 1), offset = (start.getDay() + 6) % 7, days = 31;
  const startDate = "2026-12-20";
  return <div className="calendar-grid">{["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"].map(x => <b key={x} className="weekday">{x}</b>)}{Array.from({ length: offset }, (_, i) => <span key={"blank" + i}/>)}{Array.from({ length: days }, (_, i) => { const d = new Date(2026, 11, i + 1), key = dateKey(d), has = workouts.some(w => w.date === key), past = key >= startDate && key < "2026-12-30", future = key > "2026-12-30"; const cls = has ? "done" : past ? "missed" : "neutral"; return <button key={key} className={"day " + cls + (selectedDate === key ? " chosen" : "")} onClick={() => setSelectedDate(key)}>{i + 1}{has && <i/>}</button>; })}</div>;
}
createRoot(document.getElementById("root")).render(<App/>);
