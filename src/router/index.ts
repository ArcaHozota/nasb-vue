import { createRouter, createWebHistory } from "vue-router";
import { blockOnMobile, confirmUnsaved, requireAuth } from "./guards";

// 旧 Next の app/ 配下に対応。(admin) グループは meta.requiresAuth の子ルートにする。
const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: "/", redirect: "/home" },
    { path: "/home", component: () => import("@/pages/HomePage.vue") },
    // ログイン・管理画面は PC 専用(pcOnly)。モバイルの幅で開くとホームへ戻す
    {
      path: "/login",
      component: () => import("@/pages/LoginPage.vue"),
      meta: { pcOnly: true },
    },
    {
      path: "/",
      component: () => import("@/layouts/AdminLayout.vue"),
      meta: { requiresAuth: true, pcOnly: true },
      children: [
        {
          path: "mainmenu",
          component: () => import("@/pages/MainMenuPage.vue"),
        },
        { path: "hymns", component: () => import("@/pages/HymnListPage.vue") },
        {
          path: "hymns/random-five",
          component: () => import("@/pages/RandomFivePage.vue"),
        },
        {
          path: "books/add",
          component: () => import("@/pages/BookAdditionPage.vue"),
        },
        {
          path: "personal",
          component: () => import("@/pages/PersonalPage.vue"),
        },
        { path: "error", component: () => import("@/pages/ErrorPage.vue") },
      ],
    },
    {
      path: "/:pathMatch(.*)*",
      component: () => import("@/pages/NotFoundPage.vue"),
    },
  ],
});

// 先にモバイルの確認(PC 専用の画面は開かせない)、次に未保存の確認
// (断られたらログイン確認の通信もしない)、最後にログイン確認
router.beforeEach(blockOnMobile);
router.beforeEach(confirmUnsaved);
router.beforeEach(requireAuth);

export default router;
