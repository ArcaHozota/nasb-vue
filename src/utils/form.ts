// src/utils/form.ts
// フォーム画面で共通利用する小さなヘルパー。
import { EMPTY_STRING } from "@/utils/constants";

/** 必須チェック。OKなら空文字、NGならエラーメッセージを返す。 */
export const required = (v: string) =>
  !!v && v.trim() !== EMPTY_STRING ? EMPTY_STRING : "入力してください。";
