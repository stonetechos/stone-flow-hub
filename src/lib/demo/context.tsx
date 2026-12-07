import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { getStoredAuthSessionSync } from "@/lib/auth/stored-session";
import { toast } from "sonner";

type DemoState = {
  isDemo: boolean;
  loading: boolean;
  setMode: (demo: boolean) => Promise<void>;
  resetDemo: () => Promise<void>;
};

const DemoCtx = createContext<DemoState | undefined>(undefined);

async function fetchMode(): Promise<boolean> {
  const stored = getStoredAuthSessionSync();
  let user = stored?.user ?? null;
  if (!user?.id) {
    const { data } = await supabase.auth.getSession();
    user = (data.session?.user as typeof user) ?? null;
  }
  if (!user?.id) {
    if (typeof window !== "undefined") {
      localStorage.removeItem("stos_demo_mode");
    }
    return false;
  }
  const isDemoEmail = user.email?.toLowerCase() === "demo@stonetech.in";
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
    .eq("id", user.id)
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
    staleTime: 5 * 60_000,
  });

  const setModeMut = useMutation({
    mutationFn: async (demo: boolean) => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error("Not signed in");
      const isDemoAccount = auth.user.email?.toLowerCase() === "demo@stonetech.in";

      if (isDemoAccount && !demo) {
        // Dedicated Demo account cannot view confidential live Stone Tech data directly;
        // sign out cleanly so the user can authenticate with their Stone Tech account.
        if (typeof window !== "undefined") {
          try {
            window.localStorage.removeItem("stos_demo_mode");
            window.localStorage.removeItem("stos_last_auth_email");
          } catch {
            // ignore storage errors
          }
        }
        await supabase.auth.signOut();
        toast.info("Sign in with your Stone Tech account to switch to Live profile.");
        if (typeof window !== "undefined") {
          window.location.replace("/auth?flow=signin");
        }
        return { nextDemo: false, signedOutToAuth: true };
      }

      const nextDemo = isDemoAccount ? true : demo;
      if (typeof window !== "undefined") {
        if (nextDemo) {
          window.localStorage.setItem("stos_demo_mode", "true");
        } else {
          window.localStorage.removeItem("stos_demo_mode");
        }
      }

      const { error } = await supabase
        .from("profiles")
        .update({ is_demo_mode: nextDemo })
        .eq("id", auth.user.id);
      if (error) throw error;

      if (nextDemo) {
        try {
          const { provisionDemoUserServerFn } = await import("@/lib/auth/demo.functions");
          await provisionDemoUserServerFn();
        } catch (provErr) {
          console.warn("[DemoProvider] Demo provision note:", provErr);
        }
      }

      return { nextDemo, signedOutToAuth: false };
    },
    onSuccess: async (res) => {
      if (res.signedOutToAuth) return;
      await qc.invalidateQueries();
      toast.success(
        res.nextDemo
          ? "Switched to Monolith Stoneworks (Demo Profile)"
          : "Switched to Stone Tech (Live Profile)",
      );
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
