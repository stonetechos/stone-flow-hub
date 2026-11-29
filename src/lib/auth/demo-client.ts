import { supabase } from "@/integrations/supabase/client";
import { provisionDemoUserServerFn, DEMO_USER_EMAIL, DEMO_USER_PASSWORD } from "./demo.functions";
import { saveBiometricSession } from "./biometrics";

export async function loginAsDemo(): Promise<{ success: boolean; error?: string }> {
  try {
    // 1. Always ensure the Demo profile is provisioned as Super Admin and has complete entries
    try {
      await provisionDemoUserServerFn();
    } catch (provisionErr) {
      console.warn("[loginAsDemo] Provisioning server pre-check note:", provisionErr);
    }

    // 2. Sign in with known credentials
    let { data, error } = await supabase.auth.signInWithPassword({
      email: DEMO_USER_EMAIL,
      password: DEMO_USER_PASSWORD,
    });

    // 3. Fallback retry if needed
    if (error) {
      const prov = await provisionDemoUserServerFn();
      const retry = await supabase.auth.signInWithPassword({
        email: prov.email,
        password: prov.password,
      });
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      return { success: false, error: error.message };
    }

    if (data?.session) {
      saveBiometricSession(DEMO_USER_EMAIL, {
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
      });
      if (typeof window !== "undefined") {
        localStorage.setItem("stos_last_auth_email", DEMO_USER_EMAIL);
      }
    }

    return { success: true };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
