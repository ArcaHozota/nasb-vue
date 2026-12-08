<script setup lang="ts">
// モバイル版ホーム画面(PC版と同じクリーム地・白いカード・臙脂)。
//   一覧: 7曲分の高さの枠に曲を縦に並べ、枠の中だけをフリックで上下に動かす。
//         枠の中を下までフリックすると次の曲を自動で読み足す(v-infinite-scroll)。
//         検索欄・件数・聖句は動かない。
//   詳細: 曲を押すと下からシート(v-bottom-sheet)で出る。左右にスワイプで前後の曲へ(v-window)、
//         上の取っ手を下へスワイプ・背景を押す・×で閉じる。中身は PC版と同じ HymnDetail(compact)。
// データ取得・検索の状態は HomePage.vue が持つ。
import { computed, ref, watch } from "vue";
import type { HymnSummary } from "@/api/hymns";
import JerusalemCross from "@/components/JerusalemCross.vue";
import HymnDetail from "@/components/home/HymnDetail.vue";
import HymnListRow from "@/components/home/HymnListRow.vue";
import { hymnNo } from "@/utils/match";
import { useHomeListSummary } from "@/composables/useHomeListSummary";

const props = defineProps<{
  /** 読み込み済みの曲(先頭から) */
  records: HymnSummary[];
  totalRecords: number;
  isFetching: boolean;
  /** まだ読み込んでいない曲があるか */
  hasMore: boolean;
  /** 次の曲を読み足す。読み足したあとも残りがあれば true */
  loadMore: () => Promise<boolean>;
  submittedKeyword: string;
  terms: string[];
  /** 画面側検索で一致した曲数(サーバー検索のときは未指定) */
  hitCount?: number;
  /** 画面側検索で一致が無かったときの案内 */
  notice?: string | null;
  download: (id: string, chord?: string) => Promise<void>;
}>();
const keyword = defineModel<string>("keyword", { required: true });
const emit = defineEmits<{ search: []; reload: [] }>();

// 詳細シートを開く前に、この件数まで近づいたら次の曲を先に読み足しておく
const PREFETCH_REMAINING = 3;

// 一覧の枠は7曲分の高さ(行は 64px。HymnListRow と同じ)。曲が少なくても枠の高さは変えない
const ROW_HEIGHT = 64;
const VISIBLE_ROWS = 7;
const LIST_HEIGHT = ROW_HEIGHT * VISIBLE_ROWS;
/** カードの高さ。一覧の枠に上下の線(1px ずつ)を足す。読み込み中・該当なしでも同じ高さ */
const CARD_HEIGHT = LIST_HEIGHT + 2;

const { searching, firstLoad, caption } = useHomeListSummary(props);

// ===== 一覧: 枠の中を下までフリックしたら読み足す =====
const listScroll = ref<{ $el: HTMLElement } | null>(null);
const endText = computed(() => `全${props.totalRecords}件を表示しました`);
type LoadStatus = "ok" | "empty" | "error";
const onLoad = async ({ done }: { done: (s: LoadStatus) => void }) => {
  if (!props.hasMore) return done("empty");
  try {
    done((await props.loadMore()) ? "ok" : "empty");
  } catch {
    done("error");
  }
};

// ===== 詳細シート =====
const sheetOpen = ref(false);
const sheetIndex = ref(0);
const open = (i: number) => {
  sheetIndex.value = i;
  sheetOpen.value = true;
};
// 検索し直したら閉じる(一覧が入れ替わるため)
watch(
  () => props.submittedKeyword,
  () => {
    sheetOpen.value = false;
  },
);
// スワイプで最後の方まで来たら、次の曲を先に読み足す
watch(sheetIndex, (i) => {
  if (props.hasMore && i >= props.records.length - PREFETCH_REMAINING) {
    void props.loadMore().catch(() => undefined);
  }
});
const current = computed(() => props.records[sheetIndex.value]);

// 上の取っ手を下へスワイプしたら閉じる
let touchStartY: number | null = null;
const onHandleTouchStart = (e: TouchEvent) => {
  touchStartY = e.touches[0]?.clientY ?? null;
};
const onHandleTouchEnd = (e: TouchEvent) => {
  const endY = e.changedTouches[0]?.clientY;
  if (touchStartY !== null && endY !== undefined && endY - touchStartY > 60) {
    sheetOpen.value = false;
  }
  touchStartY = null;
};

