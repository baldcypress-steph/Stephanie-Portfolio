import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { markMovedBetweenPages } from "@/components/puzzle/shared";

export const getRouter = () => {
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
  });

  if (typeof window !== "undefined") {
    router.subscribe("onBeforeNavigate", (e) => {
      if (e.fromLocation && e.pathChanged) markMovedBetweenPages();
    });
  }

  return router;
};
