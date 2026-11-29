import { createServerFn } from "@tanstack/react-start";

export const DEMO_USER_EMAIL = "demo@stonetech.in";
export const DEMO_USER_PASSWORD = "StoneTechDemo2026!";

/**
 * Public server function to ensure the shared Demo Account exists,
 * is active, email-confirmed, has the admin role, and is ready for 1-click access.
 */
export const provisionDemoUserServerFn = createServerFn({ method: "POST" }).handler(
  async (): Promise<{ email: string; password: string }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    let userId: string | null = null;
    const { data: usersData } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
    const existing = usersData?.users?.find(
      (u) => u.email?.toLowerCase() === DEMO_USER_EMAIL.toLowerCase(),
    );

    if (existing) {
      userId = existing.id;
      // Ensure password and confirmation
      await supabaseAdmin.auth.admin.updateUserById(existing.id, {
        password: DEMO_USER_PASSWORD,
        email_confirm: true,
        user_metadata: {
          full_name: "Demo Profile (Guest Explorer)",
          is_demo_profile: true,
        },
      });
    } else {
      const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
        email: DEMO_USER_EMAIL,
        password: DEMO_USER_PASSWORD,
        email_confirm: true,
        user_metadata: {
          full_name: "Demo Profile (Guest Explorer)",
          is_demo_profile: true,
        },
      });
      if (createErr && !created?.user) {
        throw new Error(createErr.message);
      }
      userId = created?.user?.id ?? null;
    }

    if (userId) {
      // Ensure profile is active and non-restricted
      await supabaseAdmin.from("profiles").upsert(
        {
          id: userId,
          email: DEMO_USER_EMAIL,
          full_name: "Demo Profile (Guest Explorer)",
          is_active: true,
          is_demo_mode: false,
          force_password_change: false,
        },
        { onConflict: "id" },
      );

      // Ensure admin role so all operational modules and RLS tables are accessible
      await supabaseAdmin.from("user_roles").upsert(
        {
          user_id: userId,
          role: "admin",
        },
        { onConflict: "user_id,role" },
      );
    }

    return {
      email: DEMO_USER_EMAIL,
      password: DEMO_USER_PASSWORD,
    };
  },
);
