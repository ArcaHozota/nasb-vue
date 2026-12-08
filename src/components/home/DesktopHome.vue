<script setup lang="ts">
// PC版ホーム画面。上にヘッダー(ロゴ・検索・ログイン)、下に左右2つのカード。
//   左: 曲の一覧(一致度の丸・曲名・韓国語名・一致度)。1ページ10曲。
//   右: 左で選んだ曲の詳細(HymnDetail)。
// データ取得・検索・ページ送りの状態は HomeView.vue が持つ。
import "@/plugins/fonts/sans-800"; // 「ログイン」ボタンの太さ800
import { computed, ref, watch } from "vue";
import type { HymnSummary } from "@/api/hymns";
import HymnDetail from "@/components/home/HymnDetail.vue";
import JerusalemCross from "@/components/JerusalemCross.vue";
import HymnListRow from "@/components/home/HymnListRow.vue";
import { hymnNo } from "@/utils/match";
import { useHomeListSummary } from "@/composables/useHomeListSummary";

const props = defineProps<{
  records: HymnSummary[];
  totalRecords: number;
  page: number;
  totalPages: number;
  pageSize: number;
  isFetching: boolean;
  submittedKeyword: string;
  terms: string[];
  /** 画面側検索で一致した曲数(サーバー検索のときは未指定) */
  hitCount?: number;
  /** 画面側検索で一致が無かったときの案内 */
  notice?: string | null;
  download: (id: string, chord?: string) => Promise<void>;
}>();
const keyword = defineModel<string>("keyword", { required: true });
const emit = defineEmits<{
  search: [];
  reload: [];
  login: [];
  "update:page": [page: number];
}>();

// 選んだ曲。ページや検索が変わって新しい一覧が届いたら、先頭の曲を表示する
const selectedId = ref<string | null>(null);

// ===== ページ送りの動き「めくりの影がよぎる」(docs/UIGuidelines.md の 6.1) =====
// ページを送って新しいページの行が届いたら(押した瞬間ではなく、届いてから)、
//   一覧: 前のページの行はすぐ消し、新しい行がふわっと現れる(Vuetify の v-fade-transition、hide-on-leave)
//   影  : リング側から薄い影の帯が一覧を横切る(次は右から左へ、前は左から右へ。自前の要素)
//   詳細: 右のカードも同じ v-fade-transition で入れ替える
// 検索し直したとき・同じページの取り直し・行を押したり↑↓で曲を選んだときは動かさない。
// OS で「動きを減らす」を選んでいるときは動かさない(Vuetify の v-fade-transition も影の帯も)。
/** 一覧に出しているページと検索語(押したページではなく、行が届いたページ) */
const shownPage = ref(props.page);
const shownKeyword = ref(props.submittedKeyword);
/** 今のページ送りの向き(1: 次、-1: 前)。動かさないときは null。id は影の帯を毎回作り直すため */
const turn = ref<{ id: number; dir: 1 | -1 } | null>(null);
let turnCount = 0;
watch(
  () => props.records,
  () => {
    const sameSearch = props.submittedKeyword === shownKeyword.value;
    const dir = sameSearch ? Math.sign(props.page - shownPage.value) : 0;
    if (!sameSearch || dir !== 0) selectedId.value = null;
    shownPage.value = props.page;
    shownKeyword.value = props.submittedKeyword;
    turn.value = dir === 0 ? null : { id: ++turnCount, dir: dir as 1 | -1 };
  },
);
/** 曲を選ぶ(行を押す・↑↓)。ページ送りの動きは止め、右の詳細はすぐ替える */
const select = (id: string | null) => {
  turn.value = null;
  selectedId.value = id;
};

const selectedIndex = computed(() =>
  Math.max(
    0,
    props.records.findIndex((r) => r.id === selectedId.value),
  ),
);
const selected = computed(() => props.records[selectedIndex.value]);

// ↑↓キーで一覧の曲を移動する
const list = ref<{ $el: HTMLElement } | null>(null);
const listScrollTop = ref(0);
const syncRingScroll = () => {
  listScrollTop.value = list.value?.$el.scrollTop ?? 0;
};
watch(list, syncRingScroll, { flush: "post" });

