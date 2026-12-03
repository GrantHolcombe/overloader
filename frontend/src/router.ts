import { createRouter, createWebHistory } from "vue-router";
import { session } from "./lib/session";
import { routes } from "./routes";

export const router = createRouter({ history: createWebHistory(), routes });

router.beforeEach((to) => {
  // Signed out at /: the landing page (index.html, lib/landing.ts) shows instead of Home.
  if (to.path === "/" && !session.token) return true;
  if (!to.meta.public && !session.token) return { path: "/signin" };
  if (to.path === "/signin" && session.token) return { path: "/" };
});
