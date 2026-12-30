import React, { useEffect, useMemo, useState } from "react";
import { parseYouTubeLink } from "./youtube.js";
import { Music2, Youtube, FolderOpen, Plus, Play, Pause, SkipBack, SkipForward, Trash2, ListMusic, ExternalLink } from "lucide-react";

const STORE_KEY = "runfit_music_library_v1";
const defaultLibrary = { playlists: [{ id: "running", name: "Running", tracks: [] }, { id: "workout", name: "Workout", tracks: [] }] };
const readLibrary = () => {
  try {
    const native = window.RunFitNative?.loadMusicLibrary?.();
    if (native) return JSON.parse(native);
    return JSON.parse(localStorage.getItem(STORE_KEY) || JSON.stringify(defaultLibrary));
  } catch { return defaultLibrary; }
};

export default function MusicScreen({ onPlayLocal, onPauseLocal, onResumeLocal, onStopLocal, onImportLocal }) {
  const [library, setLibrary] = useState(readLibrary);
  const [playlistName, setPlaylistName] = useState("");
  const [selected, setSelected] = useState("running");
  const [url, setUrl] = useState("");
  const [activeVideo, setActiveVideo] = useState("");
  const [activePlaylist, setActivePlaylist] = useState("");
  const [nowPlaying, setNowPlaying] = useState(() => { try { return JSON.parse(localStorage.getItem("runfit_music_now") || "null"); } catch { return null; } });
  const [playing, setPlaying] = useState(false);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const serialized = JSON.stringify(library);
    localStorage.setItem(STORE_KEY, serialized);
    if (window.RunFitNative?.hasStorageFolder?.()) {
      const saved = window.RunFitNative.saveMusicLibrary(serialized);
      if (!saved) setNotice("Playlist metadata could not be saved to RunFit storage. Check folder permission.");
    }
  }, [library]);
  useEffect(() => {
    const persistAfterStorageSetup = () => {
      const serialized = JSON.stringify(library);
      localStorage.setItem(STORE_KEY, serialized);
      window.RunFitNative?.saveMusicLibrary?.(serialized);
    };
    window.addEventListener("runfit-storage-ready", persistAfterStorageSetup);
    return () => window.removeEventListener("runfit-storage-ready", persistAfterStorageSetup);
  }, [library]);
  useEffect(() => {
    const onImported = (event) => {
      const tracks = event.detail?.tracks || [];
      if (!tracks.length) return;
      setLibrary(prev => ({ ...prev, playlists: prev.playlists.map(p => p.id === selected ? { ...p, tracks: [...p.tracks, ...tracks] } : p) }));
      setNotice(tracks.length + " audio file(s) added to this playlist.");
    };
    window.addEventListener("runfit-audio-imported", onImported);
    return () => window.removeEventListener("runfit-audio-imported", onImported);
  }, [selected]);
  const playlist = useMemo(() => library.playlists.find(p => p.id === selected) || library.playlists[0], [library, selected]);
  const createPlaylist = () => {
    const name = playlistName.trim();
    if (!name) return;
    const id = "pl_" + Date.now();
    setLibrary(prev => ({ ...prev, playlists: [...prev.playlists, { id, name, tracks: [] }] }));
    setSelected(id); setPlaylistName("");
  };
  const addYoutube = () => {
    const parsed = parseYouTubeLink(url);
    if (!parsed) { setNotice("Valid YouTube video or playlist link paste करें."); return; }
    const track = parsed.type === "youtube_playlist"
      ? { id: "ytpl_" + Date.now(), type: "youtube_playlist", playlistId: parsed.playlistId, title: "YouTube playlist " + parsed.playlistId, url: url.trim() }
      : { id: "yt_" + Date.now(), type: "youtube", videoId: parsed.videoId, playlistId: parsed.playlistId, title: "YouTube video " + parsed.videoId, url: url.trim() };
    if (track.type === "youtube") { setActiveVideo(track.videoId); setActivePlaylist(track.playlistId || ""); }
    else { setActiveVideo(""); setActivePlaylist(track.playlistId); }
    setLibrary(prev => ({ ...prev, playlists: prev.playlists.map(p => p.id === selected ? { ...p, tracks: [...p.tracks, track] } : p) }));
    setUrl("");
    setNotice(track.type === "youtube_playlist" ? "YouTube playlist added. Open it in the visible player." : "YouTube video added.");
  };
  const removeTrack = (id) => setLibrary(prev => ({ ...prev, playlists: prev.playlists.map(p => p.id === selected ? { ...p, tracks: p.tracks.filter(t => t.id !== id) } : p) }));
  const playTrack = (track) => {
    if (track.type === "youtube" || track.type === "youtube_playlist") { setActiveVideo(track.videoId || ""); setActivePlaylist(track.playlistId || ""); setNowPlaying(track); setPlaying(true); localStorage.setItem("runfit_music_now", JSON.stringify(track)); window.dispatchEvent(new CustomEvent("runfit-music-now-playing", { detail: track })); return; }
    setNowPlaying(track); setPlaying(true); localStorage.setItem("runfit_music_now", JSON.stringify(track)); window.dispatchEvent(new CustomEvent("runfit-music-now-playing", { detail: track })); onPlayLocal?.(track);
  };
  return <section className="page music-page">
    <div className="music-hero"><div><div className="eyebrow light">YOUR SOUNDTRACK</div><h2>RunFit Music</h2><p>Build playlists for running and training. Local audio works offline and in the background.</p></div><Music2 size={76}/></div>
    <div className="music-layout">
      <div className="panel">
        <div className="panel-head"><div><div className="eyebrow">LIBRARY</div><h3>Your Playlists</h3></div><ListMusic color="#bef264"/></div>
        <div className="music-playlists">{library.playlists.map(p => <button key={p.id} className={selected === p.id ? "music-playlist active" : "music-playlist"} onClick={() => setSelected(p.id)}><ListMusic size={17}/><span>{p.name}</span><small>{p.tracks.length}</small></button>)}</div>
        <div className="music-create"><input value={playlistName} onChange={e => setPlaylistName(e.target.value)} placeholder="New playlist name"/><button className="primary" onClick={createPlaylist}><Plus size={15}/> Create</button></div>
      </div>
      <div className="panel">
        <div className="panel-head"><div><div className="eyebrow">ADD MUSIC</div><h3>{playlist?.name || "Playlist"}</h3></div></div>
        <div className="music-add-row"><input value={url} onChange={e => setUrl(e.target.value)} placeholder="Paste YouTube video or playlist URL"/><button className="secondary" onClick={addYoutube}><Youtube size={16}/> Add link</button></div>
        <button className="secondary" onClick={() => onImportLocal?.(selected)}><FolderOpen size={16}/> Import local audio files</button>
        <p className="music-note">YouTube videos use the official embedded player and must remain visible while playing. For screen-off/background listening, add local audio files.</p>
        {notice && <p className="music-notice" role="status">{notice}</p>}
        <div className="music-track-list">{(playlist?.tracks || []).map(track => <div className="music-track" key={track.id}><div className="music-track-icon">{track.type?.startsWith("youtube") ? <Youtube/> : <Music2/>}</div><div className="music-track-info"><b>{track.title || track.name}</b><small>{track.type === "youtube_playlist" ? "YouTube playlist · foreground playback" : track.type === "youtube" ? "YouTube video · foreground playback" : "Local audio · background capable"}</small></div><button className="icon-btn" aria-label="Play track" onClick={() => playTrack(track)}><Play size={17}/></button><button className="icon-btn" aria-label="Remove track" onClick={() => removeTrack(track.id)}><Trash2 size={16}/></button></div>)}</div>
      </div>
    </div>
    {(activeVideo || activePlaylist) && <div className="panel youtube-panel"><div className="panel-head"><h3>YouTube Player</h3><a href={activeVideo ? "https://www.youtube.com/watch?v=" + activeVideo + (activePlaylist ? "&list=" + activePlaylist : "") : "https://www.youtube.com/playlist?list=" + activePlaylist} target="_blank" rel="noreferrer"><ExternalLink size={15}/> Open in YouTube</a></div><div className="youtube-frame"><iframe title="YouTube video player" src={activeVideo ? "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(activeVideo) + (activePlaylist ? "?list=" + encodeURIComponent(activePlaylist) : "?playsinline=1&rel=0") : "https://www.youtube-nocookie.com/embed/videoseries?list=" + encodeURIComponent(activePlaylist) + "&playsinline=1&rel=0"} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen/></div></div>}
    <div className="music-now-playing"><div className="music-track-icon"><Music2/></div><div className="music-track-info"><b>{nowPlaying?.title || nowPlaying?.name || "Nothing playing"}</b><small>{nowPlaying?.type?.startsWith("youtube") ? "YouTube · foreground only" : nowPlaying ? "Local music" : "Choose a track"}</small></div>{nowPlaying?.type !== "youtube" && <><button className="icon-btn" onClick={() => { onPauseLocal?.(); setPlaying(false); }}><Pause size={17}/></button><button className="icon-btn" onClick={() => { onResumeLocal?.(); setPlaying(true); }}><Play size={17}/></button><button className="icon-btn" onClick={() => { onStopLocal?.(); setPlaying(false); }}><SkipForward size={17}/></button></>}</div>
  </section>;
}
