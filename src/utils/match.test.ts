import { describe, expect, it } from "vitest";
import { hymnNo, matchOf } from "./match";

describe("matchOf", () => {
  it("一致度ごとの文言と色(テーマの色の名前)", () => {
    expect(matchOf("CADMIUM")).toEqual({
      label: "よく一致",
      color: "match-cadmium",
      dot: "match-cadmium",
    });
    expect(matchOf("BURGUNDY").label).toBe("一致");
    expect(matchOf("NAPLES").label).toBe("やや一致");
  });
  it("それ以外は「関連」", () => {
    expect(matchOf("SNOWY").label).toBe("関連");
    expect(matchOf("").label).toBe("関連");
  });
});

describe("hymnNo", () => {
  it("ページをまたいだ通し番号を2桁以上で返す", () => {
    expect(hymnNo(1, 10, 0)).toBe("01");
    expect(hymnNo(1, 10, 9)).toBe("10");
    expect(hymnNo(3, 10, 4)).toBe("25");
    expect(hymnNo(11, 10, 9)).toBe("110");
  });
});
