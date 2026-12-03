import { createRouter, createWebHistory } from "vue-router";
import { session } from "./lib/session";
import { routes } from "./routes";

export const router = createRouter({ history: createWebHistory(), routes });

router.beforeEach((to) => {
  if (!to.meta.public && !session.token) return { path: "/signin" };
  if (to.path === "/signin" && session.token) return { path: "/" };
});
