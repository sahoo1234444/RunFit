import test from "node:test";
import assert from "node:assert/strict";
import { youtubeId } from "../src/youtube.js";

test("accepts standard YouTube watch links", () => {
  assert.equal(youtubeId("https://www.youtube.com/watch?v=dQw4w9WgXcQ"), "dQw4w9WgXcQ");
});
test("accepts short, mobile, music, shorts and embed links", () => {
  for (const url of [
    "https://youtu.be/dQw4w9WgXcQ?t=30",
    "https://m.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://music.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://youtube.com/shorts/dQw4w9WgXcQ",
    "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"
  ]) assert.equal(youtubeId(url), "dQw4w9WgXcQ", url);
});
test("accepts links without scheme and rejects invalid or non-YouTube URLs", () => {
  assert.equal(youtubeId("youtu.be/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(youtubeId("https://example.com/watch?v=dQw4w9WgXcQ"), "");
  assert.equal(youtubeId("https://youtube.com/watch?v=bad"), "");
  assert.equal(youtubeId("not a url"), "");
});
