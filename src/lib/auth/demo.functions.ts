import { createServerFn } from "@tanstack/react-start";

export const DEMO_USER_EMAIL = "demo@stonetech.in";
export const DEMO_USER_PASSWORD = "StoneTechDemo2026!";

/**
 * Public server function to ensure the shared Demo Account exists,
 * is active, email-confirmed, has the super_admin & admin roles, and is
 * pre-populated with a complete, realistic architectural stone dataset across all modules.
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
      // Ensure password, confirmation, and metadata
      await supabaseAdmin.auth.admin.updateUserById(existing.id, {
        password: DEMO_USER_PASSWORD,
        email_confirm: true,
        user_metadata: {
          full_name: "Rishi Rai (Super Admin)",
          name: "Rishi Rai",
          role: "super_admin",
          is_demo_profile: true,
        },
      });
    } else {
      const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
        email: DEMO_USER_EMAIL,
        password: DEMO_USER_PASSWORD,
        email_confirm: true,
        user_metadata: {
          full_name: "Rishi Rai (Super Admin)",
          name: "Rishi Rai",
          role: "super_admin",
          is_demo_profile: true,
        },
      });
      if (createErr && !created?.user) {
        throw new Error(createErr.message);
      }
      userId = created?.user?.id ?? null;
    }

    if (userId) {
      // 1. Ensure profile is active, non-restricted, and carries executive identity
      await supabaseAdmin.from("profiles").upsert(
        {
          id: userId,
          email: DEMO_USER_EMAIL,
          full_name: "Rishi Rai (Super Admin)",
          is_active: true,
          is_demo_mode: false,
          force_password_change: false,
        },
        { onConflict: "id" },
      );

      // 2. Elevate to both admin and super_admin so all executive cockpits & RLS tables are unlocked
      await supabaseAdmin.from("user_roles").upsert(
        [
          { user_id: userId, role: "admin" },
          { user_id: userId, role: "super_admin" },
        ],
        { onConflict: "user_id,role" },
      );

      // 3. Ensure full entries exist across all modules (Customers, Quotes, Orders, Dispatches, Invoices, Tasks, Liabilities)
      try {
        await seedDemoOperationalEntries(supabaseAdmin, userId);
      } catch (seedErr) {
        console.warn("[provisionDemoUserServerFn] Demo operational seeding note:", seedErr);
      }
    }

    return {
      email: DEMO_USER_EMAIL,
      password: DEMO_USER_PASSWORD,
    };
  },
);

/**
 * Ensures realistic, architectural natural stone operational records exist
 * so that any explorer or stakeholder experiences a full, polished ERP.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function seedDemoOperationalEntries(supabaseAdmin: any, userId: string) {
  // Check customer count
  const { count: customerCount } = await supabaseAdmin
    .from("customers")
    .select("id", { count: "exact", head: true });

  if ((customerCount ?? 0) < 3) {
    // 1. Seed Core Customers
    const customersData = [
      {
        customer_code: "CUST-00001",
        name: "Sukumar Padarthi",
        company_name: "Padarthi Villa Residency",
        contact_person: "Sukumar Padarthi",
        primary_email: "sukumar@padarthi.in",
        primary_phone: "+91-9825012345",
        city: "Ahmedabad",
        state: "Gujarat",
        country: "India",
        site_address: "106A, Sunrise Park, Bodakdev, Ahmedabad, Gujarat 380054",
        customer_type: "individual",
        is_active: true,
        currency_code: "INR",
      },
      {
        customer_code: "CUST-00002",
        name: "Prestige Lakeside Developments",
        company_name: "Prestige Estates Projects Ltd",
        contact_person: "Ravi Kumar",
        primary_email: "ravi.kumar@prestige.in",
        primary_phone: "+91-9845012345",
        city: "Bengaluru",
        state: "Karnataka",
        country: "India",
        site_address: "Prestige Tech Park, Marathahalli Ring Road, Bengaluru",
        customer_type: "builder",
        is_active: true,
        currency_code: "INR",
      },
      {
        customer_code: "CUST-00003",
        name: "Dr. Darshan Patel",
        company_name: "Patel Aesthetic Clinic",
        contact_person: "Dr. Darshan Patel",
        primary_email: "darshan@patelclinic.in",
        primary_phone: "+91-9879012345",
        city: "Ahmedabad",
        state: "Gujarat",
        country: "India",
        site_address: "E-02, Vasant Nagar, Gota, Ahmedabad 380060",
        customer_type: "individual",
        is_active: true,
        currency_code: "INR",
      },
      {
        customer_code: "CUST-00004",
        name: "Shapoorji Pallonji Luxury Residences",
        company_name: "SP Real Estate Division",
        contact_person: "Anita Mehta",
        primary_email: "anita.mehta@shapoorji.in",
        primary_phone: "+91-9820012345",
        city: "Mumbai",
        state: "Maharashtra",
        country: "India",
        site_address: "SP Vertex Tower, Lower Parel, Mumbai",
        customer_type: "builder",
        is_active: true,
        currency_code: "INR",
      },
      {
        customer_code: "CUST-00005",
        name: "Adani Corporate HQ",
        company_name: "Adani Realty Ltd",
        contact_person: "Suresh Shah",
        primary_email: "suresh.shah@adani.in",
        primary_phone: "+91-9898012345",
        city: "Ahmedabad",
        state: "Gujarat",
        country: "India",
        site_address: "Shantigram, SG Highway, Ahmedabad 382421",
        customer_type: "builder",
        is_active: true,
        currency_code: "INR",
      },
    ];

    for (const c of customersData) {
      await supabaseAdmin.from("customers").upsert(c, { onConflict: "customer_code" });
    }
  }

  // Check product count
  const { count: productCount } = await supabaseAdmin
    .from("products")
    .select("id", { count: "exact", head: true });

  if ((productCount ?? 0) < 3) {
    const productsData = [
      {
        name: "Natural Stone Interlocking Panels — Khag Statestone (2'/ 3'/ 1\" Z Interlock) 20 mm Thickness",
        description:
          "Textured natural stone compound wall cladding with precision Z-interlocking joint",
        base_price: 1845,
        unit: "sqft",
        is_active: true,
      },
      {
        name: "Italian Statuario Marble Slabs 20mm (Bookmatched)",
        description: "Polished luxury imported white marble with sharp distinctive grey veining",
        base_price: 8500,
        unit: "sqft",
        is_active: true,
      },
      {
        name: "Rain Forest Green Natural Marble Panels",
        description: "Serpentine deep green marble with tree-bark vein texture for exterior facade",
        base_price: 1250,
        unit: "sqft",
        is_active: true,
      },
      {
        name: "Adhesive — Standard Cementitious Stone Adhesive Grey",
        description: "High-bond polymer modified cementitious stone adhesive for exterior cladding",
        base_price: 650,
        unit: "bag",
        is_active: true,
      },
      {
        name: "High-Performance Stone Penetrating Impregnator & Sealer",
        description: "Solvent-based oleophobic & hydrophobic natural stone surface protectant",
        base_price: 2400,
        unit: "litre",
        is_active: true,
      },
      {
        name: "Hand-Carved Sandstone Water Feature & Sculptures",
        description: "Artisan hand-carved Dholpur sandstone tiered water fountain and lotus bowl",
        base_price: 285000,
        unit: "nos",
        is_active: true,
      },
    ];

    for (const p of productsData) {
      await supabaseAdmin.from("products").upsert(p, { onConflict: "name" });
    }
  }

  // Retrieve customer & product IDs for foreign-key relational linkage
  const { data: dbCustomers } = await supabaseAdmin
    .from("customers")
    .select("id, customer_code, name");
  const padarthi = dbCustomers?.find(
    (c: { customer_code: string }) => c.customer_code === "CUST-00001",
  );
  const prestige = dbCustomers?.find(
    (c: { customer_code: string }) => c.customer_code === "CUST-00002",
  );
  const darshan = dbCustomers?.find(
    (c: { customer_code: string }) => c.customer_code === "CUST-00003",
  );

  if (!padarthi?.id) return;

  // 2. Ensure Projects
  const { count: projectCount } = await supabaseAdmin
    .from("projects")
    .select("id", { count: "exact", head: true });

  if ((projectCount ?? 0) < 2) {
    const projects = [
      {
        name: "Padarthi Villa — Exterior Cladding & Water Feature",
        customer_id: padarthi.id,
        city: "Ahmedabad",
        status: "in_progress",
      },
      ...(prestige?.id
        ? [
            {
              name: "Prestige Lakeside Tower — Lobby Cladding & Feature Wall",
              customer_id: prestige.id,
              city: "Bengaluru",
              status: "in_progress",
            },
          ]
        : []),
    ];
    for (const pr of projects) {
      await supabaseAdmin.from("projects").upsert(pr, { onConflict: "name" });
    }
  }

  const { data: dbProjects } = await supabaseAdmin.from("projects").select("id, name, customer_id");
  const padarthiProject = dbProjects?.find(
    (p: { customer_id: string }) => p.customer_id === padarthi.id,
  );
  const prestigeProject = dbProjects?.find(
    (p: { customer_id: string }) => prestige && p.customer_id === prestige.id,
  );

  if (!padarthiProject?.id) return;

  // 3. Ensure Quotations & Quote Items
  const { count: quoteCount } = await supabaseAdmin
    .from("quotes")
    .select("id", { count: "exact", head: true });

  if ((quoteCount ?? 0) < 2) {
    const todayStr = new Date().toISOString().slice(0, 10);
    const quotes = [
      {
        quote_no: "QTE-00001",
        customer_id: padarthi.id,
        project_id: padarthiProject.id,
        issue_date: todayStr,
        subtotal: 275000,
        tax_amount: 49500,
        total: 324500,
        currency_code: "INR",
        status: "accepted",
        terms:
          "50% advance with PO, 40% before dispatch, 10% on completion. Installation & transport extra as actuals.",
      },
      ...(prestigeProject?.id
        ? [
            {
              quote_no: "QTE-00002",
              customer_id: prestige!.id,
              project_id: prestigeProject.id,
              issue_date: todayStr,
              subtotal: 1563560,
              tax_amount: 281440,
              total: 1845000,
              currency_code: "INR",
              status: "sent",
              terms: "100% advance against proforma invoice before dispatch from factory.",
            },
          ]
        : []),
    ];

    for (const q of quotes) {
      await supabaseAdmin.from("quotes").upsert(q, { onConflict: "quote_no" });
    }
  }

  const { data: dbQuotes } = await supabaseAdmin.from("quotes").select("id, quote_no, customer_id");
  const qte1 = dbQuotes?.find((q: { quote_no: string }) => q.quote_no === "QTE-00001");

  // 4. Ensure Sales Orders
  const { count: soCount } = await supabaseAdmin
    .from("sales_orders")
    .select("id", { count: "exact", head: true });

  if ((soCount ?? 0) < 1 && qte1?.id) {
    await supabaseAdmin.from("sales_orders").upsert(
      {
        order_no: "SO-00001",
        quote_id: qte1.id,
        customer_id: padarthi.id,
        project_id: padarthiProject.id,
        total: 324500,
        subtotal: 275000,
        tax_amount: 49500,
        currency_code: "INR",
        status: "confirmed",
      },
      { onConflict: "order_no" },
    );
  }

  const { data: dbOrders } = await supabaseAdmin.from("sales_orders").select("id, order_no");
  const so1 = dbOrders?.find((o: { order_no: string }) => o.order_no === "SO-00001");

  // 5. Ensure Delivery Challans / Dispatches
  const { count: dspCount } = await supabaseAdmin
    .from("dispatches")
    .select("id", { count: "exact", head: true });

  if ((dspCount ?? 0) < 2) {
    const todayStr = new Date().toISOString().slice(0, 10);
    const dispatches = [
      {
        dispatch_no: "DSP-000010",
        quote_id: qte1?.id ?? null,
        sales_order_id: so1?.id ?? null,
        customer_id: padarthi.id,
        project_id: padarthiProject.id,
        dispatch_date: todayStr,
        status: "dispatched",
        carrier: "Local Carting Tempo",
        vehicle_no: "GJ-01-BX-4482",
        driver_name: "Ramesh Bhai",
        driver_phone: "+91-9879543210",
        site_address: "106A, Sunrise Park, Bodakdev, Ahmedabad",
        notes:
          "Goods dispatched in good condition. 176 sqft Khag Statestone panels + 6 bags adhesive.",
      },
      {
        dispatch_no: "DSP-000011",
        quote_id: qte1?.id ?? null,
        sales_order_id: so1?.id ?? null,
        customer_id: padarthi.id,
        project_id: padarthiProject.id,
        dispatch_date: todayStr,
        status: "draft",
        site_address: "106A, Sunrise Park, Bodakdev, Ahmedabad",
        notes:
          "Stone impregnating sealer and protective chemicals. Ready at unit, vehicle assignment pending.",
      },
      {
        dispatch_no: "DSP-000012",
        quote_id: qte1?.id ?? null,
        sales_order_id: so1?.id ?? null,
        customer_id: padarthi.id,
        project_id: padarthiProject.id,
        dispatch_date: todayStr,
        status: "draft",
        site_address: "106A, Sunrise Park, Bodakdev, Ahmedabad",
        notes:
          "Work completion challan: Installation finished from our end, verification and feedback requested.",
      },
    ];

    for (const d of dispatches) {
      await supabaseAdmin.from("dispatches").upsert(d, { onConflict: "dispatch_no" });
    }
  }

  // 6. Ensure Invoices
  const { count: invCount } = await supabaseAdmin
    .from("invoices")
    .select("id", { count: "exact", head: true });

  if ((invCount ?? 0) < 2) {
    const todayStr = new Date().toISOString().slice(0, 10);
    const invoices = [
      {
        invoice_no: "INV-000001",
        customer_id: padarthi.id,
        project_id: padarthiProject.id,
        quote_id: qte1?.id ?? null,
        issue_date: todayStr,
        due_date: todayStr,
        subtotal: 324500,
        total: 382910,
        amount_paid: 200000,
        balance_due: 182910,
        currency_code: "INR",
        status: "partially_paid",
        notes: "Tax Invoice against Delivery Challan DSP-000010. ₹2,00,000 received via NEFT.",
      },
      ...(prestigeProject?.id
        ? [
            {
              invoice_no: "INV-000003",
              customer_id: prestige!.id,
              project_id: prestigeProject.id,
              issue_date: "2026-10-25",
              due_date: "2026-10-25",
              subtotal: 457627,
              total: 540000,
              amount_paid: 0,
              balance_due: 540000,
              currency_code: "INR",
              status: "sent",
              notes:
                "Progressive milestone invoice overdue >30 days. Follow-up required before dispatch.",
            },
          ]
        : []),
    ];

    for (const inv of invoices) {
      await supabaseAdmin.from("invoices").upsert(inv, { onConflict: "invoice_no" });
    }
  }

  // 7. Ensure Tasks
  const { count: taskCount } = await supabaseAdmin
    .from("tasks")
    .select("id", { count: "exact", head: true });

  if ((taskCount ?? 0) < 3) {
    const nowIso = new Date().toISOString();
    const tasks = [
      {
        title: "Assign delivery tempo & driver for sealer dispatch DSP-000011",
        description: "Sealers ready at Ahmedabad fabrication workshop for Bodakdev villa site.",
        priority: "high",
        status: "pending",
        due_at: nowIso,
        assigned_to: userId,
      },
      {
        title: "Call Prestige Lakeside procurement to resolve overdue invoice INV-000003 (₹5.40L)",
        description: "Payment overdue >30 days. Slabs held at factory pending clearance.",
        priority: "urgent",
        status: "pending",
        due_at: nowIso,
        assigned_to: userId,
      },
      {
        title: "Verify client completion feedback for Sukumar Padarthi (Villa 106A)",
        description:
          "Final installation finished. Send work completion challan DSP-000012 for sign-off.",
        priority: "urgent",
        status: "pending",
        due_at: nowIso,
        assigned_to: userId,
      },
      {
        title: "Inspect bookmatch dry-lay pattern for CNC Waterjet Medallion at unit",
        description: "Quality assurance check for multi-stone peacock medallion before packing.",
        priority: "medium",
        status: "pending",
        due_at: nowIso,
        assigned_to: userId,
      },
    ];

    for (const t of tasks) {
      await supabaseAdmin.from("tasks").insert(t);
    }
  }

  // 8. Ensure Liabilities
  try {
    const { count: liabCount } = await supabaseAdmin
      .from("liabilities")
      .select("id", { count: "exact", head: true });

    if ((liabCount ?? 0) < 2) {
      const liabilities = [
        {
          name: "Ahmedabad Fabrication Unit & Warehouse Lease (SG Highway)",
          amount: 85000,
          due_day_of_month: 5,
          is_recurring: true,
          is_active: true,
          notes: "Monthly workshop lease payment due to landlord.",
          sort_order: 10,
        },
        {
          name: "Industrial Factory HT Power Electricity (Torrent Power)",
          amount: 34500,
          due_day_of_month: 10,
          is_recurring: true,
          is_active: true,
          notes: "Factory power connection for stone cutting & CNC waterjet machines.",
          sort_order: 20,
        },
      ];

      for (const l of liabilities) {
        await supabaseAdmin.from("liabilities").upsert(l, { onConflict: "name" });
      }
    }
  } catch (liabErr) {
    console.warn("[seedDemoOperationalEntries] Liabilities seed note:", liabErr);
  }
}
