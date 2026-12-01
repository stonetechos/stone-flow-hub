import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

type DemoState = {
  isDemo: boolean;
  loading: boolean;
  setMode: (demo: boolean) => Promise<void>;
  resetDemo: () => Promise<void>;
};

const DemoCtx = createContext<DemoState | undefined>(undefined);

async function fetchMode(): Promise<boolean> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) {
    if (typeof window !== "undefined") {
      localStorage.removeItem("stos_demo_mode");
    }
    return false;
  }
  const isDemoEmail = auth.user.email?.toLowerCase() === "demo@stonetech.in";
  if (isDemoEmail) {
    if (typeof window !== "undefined") {
      localStorage.setItem("stos_last_auth_email", "demo@stonetech.in");
      localStorage.setItem("stos_demo_mode", "true");
    }
    return true;
  }
  const { data } = await supabase
    .from("profiles")
    .select("is_demo_mode")
    .eq("id", auth.user.id)
    .maybeSingle();
  const active = Boolean((data as { is_demo_mode?: boolean } | null)?.is_demo_mode);
  if (typeof window !== "undefined") {
    if (active) {
      localStorage.setItem("stos_demo_mode", "true");
    } else {
      localStorage.removeItem("stos_demo_mode");
    }
  }
  return active;
}

export function DemoProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const { data: isDemo = false, isLoading } = useQuery({
    queryKey: ["demo-mode"],
    queryFn: fetchMode,
    initialData: () => {
      if (typeof window === "undefined") return false;
      try {
        return (
          localStorage.getItem("stos_demo_mode") === "true" ||
          localStorage.getItem("stos_last_auth_email")?.toLowerCase() === "demo@stonetech.in"
        );
      } catch {
        return false;
      }
    },
    staleTime: 60_000,
  });

  const setModeMut = useMutation({
    mutationFn: async (demo: boolean) => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error("Not signed in");
      const isDemoAccount = auth.user.email?.toLowerCase() === "demo@stonetech.in";
      const nextDemo = isDemoAccount ? true : demo;
      const { error } = await supabase
        .from("profiles")
        .update({ is_demo_mode: nextDemo })
        .eq("id", auth.user.id);
      if (error) throw error;
      return nextDemo;
    },
    onSuccess: async (nextDemo) => {
      if (typeof window !== "undefined") {
        if (nextDemo) {
          localStorage.setItem("stos_demo_mode", "true");
        } else {
          localStorage.removeItem("stos_demo_mode");
        }
      }
      await qc.invalidateQueries();
      toast.success(nextDemo ? "Demo Mode active" : "Switched to Live Mode");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const resetMut = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("reset_demo_data" as never);
      if (error) throw error;
      const { provisionDemoUserServerFn } = await import("@/lib/auth/demo.functions");
      await provisionDemoUserServerFn();
    },
    onSuccess: async () => {
      await qc.invalidateQueries();
      toast.success("Demo data reset");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const value = useMemo<DemoState>(
    () => ({
      isDemo,
      loading: isLoading,
      setMode: async (d) => {
        await setModeMut.mutateAsync(d);
      },
      resetDemo: async () => {
        await resetMut.mutateAsync();
      },
    }),
    [isDemo, isLoading, setModeMut, resetMut],
  );

  return <DemoCtx.Provider value={value}>{children}</DemoCtx.Provider>;
}

export function useDemoMode(): DemoState {
  const ctx = useContext(DemoCtx);
  if (!ctx) throw new Error("useDemoMode must be inside DemoProvider");
  return ctx;
}
