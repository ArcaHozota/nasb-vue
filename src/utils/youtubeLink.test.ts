import { describe, expect, it } from "vitest";
import {
  safeYoutubeUrl,
  youtubeLinkError,
  YOUTUBE_LINK_MESSAGE,
} from "./youtubeLink";

describe("safeYoutubeUrl", () => {
  it("YouTube の http/https のリンクは開いてよい", () => {
    expect(safeYoutubeUrl("https://youtu.be/AAAAAAAAAAA")).toBe(
      "https://youtu.be/AAAAAAAAAAA",
    );
    expect(
      safeYoutubeUrl(" https://www.youtube.com/watch?v=AAAAAAAAAAA "),
    ).toBe("https://www.youtube.com/watch?v=AAAAAAAAAAA");
    expect(safeYoutubeUrl("http://m.youtube.com/watch?v=x")).toBe(
      "http://m.youtube.com/watch?v=x",
    );
  });

  it("javascript: などの危ないリンク、他のサイト、形の崩れたものは開かない", () => {
    for (const bad of [
      "javascript:alert(1)",
      "JavaScript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "https://example.com/x",
      "https://evil.youtu.be.example.com/",
      "youtu.be/AAAAAAAAAAA",
      "",
      "   ",
      null,
      undefined,
    ]) {
      expect(safeYoutubeUrl(bad), String(bad)).toBeNull();
    }
  });

  it("入力欄のチェックは、YouTube のリンクでなければ文言を返す", () => {
    expect(youtubeLinkError("https://youtu.be/AAAAAAAAAAA")).toBe("");
    expect(youtubeLinkError("javascript:alert(1)")).toBe(YOUTUBE_LINK_MESSAGE);
  });
});
