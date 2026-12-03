<script setup lang="ts">
// ホームの曲の一覧の1行(PC版・モバイル版で共通)。Vuetify の v-list-item(押すと波紋)。
//   検索中   : 左に一致度の丸、右に一致度の文言(よく一致 / 一致 / やや一致 / 関連)
//   検索なし : 左に通し番号
// 行の高さは 64px(PC版は10行で一覧の高さにぴったり収まる)。
import type { HymnSummary } from "@/api/hymns";
import { matchOf } from "@/lib/match";

defineProps<{
  hymn: HymnSummary;
  /** 通し番号(検索していないときに左に出す) */
  no: string;
  searching: boolean;
  active?: boolean;
}>();
</script>

<template>
  <v-list-item
    data-hymn-row
    :active="active"
    :aria-current="active ? 'true' : undefined"
    class="hymn-row"
  >
    <template #prepend>
      <!-- 左の欄は幅 32px の自前の枠に入れる(丸と番号のどちらでも、曲名の位置をそろえる) -->
      <span class="hymn-row__lead">
        <span
          v-if="searching"
          :class="['hymn-row__dot', `bg-${matchOf(hymn.lineNumber).dot}`]"
          aria-hidden="true"
        />
        <span v-else class="hymn-row__no">{{ no }}</span>
      </span>
    </template>
    <v-list-item-title class="hymn-row__jp">{{
      hymn.nameJp
    }}</v-list-item-title>
    <v-list-item-subtitle class="hymn-row__kr">{{
      hymn.nameKr
    }}</v-list-item-subtitle>
    <template v-if="searching" #append>
      <span
        :class="['hymn-row__match', `text-${matchOf(hymn.lineNumber).color}`]"
        >{{
        matchOf(hymn.lineNumber).label
      }}</span>
    </template>
  </v-list-item>
</template>

<style scoped>
.hymn-row {
  height: var(--hymn-row-height, 64px);
  min-height: 0 !important;
  padding-block: 0 !important;
  box-sizing: border-box;
  padding-inline: var(--hymn-row-inset, 24px) !important;
  border-bottom: 1px solid rgb(var(--v-theme-home-divider));
}
.hymn-row__lead {
  display: inline-flex;
  align-items: center;
  width: 32px;
}
/* 選んだ行は薄いクリーム色。Vuetify の選択色の重ねは、その濃さ(テーマの変数)を0にして消す */
.hymn-row {
  --v-activated-opacity: 0;
}
.hymn-row.v-list-item--active {
  background: rgb(var(--v-theme-home-selected));
}
.hymn-row__dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
}
.hymn-row__no {
  font-size: 0.875rem;
  font-weight: 700;
  color: rgb(var(--v-theme-primary));
}
.hymn-row__jp {
  font-family: "Noto Serif JP", serif;
  font-size: 1.0625rem;
  font-weight: 700;
  line-height: 1.5;
}
.hymn-row__kr {
  font-family: "Noto Serif KR", serif;
  font-size: 0.9375rem;
  line-height: 1.5;
  color: rgb(var(--v-theme-home-muted));
  opacity: 1;
}
.hymn-row__match {
  padding-left: 12px;
  font-size: 0.8125rem;
  font-weight: 600;
}
</style>
