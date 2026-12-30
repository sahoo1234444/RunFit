import React, { useEffect, useMemo, useState, useRef } from "react";
import { parseYouTubeLink } from "./youtube.js";
import { Music2, Youtube, FolderOpen, Plus, Play, Pause, SkipBack, SkipForward, Trash2, ListMusic, Lock, Unlock, FolderPlus, X } from "lucide-react";

const STORE_KEY = "runfit_music_library_v1";
const defaultLibrary = { playlists: [{ id: "running", name: "Running", tracks: [] }, { id: "workout", name: "Workout", tracks: [] }] };
const readLibrary = () => {
  try {
    const native = window.RunFitNative?.loadMusicLibrary?.();
    if (native) return JSON.parse(native);
    return JSON.parse(localStorage.getItem(STORE_KEY) || JSON.stringify(defaultLibrary));
  } catch { return defaultLibrary; }
};

export default function MusicScreen({ onPlayLocal, onPauseLocal, onResumeLocal, onStopLocal, onImportLocal, onPlayQueue }) {
  const [library, setLibrary] = useState(readLibrary);
  const [playlistName, setPlaylistName] = useState("");
  const [selected, setSelected] = useState("running");
  const [url, setUrl] = useState("");
  const [activeVideo, setActiveVideo] = useState("");
  const [activePlaylist, setActivePlaylist] = useState("");
  const [nowPlaying, setNowPlaying] = useState(() => { try { return JSON.parse(localStorage.getItem("runfit_music_now") || "null"); } catch { return null; } });
  const [playing, setPlaying] = useState(false);
  const youtubeFrameRef = useRef(null);
  const sendYouTubeCommand = command => {
    const frame = youtubeFrameRef.current;
    if (frame?.contentWindow) frame.contentWindow.postMessage(JSON.stringify({ event: "command", func: command, args: [] }), "https://www.youtube-nocookie.com");
  };
  const [notice, setNotice] = useState("");
  const [locked, setLocked] = useState(false);
  const taps = useRef([]);
  const playlist = useMemo(() => library.playlists.find(p => p.id === selected) || library.playlists[0], [library, selected]);

  useEffect(() => {
    const serialized = JSON.stringify(library);
    localStorage.setItem(STORE_KEY, serialized);
    if (window.RunFitNative?.saveMusicLibrary) {
      const saved = window.RunFitNative.saveMusicLibrary(serialized);
      if (!saved) setNotice("Music library could not be saved to device storage.");
    }
  }, [library]);

  useEffect(() => {
    const onImported = (event) => {
      const tracks = event.detail?.tracks || [];
      if (!tracks.length) return;
      setLibrary(prev => ({ ...prev, playlists: prev.playlists.map(p => p.id === selected ? { ...p, tracks: [...tracks.slice().reverse(), ...p.tracks] } : p) }));
      setNotice(tracks.length + " audio file(s) copied into " + playlist?.name + ".");
    };
    const onError = event => setNotice(event.detail?.message || "Audio import failed.");
    window.addEventListener("runfit-audio-imported", onImported);
    window.addEventListener("runfit-music-error", onError);
    return () => { window.removeEventListener("runfit-audio-imported", onImported); window.removeEventListener("runfit-music-error", onError); };
  }, [selected, playlist?.name]);

  const createPlaylist = () => {
    const name = playlistName.trim();
    if (!name) return;
    if (library.playlists.some(p => p.name.toLowerCase() === name.toLowerCase())) { setNotice("A folder with this name already exists."); return; }
    const id = "pl_" + Date.now();
    const folderReady = window.RunFitNative?.createMusicFolder?.(name);
    if (window.RunFitNative?.isAvailable?.() && folderReady === false) { setNotice("Could not create the folder in RunFit storage. Check folder permission."); return; }
    setLibrary(prev => ({ ...prev, playlists: [...prev.playlists, { id, name, tracks: [] }] }));
    setSelected(id); setPlaylistName(""); setNotice("Folder created: " + name);
  };

  const addYoutube = async () => {
    const parsed = parseYouTubeLink(url);
    if (!parsed) { setNotice("Paste a valid YouTube video or playlist link."); return; }
    if (parsed.type === "youtube_playlist") {
      const apiKey = import.meta.env.VITE_YOUTUBE_API_KEY;
      if (!apiKey) {
        const fallback = { id: "ytpl_" + Date.now(), type: "youtube_playlist", playlistId: parsed.playlistId, title: "YouTube playlist " + parsed.playlistId, url: url.trim() };
        setLibrary(prev => ({ ...prev, playlists: prev.playlists.map(p => p.id === selected ? { ...p, tracks: [fallback, ...p.tracks] } : p) }));
        setActiveVideo(""); setActivePlaylist(parsed.playlistId); setUrl(""); setNotice("API key missing in this build; opening the embedded playlist.");
        return;
      }
      setNotice("Loading playlist from YouTube…");
      try {
        const items = []; let pageToken = "";
        do {
          const endpoint = new URL("https://www.googleapis.com/youtube/v3/playlistItems");
          endpoint.searchParams.set("part", "snippet,contentDetails"); endpoint.searchParams.set("maxResults", "50");
          endpoint.searchParams.set("playlistId", parsed.playlistId); endpoint.searchParams.set("key", apiKey);
          if (pageToken) endpoint.searchParams.set("pageToken", pageToken);
          const response = await fetch(endpoint); const payload = await response.json();
          if (!response.ok || payload.error) throw new Error(payload.error?.errors?.[0]?.reason || payload.error?.message || ("HTTP " + response.status));
          for (const item of payload.items || []) {
            const videoId = item.contentDetails?.videoId || item.snippet?.resourceId?.videoId;
            if (videoId) items.push({ id: "yt_" + videoId + "_" + items.length, type: "youtube", videoId, playlistId: parsed.playlistId, title: item.snippet?.title || "YouTube video", url: "https://www.youtube.com/watch?v=" + videoId + "&list=" + parsed.playlistId });
          }
          pageToken = payload.nextPageToken || "";
        } while (pageToken);
        if (!items.length) throw new Error("No available videos found in this playlist.");
        setLibrary(prev => ({ ...prev, playlists: prev.playlists.map(p => p.id === selected ? { ...p, tracks: [...items.slice().reverse(), ...p.tracks] } : p) }));
        setActiveVideo(items[0].videoId); setActivePlaylist(parsed.playlistId); setUrl(""); setNotice(items.length + " YouTube videos added.");
      } catch (error) { setNotice("YouTube playlist import failed: " + (error?.message || "Unknown error")); }
      return;
    }
    const track = { id: "yt_" + Date.now(), type: "youtube", videoId: parsed.videoId, playlistId: parsed.playlistId, title: "YouTube video " + parsed.videoId, url: url.trim() };
    setLibrary(prev => ({ ...prev, playlists: prev.playlists.map(p => p.id === selected ? { ...p, tracks: [track, ...p.tracks] } : p) }));
    setActiveVideo(track.videoId); setActivePlaylist(track.playlistId || ""); setUrl(""); setNotice("YouTube video added.");
  };

  const removeTrack = id => setLibrary(prev => ({ ...prev, playlists: prev.playlists.map(p => p.id === selected ? { ...p, tracks: p.tracks.filter(t => t.id !== id) } : p) }));
  const playTrack = track => {
    if (track.type?.startsWith("youtube")) {
      setActiveVideo(track.videoId || ""); setActivePlaylist(track.playlistId || ""); setNowPlaying(track); setPlaying(true);
      localStorage.setItem("runfit_music_now", JSON.stringify(track)); return;
    }
    const queue = (playlist?.tracks || []).filter(t => t.type === "local");
    const index = queue.findIndex(t => t.id === track.id);
    setNowPlaying(track); setPlaying(true); localStorage.setItem("runfit_music_now", JSON.stringify(track));
    onPlayQueue?.(queue, Math.max(index, 0));
  };
  const playAll = () => {
    const queue = (playlist?.tracks || []).filter(t => t.type === "local");
    if (!queue.length) { setNotice("Add local audio to this folder first."); return; }
    playTrack(queue[0]);
  };
  const lockTap = () => {
    const now = Date.now(); taps.current = [...taps.current.filter(t => now - t < 650), now];
    if (taps.current.length >= 2) { setLocked(false); taps.current = []; }
  };

  return <section className={"page music-page music-fullscreen" + (locked ? " music-is-locked" : "")} onTouchEnd={locked ? lockTap : undefined} onDoubleClick={locked ? () => setLocked(false) : undefined}>
    <div className="music-lock-corner"><button className="music-lock-button" onClick={() => { setLocked(v => !v); taps.current = []; }} aria-label={locked ? "Unlock music screen" : "Lock music screen"}>{locked ? <Unlock size={16}/> : <Lock size={16}/>}<span>{locked ? "Unlock" : "Lock"}</span></button></div>
    <div className="music-hero"><div><div className="eyebrow light">YOUR SOUNDTRACK</div><h2>RunFit Music</h2><p>Offline playlists · background playback · running-safe controls</p></div><Music2 size={64}/></div>
    <div className="music-layout">
      <div className="panel">
        <div className="panel-head"><div><div className="eyebrow">YOUR MUSIC FOLDERS</div><h3>Library</h3></div><FolderOpen color="#bef264"/></div>
        <div className="music-playlists">{library.playlists.map(p => <button key={p.id} className={selected === p.id ? "music-playlist active" : "music-playlist"} onClick={() => setSelected(p.id)}><FolderOpen size={18}/><span>{p.name}</span><small>{p.tracks.length}</small></button>)}</div>
        <div className="music-create"><input value={playlistName} onChange={e => setPlaylistName(e.target.value)} placeholder="New folder name"/><button className="primary" onClick={createPlaylist}><FolderPlus size={15}/> Add Folder</button></div>
      </div>
      <div className="panel">
        <div className="panel-head"><div><div className="eyebrow">FOLDER CONTENTS</div><h3>{playlist?.name || "Music folder"}</h3></div><button className="secondary" onClick={playAll}><Play size={15}/> Play all</button></div>
        <button className="secondary music-add-local" onClick={() => onImportLocal?.(selected, playlist?.name || "Music")}><Plus size={16}/> Add Music to {playlist?.name || "folder"}</button>
        <div className="music-add-row"><input value={url} onChange={e => setUrl(e.target.value)} placeholder="YouTube video / playlist URL"/><button className="secondary" onClick={addYoutube}><Youtube size={16}/> Add YouTube</button></div>
        {notice && <p className="music-notice" role="status">{notice}</p>}
        <div className="music-track-list">{(playlist?.tracks || []).map((track, index) => <div className="music-track" key={track.id}><div className="music-track-icon">{track.type?.startsWith("youtube") ? <Youtube/> : <Music2/>}</div><div className="music-track-info"><b>{String(index + 1).padStart(2, "0")}. {track.title || track.name}</b><small>{track.type?.startsWith("youtube") ? "YouTube · foreground playback" : "Local audio · background playback"}</small></div><button className="icon-btn" aria-label="Play track" onClick={() => playTrack(track)}><Play size={17}/></button><button className="icon-btn" aria-label="Remove track" onClick={() => removeTrack(track.id)}><Trash2 size={16}/></button></div>)}</div>
      </div>
    </div>
    {(activeVideo || activePlaylist) && <div className="panel youtube-panel"><div className="panel-head"><h3>YouTube Player</h3></div><div className="youtube-frame"><iframe ref={youtubeFrameRef} title="YouTube video player" src={activeVideo ? "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(activeVideo) + (activePlaylist ? "?list=" + encodeURIComponent(activePlaylist) : "?playsinline=1&rel=0") + "&enablejsapi=1&origin=https%3A%2F%2Fappassets.androidplatform.net" : "https://www.youtube-nocookie.com/embed/videoseries?list=" + encodeURIComponent(activePlaylist) + "&playsinline=1&rel=0&enablejsapi=1&origin=https%3A%2F%2Fappassets.androidplatform.net"} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen/></div></div>}
    <div className="music-now-playing"><div className="music-track-icon"><Music2/></div><div className="music-track-info"><b>{nowPlaying?.title || nowPlaying?.name || "Nothing playing"}</b><small>{nowPlaying?.type?.startsWith("youtube") ? "YouTube · foreground" : nowPlaying ? (playing ? "Local music · playing in background" : "Local music · paused") : "Choose a track"}</small></div><button className="icon-btn" aria-label="Pause" onClick={() => { if (nowPlaying?.type?.startsWith("youtube")) sendYouTubeCommand("pauseVideo"); else onPauseLocal?.(); setPlaying(false); }}><Pause size={17}/></button><button className="icon-btn" aria-label="Play" onClick={() => { if (nowPlaying?.type?.startsWith("youtube")) sendYouTubeCommand("playVideo"); else onResumeLocal?.(); setPlaying(true); }}><Play size={17}/></button><button className="icon-btn" aria-label="Next" onClick={() => { if (nowPlaying?.type?.startsWith("youtube")) sendYouTubeCommand("nextVideo"); else onStopLocal?.(); setPlaying(false); }}><SkipForward size={17}/></button></div>
    {locked && <div className="music-lock-overlay"><div className="music-lock-message"><Lock size={44}/><strong>SCREEN LOCKED</strong><span>Double-tap or triple-tap anywhere to unlock</span></div></div>}
  </section>;
}