const onListKeyDown = (e: KeyboardEvent) => {
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  e.preventDefault();
  const next = Math.min(
    props.records.length - 1,
    Math.max(0, selectedIndex.value + (e.key === "ArrowDown" ? 1 : -1)),
  );
  const id = props.records[next]?.id ?? null;
  select(id);
  // ページ送りの直後は、消える前のページの行(隠したもの)も少しの間残るので、曲の ID で探す
  list.value?.$el
    .querySelector<HTMLElement>(`[data-hymn-row="${id}"]`)
    ?.focus();
};

const { searching, firstLoad, caption } = useHomeListSummary(props);
</script>

<template>
  <div class="desktop-home">
    <header class="desktop-home__bar">
      <!-- ロゴは Vuetify の v-btn(ホバーで薄い背景、押すと波紋)。押すと検索をリセットする -->
      <v-btn
        variant="text"
        rounded="lg"
        height="auto"
        class="desktop-home__brand"
        aria-label="ホーム(検索をリセット)"
        @click="emit('reload')"
      >
        <span class="desktop-home__brand-inner">
          <JerusalemCross :size="33" />
          <span class="desktop-home__logo">NASB1995</span>
        </span>
      </v-btn>

      <!-- 検索欄。<form> にして Enter での送信(日本語変換中の Enter は除く)をブラウザに任せる -->
      <form
        role="search"
        class="desktop-home__search"
        @submit.prevent="emit('search')"
      >
        <v-text-field
          v-model="keyword"
          variant="outlined"
          rounded="pill"
          density="comfortable"
          hide-details
          single-line
          bg-color="white"
          base-color="home-field"
          color="primary"
          placeholder="曲名・歌詞のキーワードで検索してください"
          aria-label="キーワード"
          class="noto-serif-kr"
        >
          <template #prepend-inner>
            <v-progress-circular
              v-if="isFetching"
              indeterminate
              size="18"
              width="2"
              color="primary"
            />
            <v-icon
              v-else
              icon="mdi-magnify"
              size="20"
              class="desktop-home__search-icon"
            />
          </template>
        </v-text-field>
      </form>

      <v-btn
        color="warning"
        variant="flat"
        size="large"
        rounded="lg"
        class="desktop-home__login"
        @click="emit('login')"
      >
        ログイン
      </v-btn>
    </header>

    <main class="desktop-home__main">
      <!-- ===== 左: 曲の一覧 ===== -->
      <v-card
        flat
        rounded="xl"
        class="desktop-home__card desktop-home__list-card"
        aria-label="曲の一覧"
        tag="section"
      >
        <div class="desktop-home__caption">{{ caption }}</div>
        <p v-if="notice" role="status" class="desktop-home__notice">
          {{ notice }}
        </p>

        <div v-if="firstLoad" class="desktop-home__scroll">
          <v-skeleton-loader
            v-for="i in pageSize"
            :key="i"
            type="list-item-two-line"
            class="desktop-home__skeleton"
          />
        </div>
        <v-empty-state
          v-else-if="!isFetching && records.length === 0"
          icon="mdi-magnify-close"
          title="該当データなし"
          text="別のキーワードで検索してください。"
          class="desktop-home__empty"
        />
        <div
          v-else
          class="desktop-home__list-body"
          :class="{ 'is-stale': isFetching && records.length > 0 }"
        >
          <v-list
            ref="list"
            class="desktop-home__scroll py-0"
            bg-color="transparent"
            @keydown="onListKeyDown"
            @scroll.passive="syncRingScroll"
          >
            <!-- ページを送ったときだけ、新しいページの行をふわっと出す(前の行はすぐ隠す) -->
            <v-fade-transition group hide-on-leave :disabled="!turn">
              <HymnListRow
                v-for="(r, i) in records"
                :key="r.id"
                :hymn="r"
                :no="hymnNo(shownPage, pageSize, i)"
                :searching="searching"
                :active="i === selectedIndex"
                @click="select(r.id)"
              />
            </v-fade-transition>
          </v-list>
          <!-- めくりの影: リング側から薄い影の帯が一覧を横切る(一覧の枠の中だけに見せる) -->
          <div class="desktop-home__shade-clip" aria-hidden="true">
            <span
              v-if="turn"
              :key="turn.id"
              :class="[
                'desktop-home__shade',
                turn.dir > 0
                  ? 'desktop-home__shade--next'
                  : 'desktop-home__shade--prev',
              ]"
            />
          </div>
          <!-- リングは一覧の外側に描き、行と同じ距離だけスクロールさせる。 -->
          <div class="desktop-home__rings" aria-hidden="true">
            <div :style="{ transform: `translateY(${-listScrollTop}px)` }">
              <div
                v-for="r in records"
                :key="r.id"
                class="desktop-home__ring-row"
              >
                <span class="desktop-home__ring">
                  <span class="desktop-home__ring-arc" />
                </span>
              </div>
            </div>
          </div>
        </div>

        <nav class="desktop-home__pager" aria-label="ページ送り">
          <v-btn
            variant="text"
            prepend-icon="mdi-chevron-left"
            class="desktop-home__pager-btn"
            :disabled="page <= 1"
            @click="emit('update:page', page - 1)"
          >
            前
          </v-btn>
          <span aria-live="polite">{{ page }} / {{ totalPages }}</span>
          <v-btn
            variant="text"
            color="primary"
            append-icon="mdi-chevron-right"
            class="desktop-home__pager-btn"
            :disabled="page >= totalPages"
            @click="emit('update:page', page + 1)"
          >
            次
          </v-btn>
        </nav>
      </v-card>

      <!-- ===== 右: 選んだ曲(ページを送ったときだけ、新しい曲をふわっと出す) ===== -->
      <v-fade-transition hide-on-leave :disabled="!turn">
        <HymnDetail
          v-if="selected"
          :key="selected.id"
          :hymn="selected"
          :terms="terms"
          :download="download"
        />
        <v-card
          v-else
          flat
          rounded="xl"
          class="desktop-home__card desktop-home__placeholder"
        >
          <v-progress-circular
            v-if="firstLoad"
            indeterminate
            size="24"
            width="2"
            color="primary"
          />
          <span v-else class="text-body-medium"
            >左の一覧から曲を選んでください。</span
          >
        </v-card>
      </v-fade-transition>
    </main>
  </div>
