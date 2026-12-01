import { createFileRoute } from "@tanstack/react-router";
import { LocalCartingView } from "@/components/dispatch/LocalCartingView";

export const Route = createFileRoute("/_authenticated/local-carting")({
  ssr: false,
  component: LocalCartingView,
});
