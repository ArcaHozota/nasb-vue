// src/utils/match.ts
// 一致度(lineNumber)ごとの表示。ホーム(一覧の行・詳細のチップ)と賛美歌一覧(番号の列)で共通に使う。
// 検索していないときは出さない。色は src/plugins/vuetify.ts のテーマの色の名前で持つ
// (v-chip の color、bg-* / text-* のクラスにそのまま使える)。
//   label: 一致度の文言
//   color: 文字・チップの色
//   dot  : ホームの一覧の左端の丸の色
type Match = { label: string; color: string; dot: string };

const MATCH: Record<string, Match> = {
  CADMIUM: { label: "よく一致", color: "match-cadmium", dot: "match-cadmium" },
  BURGUNDY: { label: "一致", color: "primary", dot: "primary" },
  NAPLES: { label: "やや一致", color: "match-naples", dot: "match-naples-dot" },
};
const RELATED: Match = {
  label: "関連",
  color: "match-related",
  dot: "match-related-dot",
};

export const matchOf = (line: string): Match => MATCH[line] ?? RELATED;

/** 一覧の番号(全体での通し番号) */
export const hymnNo = (page: number, pageSize: number, i: number) =>
  String((page - 1) * pageSize + i + 1).padStart(2, "0");
