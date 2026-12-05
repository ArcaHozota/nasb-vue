// src/composables/useHomeListSummary.ts
// ホームの曲の一覧の見出しまわり(PC版 DesktopHome・モバイル版 MobileHome で共通)。
//   searching: 検索中か(一致度の丸・文言を出す)
//   firstLoad: 最初の読み込み中か(まだ1曲も無く、取得中。スケルトンを出す)
//   caption  : 一覧の上の件数(「12件」「3件(全12件) ・ 一致度の高い順」など)
import { computed } from "vue";

type ListState = {
  records: readonly unknown[];
  totalRecords: number;
  isFetching: boolean;
  submittedKeyword: string;
  terms: readonly string[];
  /** 画面側検索で一致した曲数(サーバー検索のときは未指定) */
  hitCount?: number;
};

/**
 * 一覧の上の件数。
 *   検索していない・画面側検索で一致が無い(全曲を通常の順序で出す): 「N件」
 *   画面側検索で一致あり                                         : 「M件(全N件) ・ 一致度の高い順」
 *   サーバー検索                                                 : 「N件 ・ 一致度の高い順」
 */
export function listCaption(
  submittedKeyword: string,
  totalRecords: number,
  hitCount?: number,
): string {
  if (!submittedKeyword.trim() || hitCount === 0) return `${totalRecords}件`;
  if (hitCount !== undefined)
    return `${hitCount}件(全${totalRecords}件) ・ 一致度の高い順`;
  return `${totalRecords}件 ・ 一致度の高い順`;
}

/** props(リアクティブ)から、一覧の見出しまわりの値を作る */
export function useHomeListSummary(props: ListState) {
  const searching = computed(() => props.terms.length > 0);
  const firstLoad = computed(
    () => props.isFetching && props.records.length === 0,
  );
  const caption = computed(() =>
    listCaption(props.submittedKeyword, props.totalRecords, props.hitCount),
  );
  return { searching, firstLoad, caption };
}
