import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { loginAsDemo } from "@/lib/auth/demo-client";
import { LoadingBlock } from "@/components/layout/States";
import { AppDownloadCard } from "@/components/global/AppDownloadButton";
import { toast } from "sonner";
import { Sparkles } from "lucide-react";

export const Route = createFileRoute("/demo")({
  ssr: false,
  component: DemoRedirectPage,
});

function DemoRedirectPage() {
  const navigate = useNavigate();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    async function enterDemo() {
      try {
        const res = await loginAsDemo();
        if (!mounted) return;
        if (res.success) {
          toast.success("Welcome! You are exploring the STOS Demo Profile.");
          await navigate({ to: "/dashboard" });
        } else {
          setErrorMsg(res.error || "Failed to initialize demo session");
        }
      } catch (e: unknown) {
        if (!mounted) return;
        setErrorMsg(e instanceof Error ? e.message : String(e));
      }
    }
    void enterDemo();
    return () => {
      mounted = false;
    };
  }, [navigate]);

  if (errorMsg) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center p-6 bg-background text-foreground text-center">
        <p className="text-destructive font-semibold mb-3">{errorMsg}</p>
        <a
          href="/auth?flow=signin"
          className="text-sm font-bold text-primary underline hover:opacity-80"
        >
          Return to Sign In
        </a>
        <AppDownloadCard className="mt-6 max-w-md w-full" />
      </div>
    );
  }

  return (
    <div className="min-h-dvh flex flex-col items-center justify-center p-6 bg-background text-foreground">
      <div className="flex items-center gap-2 mb-4 text-amber-500">
        <Sparkles className="h-6 w-6 animate-pulse" />
        <span className="font-bold text-lg">Initializing STOS Demo Profile...</span>
      </div>
      <LoadingBlock />
      <AppDownloadCard className="mt-6 max-w-md w-full" />
    </div>
  );
}