</template>

<style scoped>
.desktop-home {
  display: flex;
  flex-direction: column;
  min-height: 100svh;
  background: rgb(var(--v-theme-home-bg));
  color: rgb(var(--v-theme-home-text));
  font-family: "Noto Sans JP", sans-serif;
}

/* ===== ヘッダー ===== */
.desktop-home__bar {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 24px;
  height: 64px;
  padding: 0 32px 0 24px;
  border-bottom: 1px solid rgb(var(--v-theme-home-border));
  background: rgb(var(--v-theme-home-header));
}
.desktop-home__brand {
  padding: 6px 10px;
  color: rgb(var(--v-theme-primary));
  letter-spacing: normal;
}
/* ロゴのボタンの中身(十字と文字)を自前の枠で並べ、間を空ける */
.desktop-home__brand-inner {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}
.desktop-home__logo {
  font-family: "Niconne", cursive;
  font-size: 26px;
  line-height: 1;
  text-transform: none;
}
.desktop-home__search {
  width: min(400px, 36vw);
}
.desktop-home__search-icon {
  color: rgb(var(--v-theme-home-muted));
}
.desktop-home__login {
  margin-left: auto;
  font-weight: 800;
  letter-spacing: 0.05em;
}

/* ===== 左右のカード ===== */
/* 左右のカードを並べた面(ブック)。幅 1190px・高さ 740px で、ヘッダーの下の余白の中央に置く
   (画面がそれより狭いときは幅を縮め、低いときはページ全体をスクロールする) */
