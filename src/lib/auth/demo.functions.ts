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
          full_name: "Demo",
          name: "Demo",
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
          full_name: "Demo",
          name: "Demo",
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
      // 1. Ensure profile is active, demo mode enabled, and carries Demo Super Admin identity
      await supabaseAdmin.from("profiles").upsert(
        {
          id: userId,
          email: DEMO_USER_EMAIL,
          full_name: "Demo",
          is_active: true,
          is_demo_mode: true,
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

      // 3. Ensure full entries exist across all modules with explicit is_demo: true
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

interface CustomerLookup {
  id: string;
  customer_code: string;
  name: string;
}

interface ProjectLookup {
  id: string;
  name: string;
  customer_id: string;
}

interface QuoteLookup {
  id: string;
  quote_no: string;
  customer_id?: string;
}

interface OrderLookup {
  id: string;
  order_no: string;
}

/**
 * Ensures realistic, architectural natural stone operational records exist
 * so that any explorer or stakeholder experiences a full, polished ERP.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function seedDemoOperationalEntries(supabaseAdmin: any, userId: string) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const eightDaysAgo = new Date(Date.now() - 8 * 86400000).toISOString().slice(0, 10);
  const thirtyFiveDaysAgo = new Date(Date.now() - 35 * 86400000).toISOString().slice(0, 10);

  // 0. Retroactively heal any previously created demo records to have is_demo = true
  try {
    await supabaseAdmin
      .from("customers")
      .update({ is_demo: true } as never)
      .like("customer_code", "CUST-DEMO-%");
    await supabaseAdmin
      .from("quotes")
      .update({ is_demo: true } as never)
      .like("quote_no", "QTE-DEMO-%");
    await supabaseAdmin
      .from("sales_orders")
      .update({ is_demo: true } as never)
      .like("order_no", "SO-DEMO-%");
    await supabaseAdmin
      .from("dispatches")
      .update({ is_demo: true } as never)
      .like("dispatch_no", "DSP-DEMO-%");
    await supabaseAdmin
      .from("invoices")
      .update({ is_demo: true } as never)
      .like("invoice_no", "INV-DEMO-%");
    await supabaseAdmin
      .from("receipts")
      .update({ is_demo: true } as never)
      .like("receipt_no", "RCT-DEMO-%");
    await supabaseAdmin
      .from("projects")
      .update({ is_demo: true } as never)
      .or(
        "name.ilike.%AuraStone%,name.ilike.%Zenith%,name.ilike.%Obsidian%,name.ilike.%Celestial%,name.ilike.%Elysian%",
      );
    await supabaseAdmin
      .from("tasks")
      .update({ is_demo: true } as never)
      .or(
        "title.ilike.%DSP-DEMO%,title.ilike.%INV-DEMO%,title.ilike.%QTE-DEMO%,title.ilike.%SO-DEMO%",
      );
  } catch (healErr) {
    console.warn("[seedDemoOperationalEntries] Retroactive is_demo heal note:", healErr);
  }

  // 1. Seed Core Hoax Companies & Architectural Clients
  const hoaxCustomers = [
    {
      customer_code: "CUST-DEMO-01",
      name: "AuraStone Architectonics Pvt Ltd",
      company_name: "AuraStone Architectonics Pvt Ltd",
      contact_person: "Ar. Siddharth Varma",
      primary_email: "procurement@aurastone.design",
      primary_phone: "+91-9845012345",
      city: "Bengaluru",
      state: "Karnataka",
      country: "India",
      site_address: "AuraStone Prestige Sanctuary, Plot 14, Whitefield, Bengaluru 560066",
      customer_type: "architect",
      is_active: true,
      is_demo: true,
      currency_code: "INR",
      workflow_state: {
        assigned_to: "aarav",
        assigned_salesperson: "Aarav Sharma",
        response_status: "order_placed",
      },
    },
    {
      customer_code: "CUST-DEMO-02",
      name: "Zenith Living Spaces LLP",
      company_name: "Zenith Living Spaces LLP",
      contact_person: "Ar. Tanya Singhal",
      primary_email: "studio@zenithspaces.in",
      primary_phone: "+91-9820012345",
      city: "Mumbai",
      state: "Maharashtra",
      country: "India",
      site_address: "Zenith Seaface Penthouse, Tower B, Worli Seaface, Mumbai 400018",
      customer_type: "interior_designer",
      is_active: true,
      is_demo: true,
      currency_code: "INR",
      workflow_state: {
        assigned_to: "kavita",
        assigned_salesperson: "Kavita Singhania",
        response_status: "order_completed",
      },
    },
    {
      customer_code: "CUST-DEMO-03",
      name: "Obsidian Facades & Estates",
      company_name: "Obsidian Facades & Estates",
      contact_person: "Vikramaditya Shah",
      primary_email: "contracts@obsidianfacades.in",
      primary_phone: "+91-9879012345",
      city: "Ahmedabad",
      state: "Gujarat",
      country: "India",
      site_address: "Obsidian High-Rise Tower, Corporate Road, Prahlad Nagar, Ahmedabad 380015",
      customer_type: "builder",
      is_active: true,
      is_demo: true,
      currency_code: "INR",
      workflow_state: {
        assigned_to: "rohan",
        assigned_salesperson: "Rohan Mehta",
        response_status: "payment_pending",
        payment_promised_date: "2026-11-20",
      },
    },
    {
      customer_code: "CUST-DEMO-04",
      name: "Celestial Heights Developers",
      company_name: "Celestial Heights Developers",
      contact_person: "Harshavardhan Rao",
      primary_email: "planning@celestialheights.in",
      primary_phone: "+91-9849012345",
      city: "Hyderabad",
      state: "Telangana",
      country: "India",
      site_address: "Celestial Central Atrium, Financial District, Gachibowli, Hyderabad 500032",
      customer_type: "builder",
      is_active: true,
      is_demo: true,
      currency_code: "INR",
      workflow_state: {
        assigned_to: "aarav",
        assigned_salesperson: "Aarav Sharma",
        response_status: "followup_pending",
      },
    },
    {
      customer_code: "CUST-DEMO-05",
      name: "Elysian Atelier & Interiors",
      company_name: "Elysian Atelier & Interiors",
      contact_person: "Meera Kapoor",
      primary_email: "projects@elysianatelier.in",
      primary_phone: "+91-9811012345",
      city: "New Delhi",
      state: "Delhi",
      country: "India",
      site_address: "Elysian Heritage Residence, Block 7, Chanakyapuri, New Delhi 110021",
      customer_type: "interior_designer",
      is_active: true,
      is_demo: true,
      currency_code: "INR",
      workflow_state: {
        assigned_to: "kavita",
        assigned_salesperson: "Kavita Singhania",
        response_status: "active_responsive",
      },
    },
  ];

  for (const c of hoaxCustomers) {
    await supabaseAdmin.from("customers").upsert(c, { onConflict: "customer_code" });
  }

  // 2. Ensure Core Products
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

  // Retrieve customer IDs for foreign-key relational linkage
  const { data: dbCustomers } = await supabaseAdmin
    .from("customers")
    .select("id, customer_code, name");

  const customersList = (dbCustomers as CustomerLookup[] | null) ?? [];
  const auraStone = customersList.find((c) => c.customer_code === "CUST-DEMO-01");
  const zenith = customersList.find((c) => c.customer_code === "CUST-DEMO-02");
  const obsidian = customersList.find((c) => c.customer_code === "CUST-DEMO-03");
  const celestial = customersList.find((c) => c.customer_code === "CUST-DEMO-04");
  const elysian = customersList.find((c) => c.customer_code === "CUST-DEMO-05");

  if (!auraStone?.id) return;

  // 3. Ensure Projects with Costing Diaries & Salespeople
  const demoProjects = [
    {
      name: "AuraStone Prestige Sanctuary — Statuario Marble Grand Atrium",
      customer_id: auraStone.id,
      city: "Bengaluru",
      status: "in_progress",
      area_sqft: 450,
      is_demo: true,
      workflow_state: {
        assigned_to: "aarav",
        assigned_salesperson: "Aarav Sharma",
        costing_diary: {
          purchase_cost: 2100000,
          jobwork_cost: 250000,
          transport_cost: 120000,
          adhesive_cost: 25000,
          labour_cost: 110000,
        },
      },
    },
    ...(zenith?.id
      ? [
          {
            name: "Zenith Seaface Penthouse — Sandstone Murals & Impregnation",
            customer_id: zenith.id,
            city: "Mumbai",
            status: "completed",
            area_sqft: 280,
            is_demo: true,
            workflow_state: {
              assigned_to: "kavita",
              assigned_salesperson: "Kavita Singhania",
              costing_diary: {
                purchase_cost: 175000,
                jobwork_cost: 65000,
                transport_cost: 22000,
                adhesive_cost: 8000,
                sealer_cost: 35000,
                labour_cost: 25000,
              },
            },
          },
        ]
      : []),
    ...(obsidian?.id
      ? [
          {
            name: "Obsidian High-Rise Tower — Rain Forest Facade",
            customer_id: obsidian.id,
            city: "Ahmedabad",
            status: "in_progress",
            area_sqft: 720,
            is_demo: true,
            workflow_state: {
              assigned_to: "rohan",
              assigned_salesperson: "Rohan Mehta",
              costing_diary: {
                purchase_cost: 490000,
                jobwork_cost: 110000,
                transport_cost: 35000,
                adhesive_cost: 25000,
                labour_cost: 65000,
              },
            },
          },
        ]
      : []),
    ...(celestial?.id
      ? [
          {
            name: "Celestial Central Atrium — Khag Statestone Grand Portico",
            customer_id: celestial.id,
            city: "Hyderabad",
            status: "in_progress",
            area_sqft: 780,
            is_demo: true,
            workflow_state: {
              assigned_to: "aarav",
              assigned_salesperson: "Aarav Sharma",
            },
          },
        ]
      : []),
    ...(elysian?.id
      ? [
          {
            name: "Elysian Heritage Residence — Heritage Courtyard",
            customer_id: elysian.id,
            city: "New Delhi",
            status: "in_progress",
            area_sqft: 420,
            is_demo: true,
            workflow_state: {
              assigned_to: "kavita",
              assigned_salesperson: "Kavita Singhania",
            },
          },
        ]
      : []),
  ];

  for (const pr of demoProjects) {
    await supabaseAdmin.from("projects").upsert(pr, { onConflict: "name" });
  }

  const { data: dbProjects } = await supabaseAdmin.from("projects").select("id, name, customer_id");
  const projectsList = (dbProjects as ProjectLookup[] | null) ?? [];
  const pAuraStone = projectsList.find((p) => p.customer_id === auraStone.id);
  const pZenith = projectsList.find((p) => zenith && p.customer_id === zenith.id);
  const pObsidian = projectsList.find((p) => obsidian && p.customer_id === obsidian.id);
  const pCelestial = projectsList.find((p) => celestial && p.customer_id === celestial.id);
  const pElysian = projectsList.find((p) => elysian && p.customer_id === elysian.id);

  if (!pAuraStone?.id) return;

  // 4. Quotations (Mathematically Reconciled: total = subtotal + 18% tax)
  const quotesData = [
    {
      quote_no: "QTE-DEMO-701",
      customer_id: auraStone.id,
      project_id: pAuraStone.id,
      issue_date: todayStr,
      subtotal: 3856250,
      tax_amount: 694125,
      total: 4550375,
      currency_code: "INR",
      status: "accepted",
      is_demo: true,
      terms:
        "50% advance with PO, 40% before dispatch, 10% on completion. Statuario bookmatched slabs.",
    },
    ...(pZenith?.id
      ? [
          {
            quote_no: "QTE-DEMO-702",
            customer_id: zenith!.id,
            project_id: pZenith.id,
            issue_date: todayStr,
            subtotal: 418300,
            tax_amount: 75294,
            total: 493594,
            currency_code: "INR",
            status: "converted",
            is_demo: true,
            terms:
              "100% advance full settlement prior to bespoke dispatch and on-site hand-carved assembly.",
          },
        ]
      : []),
    ...(pObsidian?.id
      ? [
          {
            quote_no: "QTE-DEMO-703",
            customer_id: obsidian!.id,
            project_id: pObsidian.id,
            issue_date: thirtyFiveDaysAgo,
            subtotal: 898000,
            tax_amount: 161640,
            total: 1059640,
            currency_code: "INR",
            status: "accepted",
            is_demo: true,
            terms: "Progressive milestone payment. Lot 1 dispatch on 50% mobilization advance.",
          },
        ]
      : []),
    ...(pCelestial?.id
      ? [
          {
            quote_no: "QTE-DEMO-704",
            customer_id: celestial!.id,
            project_id: pCelestial.id,
            issue_date: eightDaysAgo,
            subtotal: 1439750,
            tax_amount: 259155,
            total: 1698905,
            currency_code: "INR",
            status: "sent",
            is_demo: true,
            terms: "Valid for 15 days from issue date. Khag Statestone interlocking panels.",
          },
        ]
      : []),
    ...(pElysian?.id
      ? [
          {
            quote_no: "QTE-DEMO-705",
            customer_id: elysian!.id,
            project_id: pElysian.id,
            issue_date: todayStr,
            subtotal: 620000,
            tax_amount: 111600,
            total: 731600,
            currency_code: "INR",
            status: "draft",
            is_demo: true,
            terms: "Standard architectural stone atelier craft & supply terms.",
          },
        ]
      : []),
  ];

  for (const q of quotesData) {
    await supabaseAdmin.from("quotes").upsert(q, { onConflict: "quote_no" });
  }

  const { data: dbQuotes } = await supabaseAdmin.from("quotes").select("id, quote_no, customer_id");
  const quotesList = (dbQuotes as QuoteLookup[] | null) ?? [];
  const q701 = quotesList.find((q) => q.quote_no === "QTE-DEMO-701");
  const q702 = quotesList.find((q) => q.quote_no === "QTE-DEMO-702");
  const q703 = quotesList.find((q) => q.quote_no === "QTE-DEMO-703");
  const q705 = quotesList.find((q) => q.quote_no === "QTE-DEMO-705");

  // 5. Sales Orders
  const ordersData = [
    ...(q701?.id
      ? [
          {
            order_no: "SO-DEMO-701",
            quote_id: q701.id,
            customer_id: auraStone.id,
            project_id: pAuraStone.id,
            total: 4550375,
            subtotal: 3856250,
            tax_amount: 694125,
            currency_code: "INR",
            status: "confirmed",
            is_demo: true,
          },
        ]
      : []),
    ...(q702?.id && pZenith?.id
      ? [
          {
            order_no: "SO-DEMO-702",
            quote_id: q702.id,
            customer_id: zenith!.id,
            project_id: pZenith.id,
            total: 493594,
            subtotal: 418300,
            tax_amount: 75294,
            currency_code: "INR",
            status: "completed",
            is_demo: true,
          },
        ]
      : []),
    ...(q703?.id && pObsidian?.id
      ? [
          {
            order_no: "SO-DEMO-703",
            quote_id: q703.id,
            customer_id: obsidian!.id,
            project_id: pObsidian.id,
            total: 1059640,
            subtotal: 898000,
            tax_amount: 161640,
            currency_code: "INR",
            status: "confirmed",
            is_demo: true,
          },
        ]
      : []),
  ];

  for (const o of ordersData) {
    await supabaseAdmin.from("sales_orders").upsert(o, { onConflict: "order_no" });
  }

  const { data: dbOrders } = await supabaseAdmin.from("sales_orders").select("id, order_no");
  const ordersList = (dbOrders as OrderLookup[] | null) ?? [];
  const so701 = ordersList.find((o) => o.order_no === "SO-DEMO-701");
  const so702 = ordersList.find((o) => o.order_no === "SO-DEMO-702");
  const so703 = ordersList.find((o) => o.order_no === "SO-DEMO-703");

  // 6. Delivery Challans & Progressive Dispatches
  const dispatchesData = [
    {
      dispatch_no: "DSP-DEMO-701",
      quote_id: q701?.id ?? null,
      sales_order_id: so701?.id ?? null,
      customer_id: auraStone.id,
      project_id: pAuraStone.id,
      dispatch_date: todayStr,
      status: "dispatched",
      is_demo: true,
      carrier: "Interstate Dedicated Trailer",
      vehicle_no: "KA-01-MJ-8821",
      driver_name: "Mohan Lal",
      driver_phone: "+91-9845012345",
      site_address: "AuraStone Prestige Sanctuary, Plot 14, Whitefield, Bengaluru",
      notes: "450 sqft Italian Statuario Marble Slabs 20mm + 25 bags high-bond polymer adhesive.",
    },
    ...(zenith?.id && pZenith?.id
      ? [
          {
            dispatch_no: "DSP-DEMO-702",
            quote_id: q702?.id ?? null,
            sales_order_id: so702?.id ?? null,
            customer_id: zenith.id,
            project_id: pZenith.id,
            dispatch_date: todayStr,
            status: "delivered",
            is_demo: true,
            carrier: "Air-Suspension Freight",
            vehicle_no: "MH-02-EE-3109",
            driver_name: "Gurpreet Singh",
            driver_phone: "+91-9820198765",
            site_address: "Zenith Seaface Penthouse, Tower B, Worli Seaface, Mumbai",
            notes:
              "Hand-Carved Sandstone Water Feature & Sculptures delivered in crated condition.",
          },
          {
            dispatch_no: "DSP-DEMO-704",
            quote_id: q702?.id ?? null,
            sales_order_id: so702?.id ?? null,
            customer_id: zenith.id,
            project_id: pZenith.id,
            dispatch_date: todayStr,
            status: "draft",
            is_demo: true,
            site_address: "Zenith Seaface Penthouse, Tower B, Worli Seaface, Mumbai",
            notes:
              "Work completion challan: Installation finished from our end, verification and feedback requested.",
          },
        ]
      : []),
    ...(obsidian?.id && pObsidian?.id
      ? [
          {
            dispatch_no: "DSP-DEMO-703",
            quote_id: q703?.id ?? null,
            sales_order_id: so703?.id ?? null,
            customer_id: obsidian.id,
            project_id: pObsidian.id,
            dispatch_date: todayStr,
            status: "draft",
            is_demo: true,
            site_address: "Obsidian High-Rise Tower, Corporate Road, Prahlad Nagar, Ahmedabad",
            notes:
              "718.4 sqft Rain Forest Green Natural Marble Panels packed at unit; vehicle allocation pending.",
          },
        ]
      : []),
    ...(elysian?.id && pElysian?.id
      ? [
          {
            dispatch_no: "DSP-DEMO-705",
            quote_id: q705?.id ?? null,
            customer_id: elysian.id,
            project_id: pElysian.id,
            dispatch_date: todayStr,
            status: "draft",
            is_demo: true,
            site_address: "Elysian Heritage Residence, Block 7, Chanakyapuri, New Delhi",
            notes:
              "Lot 1 dispatch: 420 sqft dispatched against 450 sqft quoted. Balance 30 sqft held for Lot 2.",
          },
        ]
      : []),
  ];

  for (const d of dispatchesData) {
    await supabaseAdmin.from("dispatches").upsert(d, { onConflict: "dispatch_no" });
  }

  // 7. Invoices (Mathematically Reconciled: balance_due = total - amount_paid)
  const invoicesData = [
    {
      invoice_no: "INV-DEMO-701",
      customer_id: auraStone.id,
      project_id: pAuraStone.id,
      quote_id: q701?.id ?? null,
      issue_date: todayStr,
      due_date: todayStr,
      subtotal: 3856250,
      total: 4550375,
      amount_paid: 2500000,
      balance_due: 2050375,
      currency_code: "INR",
      status: "partially_paid",
      is_demo: true,
      notes:
        "Tax Invoice against Delivery Challan DSP-DEMO-701. ₹25,00,000 received via NEFT advance.",
    },
    ...(zenith?.id && pZenith?.id
      ? [
          {
            invoice_no: "INV-DEMO-702",
            customer_id: zenith.id,
            project_id: pZenith.id,
            quote_id: q702?.id ?? null,
            issue_date: todayStr,
            due_date: todayStr,
            subtotal: 418300,
            total: 493594,
            amount_paid: 493594,
            balance_due: 0,
            currency_code: "INR",
            status: "paid",
            is_demo: true,
            notes:
              "100% full settlement received via RTGS. Work completion handover sign-off on DSP-DEMO-704.",
          },
        ]
      : []),
    ...(obsidian?.id && pObsidian?.id
      ? [
          {
            invoice_no: "INV-DEMO-703",
            customer_id: obsidian.id,
            project_id: pObsidian.id,
            quote_id: q703?.id ?? null,
            issue_date: thirtyFiveDaysAgo,
            due_date: thirtyFiveDaysAgo,
            subtotal: 898000,
            total: 1059640,
            amount_paid: 0,
            balance_due: 1059640,
            currency_code: "INR",
            status: "sent",
            is_demo: true,
            notes:
              "Progressive milestone invoice overdue >30 days. Material held at workshop pending clearance.",
          },
        ]
      : []),
  ];

  for (const inv of invoicesData) {
    await supabaseAdmin.from("invoices").upsert(inv, { onConflict: "invoice_no" });
  }

  // 8. Receipts (Payments Received from Hoax Clients)
  try {
    const receiptsData = [
      {
        receipt_no: "RCT-DEMO-701",
        customer_id: auraStone.id,
        amount: 2500000,
        payment_method: "bank_transfer",
        reference_no: "NEFT-AURASTONE-01",
        received_at: todayStr,
        allocated_amount: 2500000,
        unallocated_amount: 0,
        status: "confirmed",
        is_demo: true,
        remarks:
          "50%+ advance payment received from AuraStone Architectonics for Statuario marble atrium.",
      },
      ...(zenith?.id
        ? [
            {
              receipt_no: "RCT-DEMO-702",
              customer_id: zenith.id,
              amount: 493594,
              payment_method: "bank_transfer",
              reference_no: "RTGS-ZENITH-9921",
              received_at: todayStr,
              allocated_amount: 493594,
              unallocated_amount: 0,
              status: "confirmed",
              is_demo: true,
              remarks: "100% full settlement payment received from Zenith Living Spaces LLP.",
            },
          ]
        : []),
    ];

    for (const r of receiptsData) {
      await supabaseAdmin.from("receipts").upsert(r, { onConflict: "receipt_no" });
    }
  } catch (rctErr) {
    console.warn("[seedDemoOperationalEntries] Receipts seed note:", rctErr);
  }

  // 9. Operational Tasks for Super Admin Radar
  try {
    const { data: existingTasks } = await supabaseAdmin
      .from("tasks")
      .select("id, title")
      .ilike("title", "%DSP-DEMO%")
      .limit(1);

    if (!existingTasks || existingTasks.length === 0) {
      const nowIso = new Date().toISOString();
      const demoTasks = [
        {
          title: "Assign delivery tempo & trailer for Rain Forest panels DSP-DEMO-703",
          description:
            "Obsidian High-Rise Tower lot 1 packed at Ahmedabad unit; vehicle allocation pending.",
          priority: "high",
          status: "pending",
          due_at: nowIso,
          assigned_to: userId,
          is_demo: true,
        },
        {
          title:
            "Call Obsidian Facades accounts lead to resolve overdue invoice INV-DEMO-703 (₹10.59L)",
          description:
            "Payment overdue >30 days. Rohan Mehta assigned. Slabs held at factory pending clearance.",
          priority: "urgent",
          status: "pending",
          due_at: nowIso,
          assigned_to: userId,
          is_demo: true,
        },
        {
          title: "Send work completion verification challan DSP-DEMO-704 to Zenith Living Spaces",
          description:
            "Hand-carved sandstone water feature installation finished. Request client verification and feedback.",
          priority: "urgent",
          status: "pending",
          due_at: nowIso,
          assigned_to: userId,
          is_demo: true,
        },
        {
          title:
            "Follow up with Ar. Siddharth at AuraStone for remaining balance (₹20.50L) on INV-DEMO-701",
          description:
            "Material in transit on trailer KA-01-MJ-8821. Aarav Sharma managing handover.",
          priority: "medium",
          status: "pending",
          due_at: nowIso,
          assigned_to: userId,
          is_demo: true,
        },
        {
          title:
            "Follow up on stale quotation QTE-DEMO-704 for Celestial Heights Developers (₹16.98L)",
          description:
            "Sent 8 days ago. Follow up with Harshavardhan Rao to lock the contract before month-end.",
          priority: "high",
          status: "pending",
          due_at: nowIso,
          assigned_to: userId,
          is_demo: true,
        },
      ];

      for (const t of demoTasks) {
        await supabaseAdmin.from("tasks").insert(t);
      }
    }
  } catch (taskErr) {
    console.warn("[seedDemoOperationalEntries] Tasks seed note:", taskErr);
  }

  // 10. Operating Facility Liabilities
  try {
    const demoLiabilities = [
      {
        name: "Apex Logistics & Heavy Crane Fleet (Rental)",
        amount: 72000,
        due_day_of_month: 5,
        is_recurring: true,
        is_active: true,
        notes: "Monthly heavy transport and mobile crane rental for slab loading at unit.",
        sort_order: 10,
      },
      {
        name: "Metropolitan Industrial Power Grid — Unit 3",
        amount: 41800,
        due_day_of_month: 10,
        is_recurring: true,
        is_active: true,
        notes: "Heavy industrial power connection for CNC multi-blade gangsaws & waterjet pumps.",
        sort_order: 20,
      },
    ];

    for (const l of demoLiabilities) {
      await supabaseAdmin.from("liabilities").upsert(l, { onConflict: "name" });
    }
  } catch (liabErr) {
    console.warn("[seedDemoOperationalEntries] Liabilities seed note:", liabErr);
  }
}
