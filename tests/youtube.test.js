import test from "node:test";
import assert from "node:assert/strict";
import { youtubeId } from "../src/youtube.js";

const id = "dQw4w9WgXcQ";

test("accepts standard YouTube watch links", () => {
  assert.equal(youtubeId("https://www.youtube.com/watch?v=" + id), id);
});
test("accepts short, mobile, music, shorts, live and embed links", () => {
  for (const url of [
    "https://youtu.be/" + id + "?t=30",
    "https://m.youtube.com/watch?v=" + id,
    "https://music.youtube.com/watch?v=" + id,
    "https://youtube.com/shorts/" + id,
    "https://www.youtube-nocookie.com/embed/" + id,
    "https://youtube.com/live/" + id,
    "youtube.com/watch?v=" + id
  ]) assert.equal(youtubeId(url), id, url);
});
test("accepts a YouTube URL pasted with surrounding text", () => {
  assert.equal(youtubeId("Here is the video: https://youtu.be/" + id + "?si=abc"), id);
});
test("accepts wrapped attribution links", () => {
  const nested = encodeURIComponent("/watch?v=" + id);
  assert.equal(youtubeId("https://www.youtube.com/attribution_link?u=" + nested), id);
});
test("rejects invalid or non-YouTube URLs", () => {
  assert.equal(youtubeId("https://example.com/watch?v=" + id), "");
  assert.equal(youtubeId("https://youtube.com/watch?v=bad"), "");
  assert.equal(youtubeId("not a url"), "");
  assert.equal(youtubeId(""), "");
});