.desktop-home__main {
  --book-gap: 28px;
  display: grid;
  flex-shrink: 0;
  grid-template-columns: minmax(320px, 36fr) 64fr;
  gap: var(--book-gap);
  width: min(1190px, 100% - 48px);
  height: 740px;
  margin: auto;
  padding-block: 16px;
  box-sizing: content-box;
}
.desktop-home__card {
  display: flex;
  flex-direction: column;
  min-height: 0;
  border: 1px solid rgb(var(--v-theme-home-border));
}
.desktop-home__list-card {
  --hymn-row-height: 64px;
  z-index: 1;
  overflow: visible;
}
.desktop-home__caption {
  flex-shrink: 0;
  padding: 14px 24px;
  border-bottom: 1px solid rgb(var(--v-theme-home-divider));
  font-size: 0.8125rem;
  color: rgb(var(--v-theme-home-muted));
}
.desktop-home__notice {
  padding: 8px 24px 0;
  font-size: 0.75rem;
  color: rgb(var(--v-theme-match-naples));
}
.desktop-home__list-body {
  position: relative;
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  transition: opacity 0.15s;
}
.desktop-home__list-body.is-stale {
  opacity: 0.5;
}
/* 念のため、10曲が収まらない時は、ページ送りを押し出さず一覧の中でスクロールする */
.desktop-home__scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  scrollbar-width: thin;
}
.desktop-home__rings {
  --ring-width: 66px;
  --ring-hole-width: 15px;
  --ring-total-width: calc(var(--ring-width) + var(--ring-hole-width));
  position: absolute;
  inset-block: 0;
  inset-inline-start: calc(
    100% + 1px + (var(--book-gap) - var(--ring-total-width)) / 2
  );
  inline-size: var(--ring-total-width);
  overflow: hidden;
  pointer-events: none;
}
.desktop-home__ring-row {
  position: relative;
  block-size: var(--hymn-row-height);
}
.desktop-home__ring {
  --ring-stroke: 11px;
  position: absolute;
  /* 弧の下端にある左右の穴の中心を、行の上端から62%に合わせる。 */
  inset-block-start: 62%;
  inset-inline: 0;
  block-size: 21px;
  transform: translateY(-100%);
}
.desktop-home__ring::before,
.desktop-home__ring::after {
  content: "";
  position: absolute;
  inset-block-start: 100%;
  inline-size: var(--ring-hole-width);
  block-size: 13px;
  transform: translateY(-50%);
  border-radius: 50%;
  background: rgb(var(--v-theme-home-muted));
  box-shadow:
    inset 0 2px 2px rgb(var(--v-theme-home-ink)),
    0 0 0 1px rgb(var(--v-theme-home-gold));
}
.desktop-home__ring::before {
  inset-inline-start: calc(var(--ring-stroke) / 2);
}
.desktop-home__ring::after {
  inset-inline-end: calc(var(--ring-stroke) / 2);
}
.desktop-home__ring-arc {
  position: absolute;
  z-index: 1;
  inset-block: 0;
  inset-inline: calc(var(--ring-hole-width) / 2);
  box-sizing: border-box;
  border: solid rgb(var(--v-theme-home-subtle));
  border-top-color: rgb(var(--v-theme-home-gold-light));
  border-width: var(--ring-stroke) var(--ring-stroke) 0;
  border-radius: 50% 50% 0 0 / 100% 100% 0 0;
}
/* めくりの影: 一覧の枠(見出しとページ送りの間)の中だけに見せる。リングは枠の外にあるので影はかからない */
.desktop-home__shade-clip {
  position: absolute;
  inset: 0;
  z-index: 1;
  overflow: hidden;
  pointer-events: none;
}
/* 影の帯: 一覧の幅の45%、濃い茶(home-ink)の12%。動かすのは「動きを減らす」を選んでいないときだけ */
.desktop-home__shade {
  position: absolute;
  inset-block: 0;
  inset-inline-start: 0;
  inline-size: 45%;
  background: rgb(var(--v-theme-home-ink));
  opacity: 0;
}
@media (prefers-reduced-motion: no-preference) {
  /* 次: リング側(右)から左へ。前: 左からリング側(右)へ。0.35秒 */
  .desktop-home__shade--next {
    animation: desktop-home-shade-next 0.35s ease-in-out;
  }
  .desktop-home__shade--prev {
    animation: desktop-home-shade-prev 0.35s ease-in-out;
  }
}
@keyframes desktop-home-shade-next {
  from {
    opacity: 0.12;
    transform: translateX(230%);
  }
  to {
    opacity: 0.12;
    transform: translateX(-110%);
  }
}
@keyframes desktop-home-shade-prev {
  from {
    opacity: 0.12;
    transform: translateX(-110%);
  }
  to {
    opacity: 0.12;
    transform: translateX(230%);
  }
}
.desktop-home__skeleton {
  border-bottom: 1px solid rgb(var(--v-theme-home-divider));
}
.desktop-home__empty {
  flex: 1;
  color: rgb(var(--v-theme-home-muted));
}

/* ページ送り */
.desktop-home__pager {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: space-between;
  padding: 6px 12px;
  border-top: 1px solid rgb(var(--v-theme-home-divider));
  font-size: 0.875rem;
  color: rgb(var(--v-theme-home-muted));
}
.desktop-home__pager-btn {
  letter-spacing: normal;
}
.desktop-home__placeholder {
  align-items: center;
  justify-content: center;
  color: rgb(var(--v-theme-home-subtle));
}
</style>
