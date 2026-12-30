import test from "node:test";
import assert from "node:assert/strict";
import { parseYouTubeLink, youtubeId } from "../src/youtube.js";

const id = "dQw4w9WgXcQ";
test("accepts video links", () => {
  for (const url of ["https://www.youtube.com/watch?v=" + id, "https://youtu.be/" + id + "?t=30", "https://m.youtube.com/watch?v=" + id, "https://youtube.com/shorts/" + id, "https://youtube.com/live/" + id, "https://youtube.com/embed/" + id, "youtube.com/watch?v=" + id]) {
    assert.equal(youtubeId(url), id, url);
  }
});
test("accepts playlist links", () => {
  const parsed = parseYouTubeLink("https://www.youtube.com/playlist?list=PL1234567890ABCDE");
  assert.deepEqual(parsed, { type: "youtube_playlist", playlistId: "PL1234567890ABCDE" });
  assert.equal(parseYouTubeLink("https://youtube.com/watch?v=" + id + "&list=PL1234567890ABCDE").playlistId, "PL1234567890ABCDE");
});
test("accepts a URL pasted with surrounding text", () => {
  assert.equal(youtubeId("Video: https://youtu.be/" + id + "?si=abc"), id);
});
test("rejects invalid and non-YouTube links", () => {
  assert.equal(parseYouTubeLink("https://example.com/watch?v=" + id), null);
  assert.equal(parseYouTubeLink("https://youtube.com/watch?v=bad"), null);
  assert.equal(parseYouTubeLink(""), null);
});