// 検索・ロゴのリセットでは、画面と一覧の枠の中を先頭に戻す
// (同じ語で検索し直したときは一覧が作り直されないため、枠の中の位置も戻す)
const toTop = () => {
  window.scrollTo({ top: 0 });
  listScroll.value?.$el.scrollTo({ top: 0 });
};
const onSearch = () => {
  toTop();
  emit("search");
};
const onReload = () => {
  toTop();
  emit("reload");
};
</script>

<template>
  <div class="mobile-home">
    <header class="mobile-home__bar">
      <!-- ロゴは Vuetify の v-btn(押すと波紋)。押すと検索をリセットする -->
      <v-btn
        variant="text"
        rounded="lg"
        height="auto"
        class="mobile-home__brand"
        aria-label="ホーム(検索をリセット)"
        @click="onReload"
      >
        <span class="mobile-home__brand-inner">
          <JerusalemCross :size="30" />
          <span class="mobile-home__logo">NASB1995</span>
        </span>
      </v-btn>
      <!-- 管理画面はモバイルではログインできない仕様のため、ログインボタンは置かない -->
    </header>

    <main class="mobile-home__main">
      <!-- 検索欄。<form> にして Enter での送信(日本語変換中の Enter は除く)をブラウザに任せる -->
      <form role="search" @submit.prevent="onSearch">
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
          enterkeyhint="search"
          placeholder="曲名・歌詞のキーワードで検索"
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
              class="mobile-home__icon"
            />
          </template>
        </v-text-field>
      </form>

      <p class="mobile-home__caption">{{ caption }}</p>
      <p v-if="notice" role="status" class="mobile-home__notice">
        {{ notice }}
      </p>

      <v-card
        flat
        rounded="xl"
        :height="CARD_HEIGHT"
        class="mobile-home__card"
        aria-label="曲の一覧"
        tag="section"
      >
        <template v-if="firstLoad">
          <v-skeleton-loader
            v-for="i in 6"
            :key="i"
            type="list-item-two-line"
            class="mobile-home__skeleton"
          />
        </template>
        <v-empty-state
          v-else-if="!isFetching && records.length === 0"
          icon="mdi-magnify-close"
          title="該当データなし"
          text="別のキーワードで検索してください。"
          class="mobile-home__empty"
        />
        <!-- 7曲分の高さの枠(Vuetify の設定 height)。枠の中だけをフリックで動かし、下まで来たら次の曲を読み足す。
             検索し直したら作り直して「最後まで読んだ」状態と枠の中の位置を戻す -->
        <v-infinite-scroll
          v-else
          ref="listScroll"
          :key="submittedKeyword"
          :height="LIST_HEIGHT"
          side="end"
          margin="300"
          class="mobile-home__infinite"
          @load="onLoad"
        >
          <!-- 枠の高さに合わせて縮まないよう flex-shrink-0(Vuetify のユーティリティ) -->
          <v-list bg-color="transparent" class="py-0 flex-shrink-0">
            <!-- 番号は、読み足した全曲を1ページとして数える(1, 2, 3, …) -->
            <HymnListRow
              v-for="(r, i) in records"
              :key="r.id"
              :hymn="r"
              :no="hymnNo(1, records.length, i)"
              :searching="searching"
              :active="sheetOpen && i === sheetIndex"
              @click="open(i)"
            />
          </v-list>
          <!-- 下の端: 読み足し中はくるくる、最後まで出したら「全N件を表示しました」。
               曲が少なく枠の下まで届かないときは読み足しの合図が来ないので、残りが無ければここでも文言を出す -->
          <template #loading>
            <v-progress-circular v-if="hasMore" indeterminate />
            <p v-else class="mobile-home__end">{{ endText }}</p>
          </template>
          <template #empty>
            <p class="mobile-home__end">{{ endText }}</p>
          </template>
        </v-infinite-scroll>
      </v-card>

      <p class="mobile-home__verse">
        "Heaven and Earth will pass away, but My words will not pass away." —
        Luke 21:33
      </p>
    </main>

    <!-- ===== 詳細シート ===== -->
    <!-- 高さは画面の 88%(Vuetify のシートの高さ指定。中のカードは flex で伸びる) -->
    <v-bottom-sheet v-model="sheetOpen" height="88dvh" class="mobile-sheet">
      <v-card color="surface" rounded="t-xl" class="mobile-sheet__card">
        <!-- 取っ手: 下へスワイプで閉じる -->
        <div
          class="mobile-sheet__head"
          @touchstart.passive="onHandleTouchStart"
          @touchend.passive="onHandleTouchEnd"
        >
          <span class="mobile-sheet__handle" aria-hidden="true" />
          <span class="mobile-sheet__pos" aria-live="polite"
            >{{ sheetIndex + 1 }} / {{ totalRecords }}</span
          >
          <v-btn
            icon="mdi-close"
            variant="text"
            size="small"
            aria-label="閉じる"
            class="mobile-sheet__close"
            @click="sheetOpen = false"
          />
        </div>
        <!-- 左右にスワイプで前後の曲へ(v-window。見た曲だけ作る) -->
        <v-window
          v-model="sheetIndex"
          class="mobile-sheet__window"
          :aria-label="current ? `${current.nameJp}の詳細` : undefined"
        >
          <v-window-item v-for="(r, i) in records" :key="r.id" :value="i">
            <HymnDetail
              compact
              color="surface"
              :hymn="r"
              :terms="terms"
              :download="download"
            />
          </v-window-item>
        </v-window>
      </v-card>
    </v-bottom-sheet>
  </div>
