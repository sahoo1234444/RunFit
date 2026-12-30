export const parseYouTubeLink = (raw) => {
  try {
    const input = String(raw ?? "").trim();
    if (!input) return null;
    const match = input.match(/(?:https?:\/\/)?(?:www\.|m\.|music\.)?(?:youtube\.com|youtube-nocookie\.com|youtu\.be)\/[^\s<>"]+/i);
    const candidate = (match ? match[0] : input).replace(/[),.\]}]+$/, "");
    const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(candidate) ? candidate : "https://" + candidate);
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    if (!(host === "youtube.com" || host.endsWith(".youtube.com") || host === "youtube-nocookie.com" || host.endsWith(".youtube-nocookie.com") || host === "youtu.be")) return null;

    const playlistId = u.searchParams.get("list") || "";
    let videoId = "";
    if (host === "youtu.be") videoId = u.pathname.split("/").filter(Boolean)[0] || "";
    else {
      videoId = u.searchParams.get("v") || u.searchParams.get("vi") || "";
      if (!videoId) {
        const parts = u.pathname.split("/").filter(Boolean);
        if (["embed", "shorts", "live", "v", "e"].includes(parts[0])) videoId = parts[1] || "";
      }
      if (!videoId && u.pathname === "/attribution_link") {
        const nested = u.searchParams.get("u");
        if (nested) return parseYouTubeLink(new URL(nested, "https://www.youtube.com").toString());
      }
    }

    const validVideo = /^[A-Za-z0-9_-]{11}$/.test(videoId);
    const validPlaylist = /^[A-Za-z0-9_-]{10,100}$/.test(playlistId);
    if (validVideo) return { type: "youtube", videoId, playlistId: validPlaylist ? playlistId : "" };
    if (validPlaylist) return { type: "youtube_playlist", playlistId };
    return null;
  } catch {
    return null;
  }
};

export const youtubeId = (raw) => {
  const parsed = parseYouTubeLink(raw);
  return parsed?.videoId || "";
};
