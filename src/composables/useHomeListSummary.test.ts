import { describe, expect, it } from "vitest";
import { reactive } from "vue";
import { listCaption, useHomeListSummary } from "./useHomeListSummary";

describe("listCaption", () => {
  it("検索していないときは件数だけ", () => {
    expect(listCaption("", 12)).toBe("12件");
    expect(listCaption("  ", 12, 3)).toBe("12件");
  });
  it("画面側検索で一致があれば、一致した数と全体の数", () => {
    expect(listCaption("愛", 12, 3)).toBe("3件(全12件) ・ 一致度の高い順");
  });
  it("画面側検索で一致が無ければ(全曲を通常の順序で出す)件数だけ", () => {
    expect(listCaption("愛", 12, 0)).toBe("12件");
  });
  it("サーバー検索は件数と並び順", () => {
    expect(listCaption("사랑", 5)).toBe("5件 ・ 一致度の高い順");
  });
});

describe("useHomeListSummary", () => {
  it("props の変化に合わせて searching / firstLoad / caption が変わる", () => {
    const props = reactive({
      records: [] as unknown[],
      totalRecords: 0,
      isFetching: true,
      submittedKeyword: "",
      terms: [] as string[],
      hitCount: undefined as number | undefined,
    });
    const { searching, firstLoad, caption } = useHomeListSummary(props);
    expect(searching.value).toBe(false);
    expect(firstLoad.value).toBe(true);
    expect(caption.value).toBe("0件");

    props.records = [{}, {}];
    props.totalRecords = 2;
    props.isFetching = false;
    props.submittedKeyword = "愛";
    props.terms = ["愛"];
    props.hitCount = 1;
    expect(searching.value).toBe(true);
    expect(firstLoad.value).toBe(false);
    expect(caption.value).toBe("1件(全2件) ・ 一致度の高い順");
  });
});
