<script setup lang="ts">
// 賛美歌一覧の表のフッター(HymnListPage の v-data-table-server の #bottom に置く)。
// surface の背景・濃い灰色・semi-bold の枠に、Vuetify の部品で次を並べる(右から):
//   最初・前・次・最後のページのボタン(v-pagination。ページ番号は出さない)
//   範囲と件数(Vuetify の表の標準フッターと同じ形「1-10 件目 / 350件」)
//   1ページの件数のメニューボタン「10件/ページ ▾」(押すと上に 5件・10件・15件。矢印は開くと上向きに回る)
// 更新に失敗して前回の一覧を出しているとき(stale)は、左端に「（前回取得時）」と出す。
import { computed } from "vue";

/** 1ページの件数の選択肢 */
const PAGE_SIZE_OPTIONS = [5, 10, 15];

const props = defineProps<{
  pageSize: number;
  totalRecords: number;
  stale?: boolean;
}>();
const page = defineModel<number>("page", { required: true });
const emit = defineEmits<{ "update:pageSize": [size: number] }>();

const totalPages = computed(() =>
  Math.max(1, Math.ceil(props.totalRecords / props.pageSize)),
);
const rangeText = computed(() => {
  const total = props.totalRecords;
  const start = total === 0 ? 0 : (page.value - 1) * props.pageSize + 1;
  const end = Math.min(page.value * props.pageSize, total);
  return `${start}-${end} 件目 / ${total}件`;
});
</script>

<template>
  <div class="hymn-list__footer">
    <span v-if="stale" class="hymn-list__stale-note">（前回取得時）</span>
    <v-spacer />
    <v-menu location="top">
      <template #activator="{ props: menuProps, isActive }">
        <!-- 読み上げ名は、見えている文字「10件/ページ」を先頭に含める(音声操作でその文字を言えば押せるように) -->
        <v-btn
          v-bind="menuProps"
          variant="text"
          color="primary"
          class="hymn-list__size-btn"
          :aria-label="`${pageSize}件/ページ（1ページの件数）`"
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
          @click="emit('update:pageSize', n)"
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

<style scoped>
/* フッターの枠: surface の背景、文字は濃い灰色の semi-bold(中の文字はこの色・太さを受け継ぐ) */
.hymn-list__footer {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 8px 4px 16px;
  background: rgb(var(--v-theme-surface));
  color: rgb(var(--v-theme-admin-text));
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
</style>
