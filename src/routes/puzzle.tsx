import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SpherePuzzle } from "@/components/sphere/SpherePuzzle";
import { site } from "@/lib/content";

const title = `Sphere puzzle — ${site.name}`;
const description = site.about.puzzle.pageIntro;

export const Route = createFileRoute("/puzzle")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
    ],
  }),
  component: Puzzle,
});

function Puzzle() {
  return (
    <div className="flex h-dvh min-h-[34rem] flex-col bg-background">
      <SiteHeader />
      <main className="flex min-h-0 flex-1 flex-col">
        <SpherePuzzle />
      </main>
    </div>
  );
}
