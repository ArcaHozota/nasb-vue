// src/utils/youtubeLink.ts
// 賛美歌のリンク(YouTube)を、画面で開いてよい形か確かめる。
// DB のリンクをそのまま href や window.open に使うと、`javascript:…` などが登録されていた場合に
// 押した人のブラウザでそのコードが動いてしまう。開くのは http/https で、ホストが YouTube のものだけにする。
// バックエンド(nasb1995v4 の HymnService.isYoutubeLink)も同じ条件で登録・更新を確かめる。

/** 賛美歌のリンクとして受け付ける YouTube のホスト */
const YOUTUBE_HOSTS = new Set([
  "youtu.be",
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
]);

/** 開いてよい YouTube のリンクなら正規化した URL を、そうでなければ null を返す */
export function safeYoutubeUrl(link: string | null | undefined): string | null {
  const text = link?.trim();
  if (!text) return null;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (!YOUTUBE_HOSTS.has(url.hostname.toLowerCase())) return null;
  return url.href;
}

/** 入力欄のチェック: YouTube のリンクでなければエラーの文言(問題なければ空文字) */
export const YOUTUBE_LINK_MESSAGE =
  "YouTube のリンク（https://youtu.be/… または https://www.youtube.com/…）を入力してください。";
export const youtubeLinkError = (link: string) =>
  safeYoutubeUrl(link) ? "" : YOUTUBE_LINK_MESSAGE;
