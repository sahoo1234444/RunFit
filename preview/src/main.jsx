import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { Activity, CalendarDays, Clock3, Dumbbell, Footprints, History, MapPin, Play, Plus, Settings2, Target, Trophy, Waves, Pause, Flag, Bell, Zap } from "lucide-react";
import "./style.css";

const dateKey = (d) => d.toISOString().slice(0, 10);
const initialWorkouts = [
  { date: "2026-12-29", type: "Run", title: "Target Run", distance: 3.2, duration: 1198, note: "Steady run" },
  { date: "2026-12-27", type: "Gym", title: "Chest", distance: 0, duration: 2700, note: "Bench press, incline press, fly" },
  { date: "2026-12-26", type: "Run", title: "Free Run", distance: 5, duration: 1725, note: "5 km continuous" },
  { date: "2026-12-24", type: "Gym", title: "Legs", distance: 0, duration: 3000, note: "Squats, lunges, calf raises" },
  { date: "2026-12-22", type: "Run", title: "PET 1.6 KM", distance: 1.6, duration: 402, note: "Target milestone" }
];
const sampleAttempts = [
  { date: "2026-12-22", seconds: 402 }, { date: "2026-12-18", seconds: 372 },
  { date: "2026-12-14", seconds: 438 }, { date: "2026-12-10", seconds: 415 },
  { date: "2026-12-05", seconds: 525 }
];
const fmt = (s) => { const n=Math.max(0,Math.round(s||0)); return `${String(Math.floor(n/60)).padStart(2,"0")}:${String(n%60).padStart(2,"0")}`; };
const pace = (seconds, km) => km > 0 ? fmt(seconds/km) + " /km" : "—";
const DISTANCES = ["1 KM","1.6 KM","2 KM","3 KM","5 KM","10 KM","Manual"];

