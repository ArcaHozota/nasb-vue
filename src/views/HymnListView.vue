<script setup lang="ts">
// 賛美歌一覧(旧 (admin)/hymns/page.tsx)
import { computed, ref, watch } from "vue";
import "@/plugins/fonts/serif-admin";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/vue-query";
import api from "@/api/axios";
import {
  fetchHymnPage,
  hymnKeys,
  invalidateHymns,
  type HymnSummary,
} from "@/api/hymns";
import { usePlaylistCreation } from "@/composables/usePlaylistCreation";
import { useFeedbackStore } from "@/stores/feedback";
import { EMPTY_STRING, extractMessage } from "@/lib/constants";
import { fetchScoreKeysOrToast, invalidateScoreKeys } from "@/lib/scoreKeys";
import { downloadScoreOrToast } from "@/lib/download";
import { hymnNameSizeClass } from "@/lib/text";
import { safeYoutubeUrl } from "@/lib/youtubeLink";
import PageBackground from "@/components/PageBackground.vue";
import backgroundImage from "@/assets/mainmenu-bg5.webp?no-inline";
import HymnScoreModal from "@/components/HymnScoreModal.vue";
import HymnFormModal from "@/components/HymnFormModal.vue";
import Hint from "@/components/Hint.vue";
import ClampText from "@/components/ClampText.vue";
import ScoreKeyPopover from "@/components/ScoreKeyPopover.vue";

// 検索時に「番号」列へ出す一致度(lineNumber の値 → 表示)
const MATCH_LEVEL: Record<string, { label: string; chip: string }> = {
  CADMIUM: { label: "よく一致", chip: "match-chip--cadmium" },
  BURGUNDY: { label: "一致", chip: "match-chip--burgundy" },
  NAPLES: { label: "やや一致", chip: "match-chip--naples" },
};
const MATCH_RELATED = { label: "関連", chip: "match-chip--related" };
// 操作列のアイコンボタンの見た目(Vuetify の v-btn の variant)。
// text: 枠・背景なしの丸いボタン(ホバーで薄い丸、押すと波紋)。tonal / outlined / flat / plain にも変えられる
const ACTION_VARIANT = "text" as const;
// 1ページの件数の選択肢(フッターの「10件/ページ ▾」のメニュー)
const PAGE_SIZE_OPTIONS = [5, 10, 15];

const feedback = useFeedbackStore();
const queryClient = useQueryClient();
const playlist = usePlaylistCreation();

// 追加・編集はモーダルなので、ページ位置や検索条件を URL で受け渡す必要はない
const page = ref(1);
const pageSize = ref(10);
const keyword = ref(EMPTY_STRING);
const submittedKeyword = ref(EMPTY_STRING);

const pageParams = computed(() => ({
  pageNum: page.value,
  pageSize: pageSize.value,
  keyword: submittedKeyword.value,
}));
const {
  data,
  error,
  isError,
  isSuccess,
  isFetching,
  isPlaceholderData,
  refetch,
} = useQuery(
  computed(() => ({
    queryKey: hymnKeys.page(pageParams.value),
    queryFn: () => fetchHymnPage(pageParams.value),
    placeholderData: keepPreviousData,
  })),
);

const records = computed(() => data.value?.records ?? []);
const totalRecords = computed(() => data.value?.totalRecords ?? 0);
const totalPages = computed(() =>
  Math.max(1, Math.ceil(totalRecords.value / pageSize.value)),
);

// 最後のページの最後の1件を削除した等で、今のページが総ページ数を超えたら最終ページへ戻す
// (取得中は前ページのデータなので判定しない)
watch([isFetching, totalPages], () => {
  if (
    isSuccess.value &&
    !isFetching.value &&
    !isPlaceholderData.value &&
    data.value &&
    page.value > totalPages.value
  ) {
    page.value = totalPages.value;
  }
});

// 検索中は「番号」列を一致度に切り替える(検索確定後のキーワードで判定)
const isSearching = computed(
  () => submittedKeyword.value.trim() !== EMPTY_STRING,
);
const matchLevel = (row: HymnSummary) =>
  MATCH_LEVEL[row.lineNumber] ?? MATCH_RELATED;
