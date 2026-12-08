import { createRouter, createWebHistory } from "vue-router";
import { blockOnMobile, confirmUnsaved, requireAuth } from "./guards";

// 旧 Next の app/ 配下に対応。(admin) グループは meta.requiresAuth の子ルートにする。
const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: "/", redirect: "/home" },
    { path: "/home", component: () => import("@/pages/HomeView.vue") },
    // ログイン・管理画面は PC 専用(pcOnly)。モバイルの幅で開くとホームへ戻す
    {
      path: "/login",
      component: () => import("@/pages/LoginView.vue"),
      meta: { pcOnly: true },
    },
    {
      path: "/",
      component: () => import("@/layouts/AdminLayout.vue"),
      meta: { requiresAuth: true, pcOnly: true },
      children: [
        {
          path: "mainmenu",
          component: () => import("@/pages/MainMenuView.vue"),
        },
        { path: "hymns", component: () => import("@/pages/HymnListView.vue") },
        {
          path: "hymns/random-five",
          component: () => import("@/pages/RandomFiveView.vue"),
        },
        {
          path: "books/add",
          component: () => import("@/pages/BookAdditionView.vue"),
        },
        {
          path: "personal",
          component: () => import("@/pages/PersonalView.vue"),
        },
        { path: "error", component: () => import("@/pages/ErrorView.vue") },
      ],
    },
    {
      path: "/:pathMatch(.*)*",
      component: () => import("@/pages/NotFoundView.vue"),
    },
  ],
});

// 先にモバイルの確認(PC 専用の画面は開かせない)、次に未保存の確認
// (断られたらログイン確認の通信もしない)、最後にログイン確認
router.beforeEach(blockOnMobile);
router.beforeEach(confirmUnsaved);
router.beforeEach(requireAuth);

export default router;
