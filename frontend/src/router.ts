import { createRouter, createWebHistory } from "vue-router";
import { session } from "./lib/session";

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: "/signin", component: () => import("./views/SignInView.vue"), meta: { public: true } },
    { path: "/", component: () => import("./views/HomeView.vue") },
    {
      path: "/exercise/:id",
      component: () => import("./views/ExerciseView.vue"),
      props: (route) => ({ id: Number(route.params.id) }),
    },
    {
      path: "/exercise/:id/progress",
      component: () => import("./views/ProgressView.vue"),
      props: (route) => ({ id: Number(route.params.id) }),
    },
    {
      path: "/workout/:id",
      component: () => import("./views/WorkoutView.vue"),
      props: (route) => ({ id: Number(route.params.id) }),
    },
    { path: "/routines", component: () => import("./views/RoutinesView.vue") },
    {
      path: "/routines/:id",
      component: () => import("./views/RoutineEditView.vue"),
      // "new" makes a routine; a number edits one.
      props: (route) => ({ id: route.params.id === "new" ? null : Number(route.params.id) }),
    },
    { path: "/summary", component: () => import("./views/SummaryView.vue") },
    { path: "/settings", component: () => import("./views/SettingsView.vue") },
    { path: "/:pathMatch(.*)*", redirect: "/" },
  ],
});

router.beforeEach((to) => {
  if (!to.meta.public && !session.token) return { path: "/signin" };
  if (to.path === "/signin" && session.token) return { path: "/" };
});
