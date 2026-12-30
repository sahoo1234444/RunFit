export const youtubeId = (raw) => {
  try {
    const input = String(raw ?? "").trim();
    if (!input) return "";

    // Accept a URL pasted with surrounding text or punctuation.
    const match = input.match(/(?:https?:\/\/)?(?:www\.|m\.|music\.)?(?:youtube\.com|youtube-nocookie\.com|youtu\.be)\/[^\s<>"]+/i);
    const candidate = (match ? match[0] : input).replace(/[),.\]}]+$/, "");
    const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(candidate) ? candidate : "https://" + candidate);
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    const isYoutubeHost = host === "youtube.com" || host.endsWith(".youtube.com") ||
      host === "youtube-nocookie.com" || host.endsWith(".youtube-nocookie.com") || host === "youtu.be";
    if (!isYoutubeHost) return "";

    let id = "";
    if (host === "youtu.be") {
      id = u.pathname.split("/").filter(Boolean)[0] || "";
    } else {
      id = u.searchParams.get("v") || u.searchParams.get("vi") || "";
      if (!id) {
        const parts = u.pathname.split("/").filter(Boolean);
        if (["embed", "shorts", "live", "v", "e"].includes(parts[0])) id = parts[1] || "";
      }
      // YouTube attribution links sometimes wrap the actual watch URL in ?u=.
      if (!id && u.pathname === "/attribution_link") {
        const nested = u.searchParams.get("u");
        if (nested) return youtubeId(new URL(nested, "https://www.youtube.com").toString());
      }
    }
    return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : "";
  } catch {
    return "";
  }
};