</template>

<style scoped>
.mobile-home {
  min-height: 100svh;
  background: rgb(var(--v-theme-home-bg));
  color: rgb(var(--v-theme-home-text));
  font-family: "Noto Sans JP", sans-serif;
}
.mobile-home__bar {
  position: sticky;
  top: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 56px;
  padding: 0 12px 0 6px;
  border-bottom: 1px solid rgb(var(--v-theme-home-border));
  background: rgb(var(--v-theme-home-header));
}
.mobile-home__brand {
  padding: 6px 8px;
  color: rgb(var(--v-theme-primary));
  letter-spacing: normal;
}
/* ロゴのボタンの中身(十字と文字)を自前の枠で並べ、間を空ける */
.mobile-home__brand-inner {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.mobile-home__logo {
  font-family: "Niconne", cursive;
  font-size: 24px;
  line-height: 1;
  text-transform: none;
}
.mobile-home__main {
  padding: 16px 12px 32px;
}
.mobile-home__icon {
  color: rgb(var(--v-theme-home-muted));
}
.mobile-home__caption {
  margin: 14px 4px 8px;
  font-size: 0.8125rem;
  color: rgb(var(--v-theme-home-muted));
}
.mobile-home__notice {
  margin: 0 4px 8px;
  font-size: 0.75rem;
  color: rgb(var(--v-theme-match-naples));
}
.mobile-home__card {
  border: 1px solid rgb(var(--v-theme-home-border));
  /* 一覧の行の左右の余白(PC版より狭く) */
  --hymn-row-inset: 16px;
}
.mobile-home__skeleton {
  border-bottom: 1px solid rgb(var(--v-theme-home-divider));
}
.mobile-home__empty {
  color: rgb(var(--v-theme-home-muted));
}
/* 一覧の枠の端まで来ても、続けて画面ごと動かさない */
.mobile-home__infinite {
  overscroll-behavior: contain;
}
.mobile-home__end {
  padding: 16px 0;
  font-size: 0.75rem;
  color: rgb(var(--v-theme-home-subtle));
}
.mobile-home__verse {
  margin-top: 20px;
  padding: 0 8px;
  font-family: "Noto Serif JP", serif;
  font-size: 0.8125rem;
  line-height: 1.7;
  text-align: center;
  color: rgb(var(--v-theme-home-subtle));
}

/* ===== 詳細シート ===== */
.mobile-sheet__card {
  display: flex;
  flex-direction: column;
}
.mobile-sheet__head {
  position: relative;
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  height: 44px;
  touch-action: none;
}
.mobile-sheet__handle {
  position: absolute;
  top: 8px;
  left: 50%;
  width: 40px;
  height: 4px;
  border-radius: 2px;
  background: rgb(var(--v-theme-home-field));
  translate: -50% 0;
}
.mobile-sheet__pos {
  margin-top: 8px;
  font-size: 0.75rem;
  color: rgb(var(--v-theme-home-muted));
}
.mobile-sheet__close {
  position: absolute;
  top: 4px;
  right: 4px;
  color: rgb(var(--v-theme-home-muted));
}
.mobile-sheet__window {
  flex: 1;
  min-height: 0;
}
/* 1曲分を高さいっぱいにして、歌詞だけを中でスクロールさせる。
   v-window の高さはシートの中の残り(flex)で決まり、Vuetify の設定では中の枠(.v-window__container)に高さを渡せないため、
   ここだけは Vuetify の部品の中に高さを指定する(設定で置き換えられない例外) */
.mobile-sheet__window :deep(.v-window__container),
.mobile-sheet__window :deep(.v-window-item) {
  height: 100%;
}
.mobile-sheet__window :deep(.hymn-detail) {
  height: 100%;
}
</style>