// 表の見出し(v-data-table-server の headers)。並べ替えはしない
const headers = computed(() => [
  {
    key: "no",
    title: isSearching.value ? "一致度" : "番号",
    align: "center" as const,
    width: "12%",
    sortable: false,
  },
  {
    key: "nameJp",
    title: "曲名",
    align: "center" as const,
    width: "34%",
    sortable: false,
  },
  {
    key: "nameKr",
    title: "韓国語名",
    align: "center" as const,
    width: "30%",
    sortable: false,
  },
  {
    key: "actions",
    title: "操作",
    align: "center" as const,
    width: "24%",
    sortable: false,
  },
]);
// フッターの範囲の文字(Vuetify の表の標準フッターと同じ形「1-10 件目 / 350件」)
const rangeText = computed(() => {
  const total = totalRecords.value;
  const start = total === 0 ? 0 : (page.value - 1) * pageSize.value + 1;
  const end = Math.min(page.value * pageSize.value, total);
  return `${start}-${end} 件目 / ${total}件`;
});
const rowNumber = (i: number) =>
  String((page.value - 1) * pageSize.value + i + 1).padStart(2, "0");

// 行クリック: 曲のYouTubeリンクを新しいタブで開く(開いてよい形のリンクのときだけ)
const openYoutube = (row: HymnSummary) => {
  const url = safeYoutubeUrl(row.link);
  if (url) window.open(url, "_blank", "noopener,noreferrer");
};

// 検索欄は <form> にして、Enter での送信(日本語変換中の Enter は除く)をブラウザに任せる
const onSearch = () => {
  page.value = 1;
  submittedKeyword.value = keyword.value;
};

const onPageSizeChange = (value: number) => {
  pageSize.value = value;
  page.value = 1;
};

// ===== 追加・編集(モーダル。一覧の page / pageSize / keyword はそのまま保たれる) =====
// HYMNS.ID は Snowflake の19桁でJS numberでは精度が壊れるため、IDは string で持つ。
const formModal = ref<{ mode: "add" } | { mode: "edit"; id: string } | null>(
  null,
);

const onFormSaved = (result: { mode: "add" | "edit"; pageNum?: number }) => {
  formModal.value = null;
  if (result.mode === "add") {
    // 新しい曲は検索条件なしの一覧の最後のページに載るので、検索を解除してそのページへ移動する
    keyword.value = EMPTY_STRING;
    submittedKeyword.value = EMPTY_STRING;
    if (result.pageNum) page.value = result.pageNum;
  }
  // キャッシュは HymnFormModal が保存後に捨てている(invalidateHymns)
};

// ===== 楽譜アップロード(モーダル) =====
const scoreModalHymn = ref<{ id: string; nameKr: string } | null>(null);
const onScoreUploaded = (id: string) => {
  void invalidateHymns(queryClient);
  // 調の一覧も変わるので、この曲のキャッシュを捨てる
  void invalidateScoreKeys(queryClient, id);
};

const onDelete = async (item: HymnSummary) => {
  try {
    await api.get(`/hymns/${item.id}/delete-check`);
  } catch (e: unknown) {
    feedback.toast(extractMessage(e, "削除できません"));
    return;
  }
  const ok = await feedback.confirm(
    `この「${item.nameJp}」という歌の情報を削除してもよろしいですか。`,
    "警告",
  );
  if (!ok) return;
  try {
    // 削除の応答には X-Page-Num が付かない(付くのは追加だけ)ので、通知は固定の文言にする
    await api.delete(`/hymns/${item.id}`);
    feedback.toast("削除しました");
    void invalidateHymns(queryClient);
  } catch (e: unknown) {
    feedback.toast(extractMessage(e, "削除に失敗しました"));
  }
};

// 検索にヒットした全件(ページ横断)のうち、一致(BURGUNDY)・よく一致(CADMIUM)の曲で
// YouTube プレイリストを作成する。全件を取り直して ID を集めるのはサーバー側が行う
// (検索条件だけを送る。曲が増えても画面の通信量が膨らまないように)。
const onCreatePlaylist = () =>
  playlist.create(async () => {
    if (totalRecords.value === 0) {
      feedback.toast("対象の賛美歌がありません");
      return null;
    }
    return { keyword: submittedKeyword.value };
  });

const fetchKeys = (id: string) => fetchScoreKeysOrToast(queryClient, id);
</script>