function App() {
  const [tab,setTab]=useState("Overview");
  const [workouts,setWorkouts]=useState(initialWorkouts);
  const [selectedDate,setSelectedDate]=useState("2026-12-29");
  const [target,setTarget]=useState("1.6 KM");
  const [runStage,setRunStage]=useState("home");
  const [runKind,setRunKind]=useState("normal");
  const [targetKind,setTargetKind]=useState("distance");
  const [distanceChoice,setDistanceChoice]=useState("1.6 KM");
  const [manualDistance,setManualDistance]=useState("2.5");
  const [timeChoice,setTimeChoice]=useState("20");
  const [manualTime,setManualTime]=useState("12");
  const [alarmEnabled,setAlarmEnabled]=useState(false);
  const [alarmKind,setAlarmKind]=useState("distance");
  const [alarmEvery,setAlarmEvery]=useState("1");
  const [running,setRunning]=useState(false);
  const [elapsed,setElapsed]=useState(0);
  const [distance,setDistance]=useState(0);
  const [targetDistance,setTargetDistance]=useState(0);
  const [targetSeconds,setTargetSeconds]=useState(0);
  const [lastAlarmMark,setLastAlarmMark]=useState(0);
  const [gymPart,setGymPart]=useState("Chest");
  const [gymNote,setGymNote]=useState("Bench press, incline press, cable fly");
  const [showGym,setShowGym]=useState(false);
  const [alarmNotice,setAlarmNotice]=useState("");\n  const [targetReached,setTargetReached]=useState(false);

  useEffect(()=>{
    if(!running) return;
    const id=setInterval(()=>{
      setElapsed(v=>v+1);
      setDistance(v=>v+0.0028);
      if(runKind==="target" && targetKind==="time") setTargetSeconds(v=>Math.max(0,v-1));
    },1000);
    return ()=>clearInterval(id);
  },[running,runKind,targetKind]);

  useEffect(()=>{
    if(!running || !alarmEnabled) return;
    const mark=alarmKind==="distance"?Math.floor(distance/Math.max(.1,Number(alarmEvery))):Math.floor(elapsed/Math.max(1,Number(alarmEvery)*60));
    if(mark>lastAlarmMark && mark>0){setLastAlarmMark(mark);setAlarmNotice(alarmKind==="distance"?"Distance alarm: "+(mark*Number(alarmEvery)).toFixed(1)+" km reached":"Time alarm: "+(mark*Number(alarmEvery))+" minute(s) elapsed");}
  },[distance,elapsed,running,alarmEnabled,alarmKind,alarmEvery,lastAlarmMark]);

  useEffect(()=>{\n    if(running && runKind==="target" && !targetReached && ((targetKind==="distance" && targetDistance>0 && distance>=targetDistance) || (targetKind==="time" && targetSeconds===0))){\n      setTargetReached(true);\n      setAlarmNotice("Target achieved! Your workout is still running. Press Finish run only when you want to end.");\n    }\n  },[running,runKind,targetKind,targetDistance,distance,targetSeconds,targetReached]);\n\n  const stats=useMemo(()=>{const times=sampleAttempts.map(x=>x.seconds),fastest=Math.min(...times),slowest=Math.max(...times);return{fastest,slowest,average:Math.round(times.reduce((a,b)=>a+b,0)/times.length),fastDate:sampleAttempts.find(x=>x.seconds===fastest).date,slowDate:sampleAttempts.find(x=>x.seconds===slowest).date};},[]);
  const selected=workouts.filter(w=>w.date===selectedDate);
  const nav=[["Overview",Activity],["Calendar",CalendarDays],["Run",Footprints],["Gym",Dumbbell],["History",History]];
  const startNormal=()=>{setRunKind("normal");setTargetDistance(0);setTargetSeconds(0);setDistance(0);setElapsed(0);setLastAlarmMark(0);setAlarmNotice("");setTargetReached(false);setRunStage("live");setRunning(true);};
  const startTarget=()=>{const km=distanceChoice==="Manual"?Number(manualDistance):Number(distanceChoice.split(" ")[0]);const mins=timeChoice==="Manual"?Number(manualTime):Number(timeChoice);setRunKind("target");setTargetDistance(targetKind==="distance"?km:0);setTargetSeconds(targetKind==="time"?Math.max(1,Math.round(mins*60)):0);setDistance(0);setElapsed(0);setLastAlarmMark(0);setAlarmNotice("");setTargetReached(false);setRunStage("live");setRunning(true);};
  const finishRun=()=>{setWorkouts(prev=>[{date:dateKey(new Date()),type:"Run",title:runKind==="normal"?"Free Run":targetKind==="distance"?distanceChoice+" Target Run":timeChoice+" min Target Run",distance,duration:elapsed,note:"Preview session; GPS route unavailable in web preview"},...prev]);setRunning(false);setRunStage("home");setTab("Calendar");setSelectedDate(dateKey(new Date()));};
  const addGym=()=>{setWorkouts(prev=>[{date:dateKey(new Date()),type:"Gym",title:gymPart,distance:0,duration:3600,note:gymNote},...prev]);setSelectedDate(dateKey(new Date()));setShowGym(false);setTab("Calendar");};
  const remainingDistance=Math.max(0,targetDistance-distance);
  const remainingTime=Math.max(0,targetSeconds);
  return <div className="shell">
    <aside className="sidebar"><div className="brand"><div className="brand-mark"><Waves size={22}/></div><div><b>RunFit</b><small>RUN • TRAIN • IMPROVE</small></div></div><div className="nav-label">WORKSPACE</div>{nav.map(([name,Icon])=><button key={name} className={tab===name?"nav active":"nav"} onClick={()=>setTab(name)}><Icon size={18}/>{name}</button>)}<div className="side-bottom"><div className="sync-dot"/> Local-first workout records<small>Preview mode · sample data</small></div></aside>
    <main className="main"><header className="topbar"><div><div className="eyebrow">YOUR FITNESS COMMAND CENTRE</div><h1>{tab}</h1></div><div className="top-actions"><span className="status"><span/> Ready to train</span><button className="avatar">RF</button></div></header>
    {tab==="Overview"&&<section className="page"><div className="hero"><div><div className="eyebrow light">CONSISTENCY BUILDS PERFORMANCE</div><h2>Every session<br/>moves you forward.</h2><p>Track your runs, gym sessions and PET preparation in one place.</p><button className="primary" onClick={()=>setTab("Run")}><Play size={16} fill="currentColor"/> Open running</button></div><div className="hero-art"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><Footprints size={76}/><span>RUNFIT</span></div></div><div className="metric-grid"><Metric icon={Footprints} label="This week" value="12.4 km" sub="Running distance"/><Metric icon={Clock3} label="Run time" value="1h 18m" sub="Total moving time"/><Metric icon={Dumbbell} label="Gym sessions" value="3" sub="This week"/><Metric icon={Trophy} label="1.6 KM best" value="06:12" sub="Personal best · sample"/></div><div className="two-col"><div className="panel"><div className="panel-head"><div><div className="eyebrow">RECENT ACTIVITY</div><h3>Latest sessions</h3></div><button className="text-button" onClick={()=>setTab("Calendar")}>View calendar ↗</button></div>{workouts.slice(0,4).map((w,i)=><div className="activity-row" key={i}><div className="activity-icon">{w.type==="Run"?<Footprints/>:<Dumbbell/>}</div><div className="activity-info"><b>{w.title}</b><small>{w.date} · {w.type}</small></div><strong>{w.type==="Run"?w.distance.toFixed(1)+" km":fmt(w.duration)}</strong></div>)}</div><div className="panel goal-panel"><div className="eyebrow">PET PREPARATION</div><h3>1.6 KM target</h3><div className="goal-time">06:12</div><p>Personal best · sample history</p><div className="progress"><i/></div><div className="goal-foot"><span>5 recorded attempts</span><span>View history →</span></div></div></div></section>}
    {tab==="Run"&&<section className="page run-page">
      {runStage==="home"&&<><div className="run-welcome"><div><div className="eyebrow">GPS RUN TRACKING</div><h2>Ready for a run?</h2><p>Choose a free run or set a distance or time target.</p></div><div className="run-welcome-icon"><Footprints size={54}/></div></div>
        <button className="start-run-card" onClick={startNormal}><span className="start-icon"><Play size={25} fill="currentColor"/></span><span><b>START RUNNING</b><small>Normal run · No target · Track until you finish</small></span><span className="start-arrow">→</span></button>
        <div className="target-entry"><div><div className="eyebrow">TRAIN WITH A GOAL</div><h3>Target Run</h3><p>Choose a distance to cover or a time to run.</p></div><button className="secondary" onClick={()=>setRunStage("targetSetup")}><Target size={16}/> Set target</button></div>
        <div className="alarm-entry"><div className="alarm-entry-icon"><Bell size={20}/></div><div><b>Run alarms</b><small>Get alerts after a chosen time or distance during your run.</small></div><button className="secondary" onClick={()=>setRunStage("alarmSetup")}><Settings2 size={15}/> Configure</button></div>
        <div className="run-info-grid"><div className="mini-info"><Zap size={18}/><b>Live pace & speed</b><small>See your running stats while moving.</small></div><div className="mini-info"><MapPin size={18}/><b>GPS route</b><small>Record and replay your route in the Android app.</small></div><div className="mini-info"><Flag size={18}/><b>Automatic splits</b><small>Record 400 m, 1 km and 1.6 km milestones.</small></div></div>
      </>}
      {runStage==="targetSetup"&&<div className="panel setup-panel"><button className="back-link" onClick={()=>setRunStage("home")}>← Back to run options</button><div className="eyebrow">TARGET RUN</div><h2>Choose your target</h2><div className="target-kind-grid"><button className={targetKind==="distance"?"kind-card selected":"kind-card"} onClick={()=>setTargetKind("distance")}><Footprints/><b>Distance Target</b><small>Run a selected distance</small></button><button className={targetKind==="time"?"kind-card selected":"kind-card"} onClick={()=>setTargetKind("time")}><Timer/><b>Time Target</b><small>Run for a selected duration</small></button></div>
        {targetKind==="distance"?<div className="setup-section"><label>Choose distance</label><div className="choice-grid">{DISTANCES.map(x=><button key={x} className={distanceChoice===x?"choice selected":"choice"} onClick={()=>setDistanceChoice(x)}>{x}</button>)}</div>{distanceChoice==="Manual"&&<div className="manual-field"><label>Enter distance in kilometres</label><input type="number" min="0.1" step="0.1" value={manualDistance} onChange={e=>setManualDistance(e.target.value)}/></div>}</div>:<div className="setup-section"><label>Choose running time</label><div className="choice-grid">{["1","5","10","15","20","30","45","60","Manual"].map(x=><button key={x} className={timeChoice===x?"choice selected":"choice"} onClick={()=>setTimeChoice(x)}>{x==="Manual"?"Manual":x+" min"}</button>)}</div>{timeChoice==="Manual"&&<div className="manual-field"><label>Enter time in minutes</label><input type="number" min="1" step="1" value={manualTime} onChange={e=>setManualTime(e.target.value)}/></div>}</div>}
        <div className="setup-alarm"><label className="check-label"><input type="checkbox" checked={alarmEnabled} onChange={e=>setAlarmEnabled(e.target.checked)}/> Enable progress alarm</label>{alarmEnabled&&<AlarmFields alarmKind={alarmKind} setAlarmKind={setAlarmKind} alarmEvery={alarmEvery} setAlarmEvery={setAlarmEvery}/>}</div>
        <button className="primary launch-target" onClick={startTarget} disabled={targetKind==="distance"&&(distanceChoice==="Manual"?Number(manualDistance)<=0:false)||targetKind==="time"&&(timeChoice==="Manual"?Number(manualTime)<=0:false)}><Play size={16} fill="currentColor"/> Start target run</button>
      </div>}
      {runStage==="alarmSetup"&&<div className="panel setup-panel"><button className="back-link" onClick={()=>setRunStage("home")}>← Back to run options</button><div className="eyebrow">AUDIO & ALERTS</div><h2>Run alarm settings</h2><p className="setup-copy">Choose how often RunFit should alert you during a normal or target run.</p><label className="check-label"><input type="checkbox" checked={alarmEnabled} onChange={e=>setAlarmEnabled(e.target.checked)}/> Enable alarms by default</label>{alarmEnabled&&<AlarmFields alarmKind={alarmKind} setAlarmKind={setAlarmKind} alarmEvery={alarmEvery} setAlarmEvery={setAlarmEvery}/>}<button className="primary launch-target" onClick={()=>setRunStage("home")}>Save alarm settings</button></div>}
      {runStage==="live"&&<div className="live-run-layout"><div className="panel live-main"><div className="live-top"><div><div className="eyebrow">{runKind==="normal"?"FREE RUN · NO TARGET":"TARGET RUN · "+(targetKind==="distance"?"DISTANCE":"TIME")}</div><h2>{running?"Run in progress":"Run paused"}</h2></div><span className="gps-pill"><span/> GPS preview</span></div><div className="live-map"><div className="map-grid"/><div className="map-route-demo"/><MapPin className="live-pin" size={25}/><div className="map-label"><span className="gps-dot"/> Map and live GPS route will appear in the Android app</div></div>
        <div className="live-stat-grid"><div><small>Distance</small><strong>{distance.toFixed(2)} <em>km</em></strong></div><div><small>Elapsed time</small><strong>{fmt(elapsed)}</strong></div><div><small>Current speed</small><strong>{distance>0?(distance/(Math.max(1,elapsed)/3600)).toFixed(1):"—"} <em>km/h</em></strong></div><div><small>Average pace</small><strong>{pace(elapsed,distance)}</strong></div></div>
        {runKind==="target"&&<div className="remaining-card"><div><small>{targetKind==="distance"?"DISTANCE REMAINING":"TIME REMAINING"}</small><strong>{targetKind==="distance"?remainingDistance.toFixed(2)+" km":fmt(remainingTime)}</strong></div><div className="remaining-track"><i style={{width:(targetKind==="distance"?Math.min(100,distance/Math.max(.01,targetDistance)*100):Math.min(100,elapsed/Math.max(1,elapsed+remainingTime)*100))+"%"}}/></div></div>}
        {alarmNotice&&<div className="alarm-toast"><Bell size={16}/>{alarmNotice}<button onClick={()=>setAlarmNotice("")}>Dismiss</button></div>}
        <div className="live-controls"><button className="primary" onClick={()=>setRunning(!running)}>{running?<><Pause size={16}/> Pause</>:<><Play size={16}/> Resume</>}</button><button className="finish-button" onClick={finishRun}><Flag size={16}/> Finish run</button></div><p className="hint">A target milestone records its exact time but does not end the workout. Only Finish run ends this session. GPS and live metrics shown here are simulated in this web preview.</p>
      </div><div className="panel live-side"><div className="eyebrow">RUN CONTROLS</div><h3>Session details</h3><div className="live-detail"><span>Run type</span><b>{runKind==="normal"?"Normal run":"Target run"}</b></div>{runKind==="target"&&<div className="live-detail"><span>Target</span><b>{targetKind==="distance"?targetDistance+" km":fmt(targetSeconds)+" duration"}</b></div>}<div className="live-detail"><span>Alarm</span><b>{alarmEnabled?"Every "+alarmEvery+(alarmKind==="distance"?" km":" min"):"Off"}</b></div><button className="secondary side-settings" onClick={()=>{setRunning(false);setRunStage("alarmSetup")}}><Settings2 size={15}/> Alarm settings</button><div className="milestone-list"><div className="eyebrow">AUTO MILESTONES</div>{["400 m","1 KM","1.6 KM","2 KM","3 KM","5 KM"].map(x=><div className="split-row"><span>{x}</span><b>Pending</b></div>)}</div></div></div>}
    </section>}
    {tab==="Calendar"&&<section className="page"><div className="calendar-layout"><div className="panel calendar-panel"><div className="panel-head"><div><div className="eyebrow">ACTIVITY CONSISTENCY</div><h3>December 2026</h3></div><span className="status"><span/> Tracking active</span></div><Calendar selectedDate={selectedDate} setSelectedDate={setSelectedDate} workouts={workouts}/><div className="legend"><span><i className="green"/>Workout completed</span><span><i className="red"/>Missed day</span><span><i className="white"/>Before start / future</span></div></div><div className="panel date-panel"><div className="eyebrow">SELECTED DATE</div><h3>{new Date(selectedDate+"T12:00:00").toLocaleDateString("en-IN",{day:"numeric",month:"long",year:"numeric"})}</h3>{selected.length?selected.map((w,i)=><div className="date-workout" key={i}><div className="activity-icon">{w.type==="Run"?<Footprints/>:<Dumbbell/>}</div><div><b>{w.title}</b><p>{w.note}</p><strong>{w.type==="Run"?w.distance.toFixed(2)+" km · "+fmt(w.duration):fmt(w.duration)+" duration"}</strong></div></div>):<div className="empty"><CalendarDays size={30}/><b>No workout recorded</b><span>This date has no saved activity in the preview.</span></div>}</div></div></section>}
    {tab==="Gym"&&<section className="page"><div className="panel gym-hero"><div><div className="eyebrow">STRENGTH & CONDITIONING</div><h2>Build strength.<br/>Track every rep.</h2><p>Plan muscle groups, record sets and reps, and follow your progress.</p><button className="primary" onClick={()=>setShowGym(true)}><Plus size={16}/> Log gym workout</button></div><Dumbbell size={92}/></div><div className="muscle-grid">{["Chest","Back","Shoulders","Biceps","Triceps","Legs","Abs","Cardio"].map((part,i)=><button className="muscle-card" onClick={()=>{setGymPart(part);setShowGym(true)}}><span>{["◉","▤","◈","◌","◍","⬟","◎","↗"][i]}</span><b>{part}</b><small>Plan session + exercises</small></button>)}</div>{showGym&&<div className="modal-backdrop"><div className="modal"><button className="close" onClick={()=>setShowGym(false)}>×</button><div className="eyebrow">NEW GYM SESSION</div><h3>Log your workout</h3><label>Muscle group</label><select value={gymPart} onChange={e=>setGymPart(e.target.value)}>{["Chest","Back","Shoulders","Biceps","Triceps","Legs","Abs","Cardio"].map(x=><option key={x}>{x}</option>)}</select><label>Exercises and notes</label><textarea value={gymNote} onChange={e=>setGymNote(e.target.value)}/><button className="primary full" onClick={addGym}>Save workout</button></div></div>}</section>}
    {tab==="History"&&<section className="page"><div className="panel history-panel"><div className="panel-head"><div><div className="eyebrow">PERSONAL RECORDS</div><h3>Target performance</h3></div><select value={target} onChange={e=>setTarget(e.target.value)}><option>400 m</option><option>1 KM</option><option>1.6 KM</option><option>2 KM</option><option>3 KM</option><option>5 KM</option></select></div><div className="history-cards"><Stat label="Fastest time" value={fmt(stats.fastest)} date={stats.fastDate} tone="good"/><Stat label="Slowest time" value={fmt(stats.slowest)} date={stats.slowDate} tone="bad"/><Stat label="Average time" value={fmt(stats.average)} date="Across 5 sample attempts"/></div><div className="eyebrow table-eyebrow">RECORDED ATTEMPTS · SAMPLE DATA</div><div className="attempt-list">{sampleAttempts.map((a,i)=><div className="attempt-row" key={a.date}><span>{a.date}</span><b>{fmt(a.seconds)}</b><small>{i===1?"Personal best":i===4?"Slowest attempt":"Completed"}</small></div>)}</div><p className="hint">Fastest means the shortest elapsed time; slowest means the longest. Average uses completed records for the selected exact target only.</p></div></section>}
    </main>
    {showGym&&tab!=="Gym"&&null}
  </div>;
}
function AlarmFields({alarmKind,setAlarmKind,alarmEvery,setAlarmEvery}){return <div className="alarm-fields"><div className="choice-grid two">{["distance","time"].map(k=><button className={alarmKind===k?"choice selected":"choice"} onClick={()=>setAlarmKind(k)}>{k==="distance"?"After distance":"After time"}</button>)}</div><label>{alarmKind==="distance"?"Alert every (km)":"Alert every (minutes)"}</label><input type="number" min="1" step={alarmKind==="distance"?"0.1":"1"} value={alarmEvery} onChange={e=>setAlarmEvery(e.target.value)}/><small>Example: every 1 km or every 5 minutes.</small></div>}
function Metric({icon:Icon,label,value,sub}){return <div className="metric"><Icon size={19}/><small>{label}</small><b>{value}</b><span>{sub}</span></div>}
function Stat({label,value,date,tone}){return <div className="stat-card"><small>{label}</small><strong className={tone}>{value}</strong><span>{date}</span></div>}
function Calendar({selectedDate,setSelectedDate,workouts}){const start=new Date(2026,11,1),offset=(start.getDay()+6)%7,days=31,startDate="2026-12-20";return <div className="calendar-grid">{["MON","TUE","WED","THU","FRI","SAT","SUN"].map(x=><b className="weekday" key={x}>{x}</b>)}{Array.from({length:offset},(_,i)=><span key={"blank"+i}/>)}{Array.from({length:days},(_,i)=>{const d=new Date(2026,11,i+1),key=dateKey(d),has=workouts.some(w=>w.date===key),past=key>=startDate&&key<"2026-12-30";return <button key={key} className={"day "+(has?"done":past?"missed":"neutral")+(selectedDate===key?" chosen":"")} onClick={()=>setSelectedDate(key)}>{i+1}{has&&<i/>}</button>})}</div>}
createRoot(document.getElementById("root")).render(<App/>);
