// src/utils/session.ts
// ユーザー操作によらないログアウト(別端末ログイン・セッション切れなど)の共通処理。
// フルリロードで vue-query / Pinia 等のクライアント側状態を丸ごとリセットし、
// 次のユーザーに前のユーザーのキャッシュが見えないようにする。
import { useUnsavedGuard } from "@/stores/unsavedGuard";

export const REDIRECT_MESSAGE_KEY = "redirectMessage";

export const SESSION_EXPIRED_MESSAGE =
  "ログインの有効期限が切れました。もう一度ログインしてください。";

/**
 * 次の画面で1回だけ出すメッセージを localStorage に残す。
 * ストレージが使えない環境(ブラウザの設定・容量など)では、メッセージ表示を諦めて処理は続ける。
 */
export function saveRedirectMessage(message: string) {
  try {
    localStorage.setItem(REDIRECT_MESSAGE_KEY, message);
  } catch {
    // 保存できなくても、ログインやホームへの移動は止めない
  }
}

/** メッセージを残してホームへフルリロードで戻す */
export function hardRedirectHome(message?: string) {
  if (typeof window === "undefined") return;
  if (message) saveRedirectMessage(message);
  // ユーザー操作ではない遷移なので、未保存の警告(beforeunload)は出さない
  useUnsavedGuard().setBypass();
  // 全画面遷移(フルリロード)が目的なので、router ではなく location を使う
  window.location.href = "/home";
}

/** localStorage に残したメッセージを1回だけ取り出す(無ければ null) */
export function consumeRedirectMessage(): string | null {
  try {
    const msg = localStorage.getItem(REDIRECT_MESSAGE_KEY);
    if (msg) localStorage.removeItem(REDIRECT_MESSAGE_KEY);
    return msg;
  } catch {
    return null;
  }
}