<template>
  <div class="hymn-list">
    <PageBackground :src="backgroundImage" />

    <div class="hymnlist-card glass-panel">
      <div class="d-flex align-center px-4 py-3 bg-info text-ivory noto-serif">
        <v-icon icon="mdi-view-grid-outline" size="20" class="mr-2" />
        <h1 class="text-title-large font-weight-bold">
          賛美歌情報メンテナンス
        </h1>
      </div>

      <div class="pa-6">
        <div class="hymn-list__toolbar mb-4">
          <form role="search" @submit.prevent="onSearch">
            <v-text-field
              v-model="keyword"
              type="text"
              placeholder="キーワードを入力してください"
              aria-label="キーワード"
              variant="outlined"
              density="compact"
              bg-color="white"
              color="primary"
              hide-details
            >
              <template #append-inner>
                <!-- v-field は中から上がってくる click を取り消す(preventDefault)ため、ここに type="submit" を置くと
                     フォームが送信されない(Enter も効かなくなる)。ボタンは type="button" で検索を直接呼び、
                     Enter は「入力欄1つ・送信ボタンなし」のフォームの暗黙の送信に任せる。 -->
                <v-btn
                  icon="mdi-magnify"
                  type="button"
                  size="x-small"
                  variant="text"
                  aria-label="検索"
                  @click="onSearch"
                />
              </template>
            </v-text-field>
          </form>

          <div class="d-flex align-center justify-end ga-2">
            <v-btn
              color="success"
              variant="flat"
              class="font-weight-bold"
              prepend-icon="mdi-plus-circle-outline"
              @click="formModal = { mode: 'add' }"
            >
              賛美歌情報追加
            </v-btn>
            <Hint v-slot="{ props }" label="プレイリスト作成">
              <!-- 左の「賛美歌情報追加」と同じ既定の大きさ(高さ 36px)にする。icon ボタンにすると丸く大きさが変わるため、
                   通常のボタンの中にアイコンだけを置く -->
              <v-btn
                v-bind="props"
                color="primary"
                variant="flat"
                min-width="36"
                class="px-0"
                aria-label="プレイリスト作成"
                :loading="playlist.creating.value"
                :disabled="isFetching || isError"
                @click="onCreatePlaylist"
              >
                <v-icon icon="mdi-playlist-music" />
              </v-btn>
            </Hint>
          </div>
        </div>

        <v-alert
          v-if="isError"
          type="error"
          variant="tonal"
          class="mb-4"
          role="alert"
        >
          <p>{{ extractMessage(error, "賛美歌一覧の取得に失敗しました") }}</p>
          <p v-if="data" class="mt-1">
            一覧を更新できませんでした。表示中の一覧は前回取得した内容です。
          </p>
          <v-btn
            class="mt-2"
            color="error"
            variant="outlined"
            :loading="isFetching"
            :disabled="isFetching"
            @click="refetch()"
          >
            再試行
          </v-btn>
        </v-alert>

        <!-- 一覧表: Vuetify の v-data-table-server。背景は透明(bg-transparent)にして、行からガラスのカードの背景が透けて見えるようにする。ページ送り・1ページの件数・「1-10 件目 / 350件」は
             表の標準フッターを使う(サーバー側でページ分割するので -server)。行は #item で自前に描き、
             押すと YouTube を開く・操作列のボタンなど、これまでの動きを保つ -->
        <div
          v-if="!isError || data"
          class="hymn-list__table-wrap"
          :aria-busy="isFetching"
        >
          <span v-if="isFetching" role="status" class="sr-only">
            賛美歌一覧を読み込み中です
          </span>
          <v-data-table-server
            v-model:page="page"
            :items-per-page="pageSize"
            :headers="headers"
            :items="records"
            :items-length="totalRecords"
            :loading="isFetching"
            :header-props="{ class: 'hymn-list__th' }"
            :hide-default-footer="!data"
            item-value="id"
            density="comfortable"
            hover
            no-data-text="データがありません"
            class="hymn-list__table bg-transparent"
          >
            <!-- 初回読み込み中だけスケルトン行。ページ切替中は keepPreviousData で前の行を少し薄く残す
               (#loading を常に渡すと、Vuetify は読み込みのたびに行をスケルトンに置き換えてしまう) -->
            <template v-if="records.length === 0" #loading>
              <v-skeleton-loader :type="`table-row@${pageSize}`" />
            </template>
            <!-- フッター(#bottom): surface の背景・濃い灰色・semi-bold の自前の枠に、Vuetify の部品で
                 「10件/ページ ▾」のメニューボタン、範囲(「1-10 件目 / 350件」)、最初・前・次・最後のボタンを並べる。
                 更新に失敗して前回の一覧を出しているときは、左に知らせる -->
            <template v-if="data" #bottom>
              <v-divider />
              <div class="hymn-list__footer">
                <span v-if="isError" class="hymn-list__stale-note"
                  >（前回取得時）</span
                >
                <v-spacer />
                <v-menu location="top">
                  <template #activator="{ props: menuProps, isActive }">
                    <v-btn
                      v-bind="menuProps"
                      variant="text"
                      color="primary"
                      class="hymn-list__size-btn"
                      :aria-label="`1ページの件数: ${pageSize}件`"
                    >
                      {{ pageSize }}件/ページ
                      <!-- 矢印: メニューを開くと上向きに回り、閉じると下向きに戻る(サイドバーのユーザーメニューと同じ) -->
                      <template #append>
                        <v-icon
                          icon="mdi-chevron-down"
                          class="hymn-list__size-chevron"
                          :class="{ 'hymn-list__size-chevron--open': isActive }"
                        />
                      </template>
                    </v-btn>
                  </template>
                  <v-list density="compact" aria-label="1ページの件数">
                    <v-list-item
                      v-for="n in PAGE_SIZE_OPTIONS"
                      :key="n"
                      :title="`${n}件`"
                      :active="n === pageSize"
                      color="primary"
                      @click="onPageSizeChange(n)"
                    />
                  </v-list>
                </v-menu>
                <span class="hymn-list__range">{{ rangeText }}</span>
                <v-pagination
                  v-model="page"
                  :length="totalPages"
                  :total-visible="0"
                  show-first-last-page
                  variant="plain"
                  density="comfortable"
                  rounded
                />
              </div>
            </template>
            <template #item="{ item: row, index: i }">
              <!-- 行をクリック(またはEnter)すると YouTube を新しいタブで開く。押すと Vuetify の波紋(v-ripple)が出る -->
              <tr
                v-ripple="!!safeYoutubeUrl(row.link)"
                :tabindex="safeYoutubeUrl(row.link) ? 0 : undefined"
                :aria-label="
                  safeYoutubeUrl(row.link)
                    ? `${row.nameJp}をYouTubeで開く`
                    : undefined
                "
                :class="[
                  'hymn-list__row noto-serif',
                  {
                    'is-link': !!safeYoutubeUrl(row.link),
                    'is-stale': isFetching || isError,
                  },
                ]"
                @click="openYoutube(row)"
                @keydown.enter.self="openYoutube(row)"
              >
                <td class="text-center">
                  <span
                    v-if="isSearching"
                    :class="['match-chip', matchLevel(row).chip]"
                  >
                    {{ matchLevel(row).label }}
                  </span>
                  <span v-else class="hymn-list__no">{{ rowNumber(i) }}</span>
                </td>
                <!-- 長い名称は文字サイズを縮小。2行まで折り返し、それ以上は「…」で省略(省略時のみホバーで全文) -->
                <td class="hymn-list__name text-center">
                  <ClampText
                    :text="row.nameJp"
                    :class="hymnNameSizeClass(row.nameJp)"
                  />
                </td>
                <td class="hymn-list__name hymn-list__name--kr text-center">
                  <ClampText
                    :text="row.nameKr"
                    :class="hymnNameSizeClass(row.nameKr)"
                  />
                </td>
                <!-- 操作列のクリックは行(YouTube)へ伝えない。押下も伝えず、行の波紋を出さない(ボタン自身の波紋だけ) -->
                <td
                  class="text-center"
                  @click.stop
                  @keydown.stop
                  @mousedown.stop
                  @pointerdown.stop
                  @touchstart.stop
                >
                  <div class="d-flex justify-center">
                    <Hint v-slot="{ props }" label="楽譜アップロード">
                      <v-btn
                        v-bind="props"
                        icon="mdi-music"
                        :variant="ACTION_VARIANT"
                        size="small"
                        aria-label="楽譜アップロード"
                        @click="
                          scoreModalHymn = { id: row.id, nameKr: row.nameKr }
                        "
                      />
                    </Hint>
                    <Hint v-slot="{ props }" label="編集">
                      <v-btn
                        v-bind="props"
                        icon="mdi-notebook-edit-outline"
                        :variant="ACTION_VARIANT"
                        size="small"
                        aria-label="編集"
                        @click="formModal = { mode: 'edit', id: row.id }"
                      />
                    </Hint>
                    <Hint v-slot="{ props }" label="削除">
                      <v-btn
                        v-bind="props"
                        icon="mdi-trash-can-outline"
                        :variant="ACTION_VARIANT"
                        size="small"
                        color="error"
                        aria-label="削除"
                        @click="onDelete(row)"
                      />
                    </Hint>
                    <!-- 楽譜が複数あるときは、アイコンの右にふきだしで調を選ばせる -->
                    <ScoreKeyPopover
                      :id="row.id"
                      v-slot="{ onClick, loading, open, anchorRef }"
                      :fetch-keys="fetchKeys"
                      :download="downloadScoreOrToast"
                      side="right"
                    >
                      <Hint v-slot="{ props }" label="楽譜をダウンロード">
                        <v-btn
                          v-bind="props"
                          :ref="anchorRef"
                          icon="mdi-file-download-outline"
                          :variant="ACTION_VARIANT"
                          size="small"
                          :loading="loading"
                          aria-label="楽譜をダウンロード"
                          aria-haspopup="menu"
                          :aria-expanded="open"
                          @click="onClick"
                        />
                      </Hint>
                    </ScoreKeyPopover>
                  </div>
                </td>
              </tr>
            </template>
          </v-data-table-server>
        </div>
      </div>
    </div>

    <HymnFormModal
      v-if="formModal"
      :key="formModal.mode === 'edit' ? formModal.id : 'add'"
      :mode="formModal.mode"
      :edit-id="formModal.mode === 'edit' ? formModal.id : undefined"
      :page-size="pageSize"
      @close="formModal = null"
      @saved="onFormSaved"
    />

    <HymnScoreModal
      v-if="scoreModalHymn"
      :hymn-id="scoreModalHymn.id"
      :hymn-name-kr="scoreModalHymn.nameKr"
      @close="scoreModalHymn = null"
      @uploaded="onScoreUploaded(scoreModalHymn.id)"
    />
  </div>
</template>

<style scoped>
.hymn-list {
  position: relative;
  min-height: 100%;
}
.hymnlist-card {
  position: relative;
  overflow: hidden;
  border-radius: 18px;
}
.hymn-list__toolbar {
  display: grid;
  /* 表と同じ横幅を基準にし、右端は操作列またはボタン列の幅に合わせる。 */
  grid-template-columns: 38% minmax(24%, max-content);
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}
.hymn-list__table-wrap {
  overflow: hidden;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
}
/* v-ripple の波紋を行の中に収める。行は #item で自前に描くので、ホバーの薄い色もここで付ける(テーマの値を使う) */
.hymn-list__row {
  position: relative;
  overflow: hidden;
}
.hymn-list__row:hover {
  background: rgba(var(--v-theme-on-surface), var(--v-hover-opacity));
}
/* 見出し(header-props で付けた自前のクラス): surface の背景に、濃い灰色の太字 */
.hymn-list__table :deep(.hymn-list__th) {
  background: rgb(var(--v-theme-surface));
  color: #4b5563;
  font-weight: 700;
}
/* フッター(自前の枠): surface の背景、文字は濃い灰色の semi-bold(中の文字はこの色・太さを受け継ぐ) */
.hymn-list__footer {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 8px 4px 16px;
  background: rgb(var(--v-theme-surface));
  color: #4b5563;
  font-weight: 600;
}
.hymn-list__size-btn {
  letter-spacing: normal;
}
.hymn-list__size-chevron {
  transition: transform 0.2s;
}
.hymn-list__size-chevron--open {
  transform: rotate(180deg);
}
.hymn-list__range {
  min-width: 116px;
  padding: 0 8px;
  text-align: end;
}
.hymn-list__stale-note {
  font-size: 0.875rem;
  color: rgb(var(--v-theme-error));
}
.hymn-list__row.is-link {
  cursor: pointer;
}
/* ページ切り替えなどで読み込み中の行は少しだけ薄くし、ふわっと変える(急に暗くしない) */
.hymn-list__row {
  transition: opacity 0.2s ease;
}
.hymn-list__row.is-stale {
  opacity: 0.7;
}
.hymn-list__no {
  font-weight: 700;
  color: #6b7280;
  font-variant-numeric: tabular-nums;
}
/* 名称列: 2行まで折り返す。日本語は禁則処理、韓国語は単語(空白)単位、空白の無い長い英数字だけ強制改行 */
.hymn-list__name {
  padding-block: 8px;
  white-space: normal;
  line-height: 1.4;
  line-break: strict;
  overflow-wrap: anywhere;
}
.hymn-list__name--kr {
  word-break: keep-all;
}
.match-chip {
  display: inline-block;
  padding: 2px 10px;
  border-radius: 6px;
  font-size: 0.75rem;
  font-weight: 700;
}
.match-chip--cadmium {
  background: #d1fae5;
  color: #065f46;
}
.match-chip--burgundy {
  background: #ffe4e6;
  color: #800020;
}
.match-chip--naples {
  background: #fef3c7;
  color: #78350f;
}
.match-chip--related {
  background: #f3f4f6;
  color: #4b5563;
}
</style>
