import "vuetify/styles";
import { createVuetify, type ThemeDefinition } from "vuetify";
import { aliases } from "vuetify/iconsets/mdi-svg";
import { ja } from "vuetify/locale";
import { mdiByName } from "./icons";
import { MOBILE_BREAKPOINT } from "@/composables/useIsMobile";

// 旧 theme.ts(MUI createTheme) / globals.css の配色を踏襲
const nasbLight: ThemeDefinition = {
  dark: false,
  colors: {
    background: "#ffffff",
    surface: "#f9fafb",
    primary: "#800020",
    secondary: "#003399",
    success: "#355e3b",
    warning: "#f6c91c",
    // warning で塗りつぶした部品の文字色(PCホームの「ログイン」。Vuetify が自動で選ぶ白・黒の代わり)
    "on-warning": "#2b1d14",
    info: "#353542",
    error: "#800020",
    ivory: "#fffff0",
    sidebar: "#252530", // 管理画面のサイドバー・上部バー
    // ===== ホームの色(PC・モバイル。docs/UIGuidelines.md の 3.2) =====
    "home-bg": "#f4f0e7", // ページの背景
    "home-header": "#fdfaf2", // ヘッダーの背景
    "home-border": "#e8e0cf", // カードの枠
    "home-divider": "#efe8da", // 一覧の行の区切り
    "home-selected": "#fbf0d6", // 選択中の行の背景
    "home-text": "#2b1d14", // 本文の文字
    "home-muted": "#6b5d4a", // 補足の文字
    "home-subtle": "#8a7a64", // さらに控えめな文字・飾り
    "home-field": "#d9cfbc", // 検索欄の枠・シートの取っ手
    "home-ink": "#4a3426", // 五線譜の文字・飾りの影
    "home-gold": "#c9b48d", // 五線譜のホバーの枠・飾りの縁
    "home-gold-light": "#b8a888", // 五線譜の無効の文字・飾りの明るい縁
    "home-hover": "#f3e8cf", // 五線譜のホバーの背景
    // ===== 一致度の色(src/utils/match.ts。「一致」は primary) =====
    "match-cadmium": "#14653a", // よく一致
    "match-naples": "#8a6400", // やや一致(文字・チップ)
    "match-naples-dot": "#d4a72c", // やや一致(丸)
    "match-related": "#6b6b73", // 関連(文字・チップ)
    "match-related-dot": "#c9c9cf", // 関連(丸)
    // ===== 管理画面・ログインの色(docs/UIGuidelines.md の 3.5) =====
    "admin-text": "#4b5563", // 表の見出し・フッター・入力欄のラベル(濃い灰色)
    "admin-muted": "#6b7280", // 一覧の番号
    "admin-border": "#e5e7eb", // 一覧表の枠
    "admin-ink": "#374151", // 調のふきだしの文字・韓国語名
    "hymn-name": "#006b3c", // ランダム選択の曲名(日本語)
    youtube: "#c4302b", // YouTube のアイコン
    "login-accent": "#f3e3c3", // ログインの入力欄(入力中の枠・ラベル)
  },
};

export default createVuetify({
  // Vuetify の部品の文言(ページ送りの読み上げ名・「データがありません」等)を日本語にする
  locale: { locale: "ja", messages: { ja } },
  // アイコン: "mdi-xxx" は plugins/icons.ts の SVG、Vuetify 内部のアイコン($close 等)は mdi-svg の別名
  icons: { defaultSet: "mdi", aliases, sets: { mdi: mdiByName } },
  // useDisplay().mobile を「768px 未満」にする(旧 Tailwind の md と同じ境目)
  display: { mobileBreakpoint: MOBILE_BREAKPOINT },
  theme: {
    // Vuetify 4 の既定は "system"。このアプリはライト固定。
    defaultTheme: "nasbLight",
    themes: { nasbLight },
  },
  defaults: {
    VBtn: { class: "text-none" },
  },
});
