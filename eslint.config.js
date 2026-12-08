// ESLint(flat config)。Vue 公式の推奨設定 + TypeScript。
// nasb-next の eslint.config.mjs(eslint-config-next)に相当する。
// 見た目の整形は Prettier に任せ、ESLint の整形ルールは最後の skipFormatting で切る。
import js from "@eslint/js";
import pluginVue from "eslint-plugin-vue";
import {
  defineConfigWithVueTs,
  vueTsConfigs,
} from "@vue/eslint-config-typescript";
import skipFormatting from "@vue/eslint-config-prettier/skip-formatting";
import globals from "globals";

export default defineConfigWithVueTs(
  {
    ignores: [
      "dist/**",
      "node_modules/**",
      "playwright-report/**",
      "test-results/**",
    ],
  },
  js.configs.recommended,
  pluginVue.configs["flat/recommended"],
  vueTsConfigs.recommended,
  {
    languageOptions: { globals: { ...globals.browser } },
    rules: {
      // コンポーネント名は nasb-next と同じにする(Hint / Highlighted など1語のものがある)
      "vue/multi-word-component-names": "off",
      // optional な props(TypeScript の ?)は undefined のままでよい
      "vue/require-default-prop": "off",
      // 全角スペース(「　」)は正規表現・文字列・テンプレートの本文では意図して使っている
      "no-irregular-whitespace": [
        "error",
        {
          skipStrings: true,
          skipRegExps: true,
          skipTemplates: true,
          skipComments: true,
        },
      ],
      // 未使用の引数は _ で始めれば許す
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
    },
  },
  {
    files: ["**/*.vue"],
    rules: {
      "no-irregular-whitespace": "off",
      "vue/no-irregular-whitespace": [
        "error",
        {
          skipStrings: true,
          skipRegExps: true,
          skipComments: true,
          skipHTMLTextContents: true,
        },
      ],
    },
  },
  {
    files: ["*.config.ts", "*.config.js"],
    languageOptions: { globals: { ...globals.node } },
  },
  skipFormatting,
);
