export const youtubeId = (raw) => {
  try {
    const candidate = raw.trim();
    const u = new URL(/^[a-z]+:\/\//i.test(candidate) ? candidate : "https://" + candidate);
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    const allowed = ["youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com", "youtu.be"];
    if (!allowed.includes(host)) return "";
    let id = "";
    if (host === "youtu.be") id = u.pathname.split("/").filter(Boolean)[0] || "";
    else if (u.searchParams.get("v")) id = u.searchParams.get("v");
    else {
      const parts = u.pathname.split("/").filter(Boolean);
      if (["embed", "shorts", "live", "v"].includes(parts[0])) id = parts[1] || "";
    }
    return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : "";
  } catch { return ""; }
};