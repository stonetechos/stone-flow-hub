import { createServerFn } from "@tanstack/react-start";

export const DEMO_USER_EMAIL = "demo@stonetech.in";
export const DEMO_USER_PASSWORD = "StoneTechDemo2026!";

/**
 * Public server function to ensure the shared Demo Account exists,
 * is active, email-confirmed, has super_admin & admin roles, and is
 * populated with a complete, mathematically reconciled faux dataset across
 * every STOS module (isolated via `is_demo = true`).
 */
export const provisionDemoUserServerFn = createServerFn({ method: "POST" }).handler(
  async (): Promise<{
    email: string;
    password: string;
    migrationRequired?: boolean;
    seedWarnings?: string[];
  }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let seedResult: { migrationRequired?: boolean; seedWarnings?: string[] } = {};

    // Fast path: check existing Demo profile first to conserve Cloudflare Worker subrequest budget
    let userId: string | null = null;
    const { data: existingProfile } = await supabaseAdmin
      .from("profiles")
      .select("id, is_active, is_demo_mode")
      .eq("email", DEMO_USER_EMAIL)
      .maybeSingle();

    if (existingProfile?.id) {
      userId = existingProfile.id;
      if (!existingProfile.is_demo_mode || !existingProfile.is_active) {
        await supabaseAdmin
          .from("profiles")
          .update({ is_demo_mode: true, is_active: true, force_password_change: false })
          .eq("id", existingProfile.id);
      }
    } else {
      const { data: usersData } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
      const existing = usersData?.users?.find(
        (u) => u.email?.toLowerCase() === DEMO_USER_EMAIL.toLowerCase(),
      );

      if (existing) {
        userId = existing.id;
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

        await supabaseAdmin.from("user_roles").upsert(
          [
            { user_id: userId, role: "admin" },
            { user_id: userId, role: "super_admin" },
          ],
          { onConflict: "user_id,role" },
        );
      }
    }

    if (userId) {
      try {
        seedResult = await seedDemoOperationalEntries(supabaseAdmin, userId);
      } catch (seedErr) {
        console.warn("[provisionDemoUserServerFn] Demo operational seeding note:", seedErr);
      }
    }

    return {
      email: DEMO_USER_EMAIL,
      password: DEMO_USER_PASSWORD,
      ...seedResult,
    };
  },
);

type LookupRow = {
  id: string;
  is_demo?: boolean;
  customer_code?: string;
  name?: string;
  customer_id?: string;
  project_code?: string;
  product_code?: string;
  vendor_code?: string;
  quote_no?: string;
  so_no?: string;
  dispatch_no?: string;
  invoice_no?: string;
  receipt_no?: string;
  enquiry_no?: string;
  rfq_no?: string;
  po_no?: string;
  employee_code?: string;
  team_code?: string;
  installation_no?: string;
  total?: number;
};

async function seedDemoOperationalEntries(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabaseAdmin: any,
  userId: string,
): Promise<{ migrationRequired: boolean; seedWarnings: string[] }> {
  const seedWarnings: string[] = [];
  const trackErr = (step: string, err: { message?: string } | null | undefined) => {
    if (err?.message) {
      seedWarnings.push(`${step}: ${err.message}`);
    }
  };
  const daysAgoDate = (n: number) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const daysAgoIso = (n: number) => new Date(Date.now() - n * 86400000).toISOString();
  const todayStr = daysAgoDate(0);
  const twoDaysAgoStr = daysAgoDate(2);
  const sevenDaysAgoStr = daysAgoDate(7);
  const twentyFourDaysAgoStr = daysAgoDate(24);
  const thirtyFiveDaysAgoStr = daysAgoDate(35);

  // 1. Seed 6 Faux Customers (Monolith Stoneworks Demo Clients)
  const hoaxCustomers = [
    {
      customer_code: "CUST-DEMO-01",
      name: "AuraStone Architectonics Pvt Ltd",
      primary_email: "procurement@aurastone.example",
      primary_phone: "+91-9845012345",
      whatsapp: "+919845012345",
      gst_number: "29AABCA4412K1Z1",
      city: "Bengaluru",
      state: "Karnataka",
      country: "India",
      billing_address: "AuraStone Hub, Indiranagar 100ft Rd, Bengaluru 560038",
      site_address: "AuraStone Prestige Sanctuary, Plot 14, Whitefield, Bengaluru 560066",
      customer_type: "architect",
      is_active: true,
      is_demo: true,
      currency_code: "INR",
      external_ref: {
        company_name: "AuraStone Architectonics Pvt Ltd",
        contact_person: "Ar. Siddharth Varma",
        gstin: "29AABCA4412K1Z1",
      },
      workflow_state: {
        assigned_to: "aarav",
        assigned_salesperson: "Aarav Sharma",
        response_status: "order_placed",
      },
    },
    {
      customer_code: "CUST-DEMO-02",
      name: "Zenith Living Spaces LLP",
      primary_email: "studio@zenithspaces.example",
      primary_phone: "+91-9820012345",
      whatsapp: "+919820012345",
      gst_number: "27AAFCZ9102D1Z4",
      city: "Mumbai",
      state: "Maharashtra",
      country: "India",
      billing_address: "Zenith Atelier, Lower Parel, Mumbai 400013",
      site_address: "Zenith Seaface Penthouse, Tower B, Worli Seaface, Mumbai 400018",
      customer_type: "interior_designer",
      is_active: true,
      is_demo: true,
      currency_code: "INR",
      external_ref: {
        company_name: "Zenith Living Spaces LLP",
        contact_person: "Ar. Tanya Singhal",
        gstin: "27AAFCZ9102D1Z4",
      },
      workflow_state: {
        assigned_to: "kavita",
        assigned_salesperson: "Kavita Singhania",
        response_status: "order_completed",
      },
    },
    {
      customer_code: "CUST-DEMO-03",
      name: "Obsidian Facades & Estates",
      primary_email: "contracts@obsidianfacades.example",
      primary_phone: "+91-9879012345",
      whatsapp: "+919879012345",
      gst_number: "24AABCO6721M1Z8",
      city: "Ahmedabad",
      state: "Gujarat",
      country: "India",
      billing_address: "Obsidian House, C.G. Road, Ahmedabad 380009",
      site_address: "Obsidian High-Rise Tower, Corporate Road, Prahlad Nagar, Ahmedabad 380015",
      customer_type: "builder",
      is_active: true,
      is_demo: true,
      currency_code: "INR",
      external_ref: {
        company_name: "Obsidian Facades & Estates",
        contact_person: "Vikramaditya Shah",
        gstin: "24AABCO6721M1Z8",
      },
      workflow_state: {
        assigned_to: "rohan",
        assigned_salesperson: "Rohan Mehta",
        response_status: "payment_pending",
        payment_promised_date: twoDaysAgoStr,
      },
    },
    {
      customer_code: "CUST-DEMO-04",
      name: "Celestial Heights Developers",
      primary_email: "planning@celestialheights.example",
      primary_phone: "+91-9849012345",
      whatsapp: "+919849012345",
      gst_number: "36AABCC5541B1Z2",
      city: "Hyderabad",
      state: "Telangana",
      country: "India",
      billing_address: "Celestial Park, Jubilee Hills, Hyderabad 500033",
      site_address: "Celestial Central Atrium, Financial District, Gachibowli, Hyderabad 500032",
      customer_type: "builder",
      is_active: true,
      is_demo: true,
      currency_code: "INR",
      external_ref: {
        company_name: "Celestial Heights Developers",
        contact_person: "Harshavardhan Rao",
        gstin: "36AABCC5541B1Z2",
      },
      workflow_state: {
        assigned_to: "aarav",
        assigned_salesperson: "Aarav Sharma",
        response_status: "followup_pending",
      },
    },
    {
      customer_code: "CUST-DEMO-05",
      name: "Elysian Atelier & Interiors",
      primary_email: "projects@elysianatelier.example",
      primary_phone: "+91-9811012345",
      whatsapp: "+919811012345",
      gst_number: "07AABCE3390R1Z9",
      city: "New Delhi",
      state: "Delhi",
      country: "India",
      billing_address: "Elysian Studio, Defence Colony, New Delhi 110024",
      site_address: "Elysian Heritage Residence, Block 7, Chanakyapuri, New Delhi 110021",
      customer_type: "interior_designer",
      is_active: true,
      is_demo: true,
      currency_code: "INR",
      external_ref: {
        company_name: "Elysian Atelier & Interiors",
        contact_person: "Meera Kapoor",
        gstin: "07AABCE3390R1Z9",
      },
      workflow_state: {
        assigned_to: "kavita",
        assigned_salesperson: "Kavita Singhania",
        response_status: "active_responsive",
      },
    },
    {
      customer_code: "CUST-DEMO-06",
      name: "Veridian Resorts & Villas",
      primary_email: "projects@veridianvillas.example",
      primary_phone: "+91-9829012345",
      whatsapp: "+919829012345",
      gst_number: "08AABCV8812N1Z3",
      city: "Udaipur",
      state: "Rajasthan",
      country: "India",
      billing_address: "Veridian Hospitality House, Panchwati, Udaipur 313001",
      site_address: "Veridian Lakeside Retreat, Fateh Sagar Shore, Udaipur 313001",
      customer_type: "builder",
      is_active: true,
      is_demo: true,
      currency_code: "INR",
      external_ref: {
        company_name: "Veridian Resorts & Villas",
        contact_person: "Devraj Singhania",
        gstin: "08AABCV8812N1Z3",
      },
      workflow_state: {
        assigned_to: "rohan",
        assigned_salesperson: "Rohan Mehta",
        response_status: "awaiting_reply",
      },
    },
  ];

  const { data: dbCustomers, error: custErr } = await supabaseAdmin
    .from("customers")
    .upsert(hoaxCustomers, { onConflict: "customer_code" })
    .select("id, customer_code, name, is_demo");
  trackErr("customers", custErr);

  // 2. Seed Faux Core Products (exact columns matching schema & product_unit enum)
  const productsData = [
    {
      product_code: "PRD-DEMO-01",
      sku: "MS-STAT-20",
      name: "Italian Statuario Marble Slabs 20mm (Bookmatched)",
      description: "Polished luxury imported white marble with sharp distinctive grey veining",
      hsn_code: "68022190",
      gst_pct: 18,
      market_price_inr: 8500,
      last_selling_price_inr: 8500,
      last_purchase_price_inr: 4650,
      default_unit: "sqft",
      origin_country: "Italy",
      is_active: true,
      is_demo: true,
    },
    {
      product_code: "PRD-DEMO-02",
      sku: "MS-KHAG-20",
      name: "Natural Stone Interlocking Panels — Khag Statestone (Z Interlock)",
      description:
        "Textured natural stone compound wall cladding with precision Z-interlocking joint",
      hsn_code: "68029900",
      gst_pct: 18,
      market_price_inr: 1845,
      last_selling_price_inr: 1845,
      last_purchase_price_inr: 920,
      default_unit: "sqft",
      origin_country: "India",
      is_active: true,
      is_demo: true,
    },
    {
      product_code: "PRD-DEMO-03",
      sku: "MS-RFG-18",
      name: "Rain Forest Green Natural Marble Panels",
      description: "Serpentine deep green marble with tree-bark vein texture for exterior facade",
      hsn_code: "68022190",
      gst_pct: 18,
      market_price_inr: 1250,
      last_selling_price_inr: 1250,
      last_purchase_price_inr: 680,
      default_unit: "sqft",
      origin_country: "India",
      is_active: true,
      is_demo: true,
    },
    {
      product_code: "PRD-DEMO-04",
      sku: "MS-ADH-25",
      name: "High-Bond Polymer Modified Stone Adhesive — 25kg Bag",
      description: "Heavy-duty exterior stone cladding cementitious polymer adhesive",
      hsn_code: "38245090",
      gst_pct: 18,
      market_price_inr: 650,
      last_selling_price_inr: 650,
      last_purchase_price_inr: 410,
      default_unit: "piece",
      origin_country: "India",
      is_active: true,
      is_demo: true,
    },
    {
      product_code: "PRD-DEMO-05",
      sku: "MS-SLR-05",
      name: "Penetrating Oleophobic Stone Sealer & Impregnator (1L Can)",
      description: "Solvent-based oleophobic & hydrophobic natural stone surface protectant",
      hsn_code: "32089090",
      gst_pct: 18,
      market_price_inr: 2400,
      last_selling_price_inr: 2400,
      last_purchase_price_inr: 1550,
      default_unit: "piece",
      origin_country: "India",
      is_active: true,
      is_demo: true,
    },
    {
      product_code: "PRD-DEMO-06",
      sku: "MS-SND-WF",
      name: "Hand-Carved Dholpur Sandstone Water Feature & Relief",
      description: "Artisan hand-carved Dholpur sandstone tiered water fountain and relief panel",
      hsn_code: "68029900",
      gst_pct: 18,
      market_price_inr: 1490,
      last_selling_price_inr: 1490,
      last_purchase_price_inr: 780,
      default_unit: "sqft",
      origin_country: "India",
      is_active: true,
      is_demo: true,
    },
  ];

  const { data: dbProducts, error: prodErr } = await supabaseAdmin
    .from("products")
    .upsert(productsData, { onConflict: "product_code" })
    .select("id, product_code, name");
  trackErr("products", prodErr);

  // 3. Seed 3 Faux Supplying Vendors
  const vendorsData = [
    {
      vendor_code: "VND-DEMO-01",
      company_name: "Rajputana Quarry Guild Pvt Ltd",
      contact_person: "Mahendra Singh Rathore",
      email: "supply@rajputanaquarry.example",
      mobile_number: "+91-9414011223",
      whatsapp_number: "+919414011223",
      gst_number: "08AABCR1122L1Z7",
      city: "Kishangarh",
      state: "Rajasthan",
      country: "India",
      lead_time_days: 7,
      rating: 4.8,
      is_preferred: true,
      is_active: true,
      is_demo: true,
    },
    {
      vendor_code: "VND-DEMO-02",
      company_name: "Vindhya Sandstone & CNC Crafters",
      contact_person: "Suresh Agarwal",
      email: "orders@vindhyastone.example",
      mobile_number: "+91-9425122334",
      whatsapp_number: "+919425122334",
      gst_number: "23AABCV7788P1Z1",
      city: "Gwalior",
      state: "Madhya Pradesh",
      country: "India",
      lead_time_days: 10,
      rating: 4.6,
      is_preferred: true,
      is_active: true,
      is_demo: true,
    },
    {
      vendor_code: "VND-DEMO-03",
      company_name: "PolymerBond Construction Chemicals",
      contact_person: "Ketan Parekh",
      email: "dispatch@polymerbond.example",
      mobile_number: "+91-9825099887",
      whatsapp_number: "+919825099887",
      gst_number: "24AABCP4455K1Z6",
      city: "Vadodara",
      state: "Gujarat",
      country: "India",
      lead_time_days: 3,
      rating: 4.9,
      is_preferred: false,
      is_active: true,
      is_demo: true,
    },
  ];

  const { data: dbVendors, error: vndErr } = await supabaseAdmin
    .from("vendors")
    .upsert(vendorsData, { onConflict: "vendor_code" })
    .select("id, vendor_code, company_name");
  trackErr("vendors", vndErr);

  const customersList = (dbCustomers as LookupRow[] | null) ?? [];
  const productsList = (dbProducts as LookupRow[] | null) ?? [];
  const vendorsList = (dbVendors as LookupRow[] | null) ?? [];

  const auraStone = customersList.find((c) => c.customer_code === "CUST-DEMO-01");
  const zenith = customersList.find((c) => c.customer_code === "CUST-DEMO-02");
  const obsidian = customersList.find((c) => c.customer_code === "CUST-DEMO-03");
  const celestial = customersList.find((c) => c.customer_code === "CUST-DEMO-04");
  const elysian = customersList.find((c) => c.customer_code === "CUST-DEMO-05");
  const veridian = customersList.find((c) => c.customer_code === "CUST-DEMO-06");

  const pStatuario = productsList.find((p) => p.product_code === "PRD-DEMO-01");
  const pKhag = productsList.find((p) => p.product_code === "PRD-DEMO-02");
  const pRainForest = productsList.find((p) => p.product_code === "PRD-DEMO-03");
  const pAdhesive = productsList.find((p) => p.product_code === "PRD-DEMO-04");
  const pSealer = productsList.find((p) => p.product_code === "PRD-DEMO-05");
  const pSandstone = productsList.find((p) => p.product_code === "PRD-DEMO-06");

  const vRajputana = vendorsList.find((v) => v.vendor_code === "VND-DEMO-01");
  const vVindhya = vendorsList.find((v) => v.vendor_code === "VND-DEMO-02");

  if (!auraStone?.id) {
    return { migrationRequired: true, seedWarnings };
  }
  const migrationRequired = auraStone.is_demo !== true;

  // 4. Seed 6 Faux Projects with valid project_code, stage & Costing Diaries
  const demoProjects = [
    {
      project_code: "PRJ-DEMO-01",
      name: "AuraStone Prestige Sanctuary — Statuario Marble Grand Atrium",
      customer_id: auraStone.id,
      city: "Bengaluru",
      state: "Karnataka",
      stage: "dispatch",
      expected_value_inr: 4550375,
      area_sqft: 450,
      is_demo: true,
      workflow_state: {
        assigned_to: "aarav",
        assigned_salesperson: "Aarav Sharma",
        costing_diary: {
          purchase_cost: 2092500,
          jobwork_cost: 245000,
          transport_cost: 118000,
          adhesive_cost: 24500,
          labour_cost: 108000,
        },
      },
    },
    ...(zenith?.id
      ? [
          {
            project_code: "PRJ-DEMO-02",
            name: "Zenith Seaface Penthouse — Sandstone Relief & Sealer",
            customer_id: zenith.id,
            city: "Mumbai",
            state: "Maharashtra",
            stage: "completed",
            expected_value_inr: 493594,
            area_sqft: 280,
            is_demo: true,
            workflow_state: {
              assigned_to: "kavita",
              assigned_salesperson: "Kavita Singhania",
              costing_diary: {
                purchase_cost: 218000,
                jobwork_cost: 42000,
                transport_cost: 18500,
                adhesive_cost: 7500,
                sealer_cost: 15500,
                labour_cost: 24000,
              },
            },
          },
        ]
      : []),
    ...(obsidian?.id
      ? [
          {
            project_code: "PRJ-DEMO-03",
            name: "Obsidian High-Rise Tower — Rain Forest Facade",
            customer_id: obsidian.id,
            city: "Ahmedabad",
            state: "Gujarat",
            stage: "production",
            expected_value_inr: 1059640,
            area_sqft: 718,
            is_demo: true,
            workflow_state: {
              assigned_to: "rohan",
              assigned_salesperson: "Rohan Mehta",
              costing_diary: {
                purchase_cost: 488000,
                jobwork_cost: 96000,
                transport_cost: 32000,
                adhesive_cost: 22000,
                labour_cost: 58000,
              },
            },
          },
        ]
      : []),
    ...(celestial?.id
      ? [
          {
            project_code: "PRJ-DEMO-04",
            name: "Celestial Central Atrium — Khag Statestone Grand Portico",
            customer_id: celestial.id,
            city: "Hyderabad",
            state: "Telangana",
            stage: "customer_quotation_sent",
            expected_value_inr: 1698905,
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
            project_code: "PRJ-DEMO-05",
            name: "Elysian Heritage Residence — Heritage Courtyard",
            customer_id: elysian.id,
            city: "New Delhi",
            state: "Delhi",
            stage: "negotiation",
            expected_value_inr: 731600,
            area_sqft: 420,
            is_demo: true,
            workflow_state: {
              assigned_to: "kavita",
              assigned_salesperson: "Kavita Singhania",
            },
          },
        ]
      : []),
    ...(veridian?.id
      ? [
          {
            project_code: "PRJ-DEMO-06",
            name: "Veridian Lakeside Retreat — Villa Cladding Package",
            customer_id: veridian.id,
            city: "Udaipur",
            state: "Rajasthan",
            stage: "site_visit_completed",
            expected_value_inr: 1280000,
            area_sqft: 640,
            is_demo: true,
            workflow_state: {
              assigned_to: "rohan",
              assigned_salesperson: "Rohan Mehta",
            },
          },
        ]
      : []),
  ];

  const { data: dbProjects, error: prjErr } = await supabaseAdmin
    .from("projects")
    .upsert(demoProjects, { onConflict: "project_code" })
    .select("id, project_code, customer_id");
  trackErr("projects", prjErr);
  const projectsList = (dbProjects as LookupRow[] | null) ?? [];
  const pAuraStone = projectsList.find((p) => p.project_code === "PRJ-DEMO-01");
  const pZenith = projectsList.find((p) => p.project_code === "PRJ-DEMO-02");
  const pObsidian = projectsList.find((p) => p.project_code === "PRJ-DEMO-03");
  const pCelestial = projectsList.find((p) => p.project_code === "PRJ-DEMO-04");
  const pElysian = projectsList.find((p) => p.project_code === "PRJ-DEMO-05");
  const pVeridian = projectsList.find((p) => p.project_code === "PRJ-DEMO-06");

  if (!pAuraStone?.id) {
    return { migrationRequired: migrationRequired || seedWarnings.length > 0, seedWarnings };
  }

  // 5. Seed Enquiries & Enquiry Items (Website CRM Leads & Pipeline)
  const enquiriesData = [
    {
      enquiry_no: "ENQ-DEMO-701",
      customer_id: auraStone.id,
      project_id: pAuraStone.id,
      stage: "customer_approved",
      priority: "high",
      source: "architect_referral",
      budget_inr: 4600000,
      requirement:
        "450 sqft Bookmatched Italian Statuario Slabs 20mm + high-bond adhesive for atrium",
      is_demo: true,
      workflow_state: { assigned_to: "aarav", assigned_salesperson: "Aarav Sharma" },
    },
    ...(zenith && pZenith
      ? [
          {
            enquiry_no: "ENQ-DEMO-702",
            customer_id: zenith.id,
            project_id: pZenith.id,
            stage: "completed",
            priority: "normal",
            source: "website",
            budget_inr: 500000,
            requirement: "280 sqft Hand-carved Dholpur Sandstone relief + penetrating sealer",
            is_demo: true,
            workflow_state: { assigned_to: "kavita", assigned_salesperson: "Kavita Singhania" },
          },
        ]
      : []),
    ...(obsidian && pObsidian
      ? [
          {
            enquiry_no: "ENQ-DEMO-703",
            customer_id: obsidian.id,
            project_id: pObsidian.id,
            stage: "production",
            priority: "urgent",
            source: "direct_visit",
            budget_inr: 1100000,
            requirement: "718 sqft Rain Forest Green Marble cladding panels for facade tower",
            is_demo: true,
            workflow_state: { assigned_to: "rohan", assigned_salesperson: "Rohan Mehta" },
          },
        ]
      : []),
    ...(celestial && pCelestial
      ? [
          {
            enquiry_no: "ENQ-DEMO-704",
            customer_id: celestial.id,
            project_id: pCelestial.id,
            stage: "customer_quotation_sent",
            priority: "high",
            source: "website",
            budget_inr: 1700000,
            requirement: "780 sqft Khag Statestone Z-interlock facade panels for central portico",
            is_demo: true,
            workflow_state: { assigned_to: "aarav", assigned_salesperson: "Aarav Sharma" },
          },
        ]
      : []),
    ...(veridian && pVeridian
      ? [
          {
            enquiry_no: "ENQ-DEMO-706",
            customer_id: veridian.id,
            project_id: pVeridian.id,
            stage: "new_lead",
            priority: "urgent",
            source: "website",
            budget_inr: 1280000,
            required_delivery_date: daysAgoDate(-18),
            requirement: "640 sqft Rain Forest & Dholpur Exterior Villa Elevation package",
            is_demo: true,
            external_ref: {
              client_name: "Devraj Singhania",
              client_city: "Udaipur",
              client_whatsapp: "+919829012345",
              selected_products: ["Rain Forest Green Natural Marble Panels", "Dholpur Sandstone"],
              submitted_via: "website_estimator",
            },
            workflow_state: { assigned_to: "rohan", assigned_salesperson: "Rohan Mehta" },
          },
        ]
      : []),
  ];

  const { data: dbEnquiries, error: enqErr } = await supabaseAdmin
    .from("enquiries")
    .upsert(enquiriesData, { onConflict: "enquiry_no" })
    .select("id, enquiry_no");
  trackErr("enquiries", enqErr);
  const enquiriesList = (dbEnquiries as LookupRow[] | null) ?? [];
  const e704 = enquiriesList.find((e) => e.enquiry_no === "ENQ-DEMO-704");
  const e706 = enquiriesList.find((e) => e.enquiry_no === "ENQ-DEMO-706");

  // 6. Seed Follow-ups (Today + Overdue so Reminders & Pipeline insights compute natively)
  try {
    const { data: existingFu } = await supabaseAdmin
      .from("followups")
      .select("id")
      .eq("is_demo", true)
      .limit(1);
    if (!existingFu || existingFu.length === 0) {
      const followupsData = [
        ...(e704
          ? [
              {
                enquiry_id: e704.id,
                project_id: pCelestial?.id ?? null,
                channel: "call",
                status: "pending",
                scheduled_at: daysAgoIso(2), // Overdue 2 days
                notes:
                  "Confirm final architectural mock-up review on QTE-DEMO-704 with Harshavardhan Rao.",
                is_demo: true,
              },
            ]
          : []),
        ...(e706
          ? [
              {
                enquiry_id: e706.id,
                project_id: pVeridian?.id ?? null,
                channel: "whatsapp",
                status: "pending",
                scheduled_at: daysAgoIso(0), // Scheduled today
                notes: "Share physical sample dispatch tracking for Veridian Resorts Udaipur.",
                is_demo: true,
              },
            ]
          : []),
      ];
      if (followupsData.length > 0) {
        await supabaseAdmin.from("followups").insert(followupsData);
      }
    }
  } catch (fuErr) {
    console.warn("[seedDemoOperationalEntries] Followups note:", fuErr);
  }

  // 7. Seed 5 Faux Quotations (Mathematically Reconciled: total = subtotal + 18% GST)
  // NOTE: QTE-DEMO-704 is dated 24 days ago so Stale Quote (>21d) Insight Engine triggers organically!
  const quotesData = [
    {
      quote_no: "QTE-DEMO-701",
      customer_id: auraStone.id,
      project_id: pAuraStone.id,
      issue_date: sevenDaysAgoStr,
      valid_until: daysAgoDate(-23),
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
            issue_date: twentyFourDaysAgoStr,
            valid_until: daysAgoDate(-6),
            subtotal: 418300,
            tax_amount: 75294,
            total: 493594,
            currency_code: "INR",
            status: "converted",
            is_demo: true,
            terms:
              "100% advance settlement prior to bespoke dispatch and on-site hand-carved assembly.",
          },
        ]
      : []),
    ...(pObsidian?.id
      ? [
          {
            quote_no: "QTE-DEMO-703",
            customer_id: obsidian!.id,
            project_id: pObsidian.id,
            issue_date: thirtyFiveDaysAgoStr,
            valid_until: daysAgoDate(5),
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
            issue_date: twentyFourDaysAgoStr, // >21d stale so Executive Radar flags it authentically
            valid_until: daysAgoDate(-6),
            subtotal: 1522550,
            tax_amount: 274059,
            total: 1796609,
            currency_code: "INR",
            status: "sent",
            is_demo: true,
            notes:
              "Calculation Showcase (Area >= 50 sqft): 780 sqft Khag Statestone (₹14,39,100) + Installation Labour 780 × ₹80/sqft (₹62,400) + Adhesive 25 bags @ 32 sqft/bag (₹16,250) + Sealer 2 cans (₹4,800) + 18% GST.",
            terms:
              "Valid for 30 days from issue date. Above 50 sq.ft, installation labour bills at ₹80/sq.ft.",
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
            valid_until: daysAgoDate(-30),
            subtotal: 71250,
            tax_amount: 12825,
            total: 82000,
            currency_code: "INR",
            status: "draft",
            is_demo: true,
            workflow_state: {
              discount_amount: 2075,
            },
            notes:
              "Small-Area Lumpsum Calculation (< 50 sqft): Wall area 36 sqft → Installation Labour applies ₹4,000 minimum lumpsum (instead of 36 × ₹80 = ₹2,880). Subtotal ₹71,250 + 18% GST ₹12,825 = ₹84,075 - ₹2,075 Lumpsum Discount = ₹82,000 Net Total.",
            terms:
              "Minimum lumpsum installation ₹4,000 applies for projects below 50 sq.ft. Negotiated discount ₹2,075 applied.",
          },
        ]
      : []),
  ];

  const { data: dbQuotes, error: quoteErr } = await supabaseAdmin
    .from("quotes")
    .upsert(quotesData, { onConflict: "quote_no" })
    .select("id, quote_no, customer_id");
  trackErr("quotes", quoteErr);
  const quotesList = (dbQuotes as LookupRow[] | null) ?? [];
  const q701 = quotesList.find((q) => q.quote_no === "QTE-DEMO-701");
  const q702 = quotesList.find((q) => q.quote_no === "QTE-DEMO-702");
  const q703 = quotesList.find((q) => q.quote_no === "QTE-DEMO-703");
  const q704 = quotesList.find((q) => q.quote_no === "QTE-DEMO-704");
  const q705 = quotesList.find((q) => q.quote_no === "QTE-DEMO-705");

  // Seed quote_items across all demo quotes in at most 2 subrequests
  const quoteIds = [q701?.id, q702?.id, q703?.id, q704?.id, q705?.id].filter(Boolean) as string[];
  if (quoteIds.length > 0) {
    const { data: existingQItems } = await supabaseAdmin
      .from("quote_items")
      .select("quote_id")
      .in("quote_id", quoteIds);
    const coveredQuotes = new Set(
      ((existingQItems as Array<{ quote_id: string }> | null) ?? []).map((r) => r.quote_id),
    );
    const quoteItemBatches: Array<{
      quoteId: string | undefined;
      items: Array<{
        product_id?: string;
        description: string;
        hsn_sac: string;
        quantity: number;
        unit: string;
        unit_price: number;
        tax_pct: number;
        line_total: number;
        sort_order: number;
      }>;
    }> = [
      {
        quoteId: q701?.id,
        items: [
          {
            product_id: pStatuario?.id,
            description: "Italian Statuario Marble Slabs 20mm (Bookmatched)",
            hsn_sac: "68022190",
            quantity: 450,
            unit: "sqft",
            unit_price: 8500,
            tax_pct: 18,
            line_total: 3825000,
            sort_order: 1,
          },
          {
            product_id: pAdhesive?.id,
            description: "High-Bond Polymer Modified Stone Adhesive — 25kg Bag",
            hsn_sac: "38245090",
            quantity: 25,
            unit: "bag",
            unit_price: 650,
            tax_pct: 18,
            line_total: 16250,
            sort_order: 2,
          },
          {
            description: "CNC Bookmatch Dry-Lay Calibration & Framing",
            hsn_sac: "9954",
            quantity: 1,
            unit: "lumpsum",
            unit_price: 15000,
            tax_pct: 18,
            line_total: 15000,
            sort_order: 3,
          },
        ],
      },
      {
        quoteId: q702?.id,
        items: [
          {
            product_id: pSandstone?.id,
            description: "Hand-Carved Dholpur Sandstone Water Feature & Relief",
            hsn_sac: "68029900",
            quantity: 270,
            unit: "sqft",
            unit_price: 1490,
            tax_pct: 18,
            line_total: 402300,
            sort_order: 1,
          },
          {
            product_id: pSealer?.id,
            description: "Penetrating Oleophobic Stone Sealer & Impregnator",
            hsn_sac: "32089090",
            quantity: 5,
            unit: "can",
            unit_price: 3200,
            tax_pct: 18,
            line_total: 16000,
            sort_order: 2,
          },
        ],
      },
      {
        quoteId: q703?.id,
        items: [
          {
            product_id: pRainForest?.id,
            description: "Rain Forest Green Natural Marble Panels",
            hsn_sac: "68022190",
            quantity: 718.4,
            unit: "sqft",
            unit_price: 1250,
            tax_pct: 18,
            line_total: 898000,
            sort_order: 1,
          },
        ],
      },
      {
        quoteId: q704?.id,
        items: [
          {
            product_id: pKhag?.id,
            description: "Natural Stone Interlocking Panels — Khag Statestone (Z Interlock)",
            hsn_sac: "68029900",
            quantity: 780,
            unit: "sqft",
            unit_price: 1845,
            tax_pct: 18,
            line_total: 1439100,
            sort_order: 1,
          },
          {
            description: "Installation Labour (Area >= 50 sqft: 780 sqft × ₹80/sqft)",
            hsn_sac: "9954",
            quantity: 780,
            unit: "sqft",
            unit_price: 80,
            tax_pct: 18,
            line_total: 62400,
            sort_order: 2,
          },
          {
            product_id: pAdhesive?.id,
            description:
              "High-Bond Polymer Modified Stone Adhesive (⌈780 ÷ 32 sqft/bag⌉ = 25 bags)",
            hsn_sac: "38245090",
            quantity: 25,
            unit: "bag",
            unit_price: 650,
            tax_pct: 18,
            line_total: 16250,
            sort_order: 3,
          },
          {
            product_id: pSealer?.id,
            description: "Penetrating Oleophobic Stone Sealer (⌈780 ÷ 550 sqft/can⌉ = 2 cans)",
            hsn_sac: "32089090",
            quantity: 2,
            unit: "can",
            unit_price: 2400,
            tax_pct: 18,
            line_total: 4800,
            sort_order: 4,
          },
        ],
      },
      {
        quoteId: q705?.id,
        items: [
          {
            product_id: pSandstone?.id,
            description: "Hand-Carved Dholpur Sandstone Feature Wall Panels (36 sqft < 50 sqft)",
            hsn_sac: "68029900",
            quantity: 36,
            unit: "sqft",
            unit_price: 1850,
            tax_pct: 18,
            line_total: 66600,
            sort_order: 1,
          },
          {
            description:
              "Installation Labour — Minimum Lumpsum (< 50 sqft policy: ₹4,000 fixed vs 36 × ₹80)",
            hsn_sac: "9954",
            quantity: 1,
            unit: "lumpsum",
            unit_price: 4000,
            tax_pct: 18,
            line_total: 4000,
            sort_order: 2,
          },
          {
            product_id: pAdhesive?.id,
            description: "High-Bond Polymer Modified Stone Adhesive (1 bag minimum)",
            hsn_sac: "38245090",
            quantity: 1,
            unit: "bag",
            unit_price: 650,
            tax_pct: 18,
            line_total: 650,
            sort_order: 3,
          },
        ],
      },
    ];
    const itemsToInsert = quoteItemBatches.flatMap((b) =>
      b.quoteId && !coveredQuotes.has(b.quoteId)
        ? b.items.map((it) => ({
            quote_id: b.quoteId!,
            product_id: it.product_id ?? null,
            description: it.description,
            hsn_sac: it.hsn_sac,
            quantity: it.quantity,
            unit: it.unit,
            unit_price: it.unit_price,
            tax_pct: it.tax_pct,
            cgst_amount: Math.round((it.line_total * it.tax_pct) / 200),
            sgst_amount: Math.round((it.line_total * it.tax_pct) / 200),
            igst_amount: 0,
            line_total: it.line_total,
            sort_order: it.sort_order,
            is_demo: true,
          }))
        : [],
    );
    if (itemsToInsert.length > 0) {
      const { error: qiErr } = await supabaseAdmin.from("quote_items").insert(itemsToInsert);
      trackErr("quote_items", qiErr);
    }
  }

  // 8. Seed 3 Faux Sales Orders (exact `so_no` column and valid `sales_order_status` enums)
  const ordersData = [
    ...(q701?.id
      ? [
          {
            so_no: "SO-DEMO-701",
            quote_id: q701.id,
            customer_id: auraStone.id,
            project_id: pAuraStone.id,
            order_date: sevenDaysAgoStr,
            delivery_date: daysAgoDate(-5),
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
            so_no: "SO-DEMO-702",
            quote_id: q702.id,
            customer_id: zenith!.id,
            project_id: pZenith.id,
            order_date: twentyFourDaysAgoStr,
            delivery_date: sevenDaysAgoStr,
            total: 493594,
            subtotal: 418300,
            tax_amount: 75294,
            currency_code: "INR",
            status: "delivered",
            is_demo: true,
          },
        ]
      : []),
    ...(q703?.id && pObsidian?.id
      ? [
          {
            so_no: "SO-DEMO-703",
            quote_id: q703.id,
            customer_id: obsidian!.id,
            project_id: pObsidian.id,
            order_date: thirtyFiveDaysAgoStr,
            delivery_date: daysAgoDate(-3),
            total: 1059640,
            subtotal: 898000,
            tax_amount: 161640,
            currency_code: "INR",
            status: "in_production",
            is_demo: true,
          },
        ]
      : []),
  ];

  const { data: dbOrders, error: soErr } = await supabaseAdmin
    .from("sales_orders")
    .upsert(ordersData, { onConflict: "so_no" })
    .select("id, so_no");
  trackErr("sales_orders", soErr);
  const ordersList = (dbOrders as LookupRow[] | null) ?? [];
  const so701 = ordersList.find((o) => o.so_no === "SO-DEMO-701");
  const so702 = ordersList.find((o) => o.so_no === "SO-DEMO-702");
  const so703 = ordersList.find((o) => o.so_no === "SO-DEMO-703");

  // Seed sales_order_items in at most 2 subrequests
  const orderIds = [so701?.id, so702?.id, so703?.id].filter(Boolean) as string[];
  if (orderIds.length > 0) {
    const { data: existingSoItems } = await supabaseAdmin
      .from("sales_order_items")
      .select("sales_order_id")
      .in("sales_order_id", orderIds);
    const coveredOrders = new Set(
      ((existingSoItems as Array<{ sales_order_id: string }> | null) ?? []).map(
        (r) => r.sales_order_id,
      ),
    );
    const orderItemBatches = [
      {
        orderId: so701?.id,
        items: [
          {
            product_id: pStatuario?.id,
            product_name: "Italian Statuario Marble Slabs 20mm",
            description: "Italian Statuario Marble Slabs 20mm (Bookmatched)",
            hsn_sac: "68022190",
            quantity: 450,
            unit: "sqft",
            unit_price: 8500,
            tax_pct: 18,
            line_total: 3825000,
            sort_order: 1,
          },
        ],
      },
      {
        orderId: so702?.id,
        items: [
          {
            product_id: pSandstone?.id,
            product_name: "Hand-Carved Dholpur Sandstone",
            description: "Hand-Carved Dholpur Sandstone Water Feature & Relief",
            hsn_sac: "68029900",
            quantity: 270,
            unit: "sqft",
            unit_price: 1490,
            tax_pct: 18,
            line_total: 402300,
            sort_order: 1,
          },
        ],
      },
      {
        orderId: so703?.id,
        items: [
          {
            product_id: pRainForest?.id,
            product_name: "Rain Forest Green Natural Marble Panels",
            description: "Rain Forest Green Natural Marble Panels",
            hsn_sac: "68022190",
            quantity: 718.4,
            unit: "sqft",
            unit_price: 1250,
            tax_pct: 18,
            line_total: 898000,
            sort_order: 1,
          },
        ],
      },
    ];
    const soItemsToInsert = orderItemBatches.flatMap((b) =>
      b.orderId && !coveredOrders.has(b.orderId)
        ? b.items.map((it) => ({
            sales_order_id: b.orderId!,
            product_id: it.product_id ?? null,
            product_name: it.product_name,
            description: it.description,
            hsn_sac: it.hsn_sac,
            quantity: it.quantity,
            unit: it.unit,
            unit_price: it.unit_price,
            discount_pct: 0,
            tax_pct: it.tax_pct,
            tax_amount: Math.round((it.line_total * it.tax_pct) / 100),
            line_total: it.line_total,
            sort_order: it.sort_order,
            is_demo: true,
          }))
        : [],
    );
    if (soItemsToInsert.length > 0) {
      await supabaseAdmin.from("sales_order_items").insert(soItemsToInsert);
    }
  }

  // 9. Seed Inventory, RFQs, Purchase Orders, Purchase Invoices & Vendor Payments
  try {
    const invStockData = [
      {
        stock_code: "STK-DEMO-01",
        product_id: pStatuario?.id ?? null,
        location: "Bodakdev Central Yard — Bay A1",
        block_no: "BLK-ST-88",
        lot_no: "LOT-2026-14",
        slab_no: "SLB-01..18",
        quantity_on_hand: 620,
        reorder_level: 150,
        unit: "sqft",
        size_length_mm: 2950,
        size_width_mm: 1850,
        thickness_mm: 20,
        origin_country: "Italy",
        arrival_date: twentyFourDaysAgoStr,
        is_demo: true,
      },
      {
        stock_code: "STK-DEMO-02",
        product_id: pRainForest?.id ?? null,
        location: "Bodakdev Central Yard — Bay B3",
        block_no: "BLK-RF-42",
        lot_no: "LOT-2026-29",
        slab_no: "SLB-01..24",
        quantity_on_hand: 940,
        reorder_level: 250,
        unit: "sqft",
        size_length_mm: 1800,
        size_width_mm: 900,
        thickness_mm: 18,
        origin_country: "India",
        arrival_date: sevenDaysAgoStr,
        is_demo: true,
      },
      {
        stock_code: "STK-DEMO-03",
        product_id: pKhag?.id ?? null,
        location: "Unit 3 CNC Workshop — Rack C2",
        block_no: "BLK-KH-19",
        lot_no: "LOT-2026-31",
        quantity_on_hand: 510,
        reorder_level: 200,
        unit: "sqft",
        thickness_mm: 20,
        origin_country: "India",
        arrival_date: sevenDaysAgoStr,
        is_demo: true,
      },
      {
        stock_code: "STK-DEMO-04",
        product_id: pAdhesive?.id ?? null,
        location: "Consumables Store — Pallet 4",
        lot_no: "PB-2026-11",
        quantity_on_hand: 180,
        reorder_level: 60,
        unit: "piece",
        origin_country: "India",
        arrival_date: todayStr,
        is_demo: true,
      },
    ];
    await supabaseAdmin.from("inventory_items").upsert(invStockData, { onConflict: "stock_code" });

    if (e704 && pCelestial) {
      await supabaseAdmin.from("rfqs").upsert(
        {
          rfq_no: "RFQ-DEMO-701",
          enquiry_id: e704.id,
          project_id: pCelestial.id,
          due_date: daysAgoDate(-5),
          status: "sent",
          currency_code: "INR",
          notes: "Quarry rate confirmation for 780 sqft Khag Statestone Z-interlock panels.",
          is_demo: true,
        },
        { onConflict: "rfq_no" },
      );
    }

    const posData = [
      ...(vRajputana?.id && pAuraStone.id
        ? [
            {
              po_no: "PO-DEMO-701",
              vendor_id: vRajputana.id,
              project_id: pAuraStone.id,
              customer_id: auraStone.id,
              order_date: twentyFourDaysAgoStr,
              expected_date: sevenDaysAgoStr,
              status: "received",
              currency_code: "INR",
              notes: "Raw Statuario blocks procured for AuraStone Prestige Sanctuary.",
              is_demo: true,
            },
          ]
        : []),
      ...(vVindhya?.id && pObsidian?.id
        ? [
            {
              po_no: "PO-DEMO-702",
              vendor_id: vVindhya.id,
              project_id: pObsidian.id,
              customer_id: obsidian?.id ?? null,
              order_date: sevenDaysAgoStr,
              expected_date: daysAgoDate(-4),
              status: "sent",
              currency_code: "INR",
              notes: "CNC edging & calibration batch for Obsidian Facades lot 1.",
              is_demo: true,
            },
          ]
        : []),
    ];
    if (posData.length > 0) {
      await supabaseAdmin.from("purchase_orders").upsert(posData, { onConflict: "po_no" });
    }
  } catch (procErr) {
    console.warn("[seedDemoOperationalEntries] Procurement seed note:", procErr);
  }

  // 10. Seed Delivery Challans (using valid `dispatch_status`: planned | in_transit | delivered | cancelled)
  const dispatchesData = [
    {
      dispatch_no: "DSP-DEMO-701",
      sales_order_id: so701?.id ?? null,
      customer_id: auraStone.id,
      project_id: pAuraStone.id,
      dispatch_date: todayStr,
      status: "in_transit",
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
            sales_order_id: so702?.id ?? null,
            customer_id: zenith.id,
            project_id: pZenith.id,
            dispatch_date: sevenDaysAgoStr,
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
            sales_order_id: so702?.id ?? null,
            customer_id: zenith.id,
            project_id: pZenith.id,
            dispatch_date: todayStr,
            status: "delivered",
            is_demo: true,
            site_address: "Zenith Seaface Penthouse, Tower B, Worli Seaface, Mumbai",
            notes:
              "Work completion challan: Installation finished, verification and feedback completed.",
          },
        ]
      : []),
    ...(obsidian?.id && pObsidian?.id
      ? [
          {
            dispatch_no: "DSP-DEMO-703",
            sales_order_id: so703?.id ?? null,
            customer_id: obsidian.id,
            project_id: pObsidian.id,
            dispatch_date: todayStr,
            status: "planned",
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
            customer_id: elysian.id,
            project_id: pElysian.id,
            dispatch_date: todayStr,
            status: "planned",
            is_demo: true,
            site_address: "Elysian Heritage Residence, Block 7, Chanakyapuri, New Delhi",
            notes: "Lot 1 dispatch: 36 sqft accent panels scheduled against QTE-DEMO-705.",
          },
        ]
      : []),
  ];

  const { error: dspErr } = await supabaseAdmin
    .from("dispatches")
    .upsert(dispatchesData, { onConflict: "dispatch_no" });
  trackErr("dispatches", dspErr);

  // 11. Seed Faux Invoices + Invoice Items + Receipts + Receipt Allocations + Payments
  // Math reconciliation:
  //   INV-DEMO-701: ₹45,50,375 total | ₹25,00,000 paid via RCT-DEMO-701 | ₹20,50,375 balance_due
  //   INV-DEMO-702: ₹4,93,594  total | ₹4,93,594  paid via RCT-DEMO-702 | ₹0 balance_due
  //   INV-DEMO-703: ₹10,59,640 total | ₹0 paid (overdue 35d)           | ₹10,59,640 balance_due
  const invoicesData = [
    {
      invoice_no: "INV-DEMO-701",
      customer_id: auraStone.id,
      project_id: pAuraStone.id,
      quote_id: q701?.id ?? null,
      issue_date: sevenDaysAgoStr,
      due_date: daysAgoDate(-8),
      subtotal: 3856250,
      tax_amount: 694125,
      total: 4550375,
      amount_paid: 2500000,
      balance_due: 2050375,
      currency_code: "INR",
      status: "partially_paid",
      is_demo: true,
      notes: "Tax Invoice against DSP-DEMO-701. ₹25,00,000 received via NEFT advance.",
    },
    ...(zenith?.id && pZenith?.id
      ? [
          {
            invoice_no: "INV-DEMO-702",
            customer_id: zenith.id,
            project_id: pZenith.id,
            quote_id: q702?.id ?? null,
            issue_date: twentyFourDaysAgoStr,
            due_date: sevenDaysAgoStr,
            subtotal: 418300,
            tax_amount: 75294,
            total: 493594,
            amount_paid: 493594,
            balance_due: 0,
            currency_code: "INR",
            status: "paid",
            is_demo: true,
            notes: "100% full settlement received via RTGS. Work completion sign-off complete.",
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
            issue_date: thirtyFiveDaysAgoStr,
            due_date: thirtyFiveDaysAgoStr,
            subtotal: 898000,
            tax_amount: 161640,
            total: 1059640,
            amount_paid: 0,
            balance_due: 1059640,
            currency_code: "INR",
            status: "overdue",
            is_demo: true,
            notes: "Progressive milestone invoice overdue 35 days. Slabs held pending clearance.",
          },
        ]
      : []),
  ];

  const { data: dbInvoices, error: invErr } = await supabaseAdmin
    .from("invoices")
    .upsert(invoicesData, { onConflict: "invoice_no" })
    .select("id, invoice_no, total");
  trackErr("invoices", invErr);
  const invoicesList = (dbInvoices as LookupRow[] | null) ?? [];
  const inv701 = invoicesList.find((i) => i.invoice_no === "INV-DEMO-701");
  const inv702 = invoicesList.find((i) => i.invoice_no === "INV-DEMO-702");
  const inv703 = invoicesList.find((i) => i.invoice_no === "INV-DEMO-703");

  // Seed invoice_items across all invoices in at most 2 subrequests
  const invIds = [inv701?.id, inv702?.id, inv703?.id].filter(Boolean) as string[];
  if (invIds.length > 0) {
    const { data: existingInvItems } = await supabaseAdmin
      .from("invoice_items")
      .select("invoice_id")
      .in("invoice_id", invIds);
    const coveredInvoices = new Set(
      ((existingInvItems as Array<{ invoice_id: string }> | null) ?? []).map((r) => r.invoice_id),
    );
    const invItemBatches = [
      {
        invoiceId: inv701?.id,
        items: [
          {
            product_id: pStatuario?.id,
            description: "Italian Statuario Marble Slabs 20mm (Bookmatched)",
            hsn_sac: "68022190",
            quantity: 450,
            unit: "sqft",
            unit_price: 8500,
            tax_pct: 18,
            line_total: 3825000,
            sort_order: 1,
          },
          {
            product_id: pAdhesive?.id,
            description: "High-Bond Polymer Modified Stone Adhesive — 25kg Bag",
            hsn_sac: "38245090",
            quantity: 25,
            unit: "bag",
            unit_price: 650,
            tax_pct: 18,
            line_total: 16250,
            sort_order: 2,
          },
          {
            description: "CNC Bookmatch Dry-Lay Calibration & Framing",
            hsn_sac: "9954",
            quantity: 1,
            unit: "lumpsum",
            unit_price: 15000,
            tax_pct: 18,
            line_total: 15000,
            sort_order: 3,
          },
        ],
      },
      {
        invoiceId: inv702?.id,
        items: [
          {
            product_id: pSandstone?.id,
            description: "Hand-Carved Dholpur Sandstone Water Feature & Relief",
            hsn_sac: "68029900",
            quantity: 270,
            unit: "sqft",
            unit_price: 1490,
            tax_pct: 18,
            line_total: 402300,
            sort_order: 1,
          },
          {
            product_id: pSealer?.id,
            description: "Penetrating Oleophobic Stone Sealer & Impregnator",
            hsn_sac: "32089090",
            quantity: 5,
            unit: "can",
            unit_price: 3200,
            tax_pct: 18,
            line_total: 16000,
            sort_order: 2,
          },
        ],
      },
      {
        invoiceId: inv703?.id,
        items: [
          {
            product_id: pRainForest?.id,
            description: "Rain Forest Green Natural Marble Panels",
            hsn_sac: "68022190",
            quantity: 718.4,
            unit: "sqft",
            unit_price: 1250,
            tax_pct: 18,
            line_total: 898000,
            sort_order: 1,
          },
        ],
      },
    ];
    const invItemsToInsert = invItemBatches.flatMap((b) =>
      b.invoiceId && !coveredInvoices.has(b.invoiceId)
        ? b.items.map((it) => ({
            invoice_id: b.invoiceId!,
            product_id: it.product_id ?? null,
            description: it.description,
            hsn_sac: it.hsn_sac,
            quantity: it.quantity,
            unit: it.unit,
            unit_price: it.unit_price,
            tax_pct: it.tax_pct,
            cgst_amount: Math.round((it.line_total * it.tax_pct) / 200),
            sgst_amount: Math.round((it.line_total * it.tax_pct) / 200),
            igst_amount: 0,
            line_total: it.line_total,
            sort_order: it.sort_order,
            is_demo: true,
          }))
        : [],
    );
    if (invItemsToInsert.length > 0) {
      const { error: iiErr } = await supabaseAdmin.from("invoice_items").insert(invItemsToInsert);
      trackErr("invoice_items", iiErr);
    }
  }

  // 12. Receipts (`method`, NOT `payment_method`), Receipt Allocations & Payments (batched to stay under CF Workers subrequest limit)
  // Note: recalc_invoice_with_receipts() sums BOTH `receipt_allocations` + `payments`, so each tranche is in one table only (zero double-counting!):
  //   INV-DEMO-701 (₹45,50,375) = RCT-DEMO-701 (₹20,00,000 receipt) + PAY-DEMO-701 (₹5,00,000 payment today) -> ₹25,00,000 paid, ₹20,50,375 balance due
  //   INV-DEMO-702 (₹4,93,594)  = RCT-DEMO-702 (₹4,93,594 receipt) -> ₹4,93,594 paid, ₹0 balance due
  try {
    const receiptsData = [
      {
        receipt_no: "RCT-DEMO-701",
        customer_id: auraStone.id,
        amount: 2000000,
        tds_amount: 0,
        bank_charges: 0,
        method: "bank_transfer",
        account_used: "Monolith Stoneworks Corporate A/c",
        bank_name: "Axis Corporate Bank",
        reference_no: "NEFT-AURASTONE-01",
        received_at: sevenDaysAgoStr,
        allocated_amount: 2000000,
        currency_code: "INR",
        status: "active",
        is_demo: true,
        remarks:
          "Tranche 1 mobilization advance (₹20,00,000) from AuraStone Architectonics for Statuario atrium.",
      },
      ...(zenith?.id
        ? [
            {
              receipt_no: "RCT-DEMO-702",
              customer_id: zenith.id,
              amount: 493594,
              tds_amount: 0,
              bank_charges: 0,
              method: "bank_transfer",
              account_used: "Monolith Stoneworks Corporate A/c",
              bank_name: "Axis Corporate Bank",
              reference_no: "RTGS-ZENITH-9921",
              received_at: sevenDaysAgoStr,
              allocated_amount: 493594,
              currency_code: "INR",
              status: "active",
              is_demo: true,
              remarks: "100% full settlement payment received from Zenith Living Spaces LLP.",
            },
          ]
        : []),
    ];

    const receiptNos = receiptsData.map((r) => r.receipt_no);
    const { data: existingReceipts, error: rSelErr } = await supabaseAdmin
      .from("receipts")
      .select("id, receipt_no")
      .in("receipt_no", receiptNos);
    trackErr("receipts_lookup", rSelErr);

    const existingReceiptRows = (existingReceipts as LookupRow[] | null) ?? [];
    const existingReceiptNos = new Set(existingReceiptRows.map((r) => r.receipt_no));
    const missingReceipts = receiptsData.filter((r) => !existingReceiptNos.has(r.receipt_no));
    let insertedReceiptRows: LookupRow[] = [];
    if (missingReceipts.length > 0) {
      const { data: insertedReceipts, error: rInsErr } = await supabaseAdmin
        .from("receipts")
        .insert(missingReceipts)
        .select("id, receipt_no");
      trackErr("receipts", rInsErr);
      insertedReceiptRows = (insertedReceipts as LookupRow[] | null) ?? [];
    }

    const rList = [...existingReceiptRows, ...insertedReceiptRows];
    const r701 = rList.find((r) => r.receipt_no === "RCT-DEMO-701");
    const r702 = rList.find((r) => r.receipt_no === "RCT-DEMO-702");

    const desiredAllocations = [
      ...(r701?.id && inv701?.id
        ? [{ receipt_id: r701.id, invoice_id: inv701.id, amount: 2000000, is_demo: true }]
        : []),
      ...(r702?.id && inv702?.id
        ? [{ receipt_id: r702.id, invoice_id: inv702.id, amount: 493594, is_demo: true }]
        : []),
    ];

    if (desiredAllocations.length > 0) {
      const { data: existingAllocs } = await supabaseAdmin
        .from("receipt_allocations")
        .select("receipt_id")
        .in(
          "receipt_id",
          desiredAllocations.map((a) => a.receipt_id),
        );
      const allocatedReceiptIds = new Set(
        ((existingAllocs as Array<{ receipt_id: string }> | null) ?? []).map((a) => a.receipt_id),
      );
      const missingAllocs = desiredAllocations.filter(
        (a) => !allocatedReceiptIds.has(a.receipt_id),
      );
      if (missingAllocs.length > 0) {
        const { error: allocErr } = await supabaseAdmin
          .from("receipt_allocations")
          .insert(missingAllocs);
        if (allocErr && (allocErr.code === "42703" || allocErr.message?.includes("is_demo"))) {
          await supabaseAdmin
            .from("receipt_allocations")
            .insert(missingAllocs.map(({ is_demo: _ignore, ...rest }) => rest));
        } else {
          trackErr("receipt_allocations", allocErr);
        }
      }
    }

    const { data: existingPayments, error: pSelErr } = await supabaseAdmin
      .from("payments")
      .select("id, payment_no")
      .in("payment_no", ["PAY-DEMO-701", "PAY-DEMO-702"]);
    trackErr("payments_lookup", pSelErr);
    const payRows = (existingPayments as Array<{ id: string; payment_no: string }> | null) ?? [];
    const hasPay701 = payRows.some((p) => p.payment_no === "PAY-DEMO-701");
    const hasPay702 = payRows.some((p) => p.payment_no === "PAY-DEMO-702");

    if (inv701?.id && !hasPay701) {
      const { error: payInsErr } = await supabaseAdmin.from("payments").insert({
        payment_no: "PAY-DEMO-701",
        invoice_id: inv701.id,
        amount: 500000,
        method: "bank_transfer",
        reference_no: "NEFT-AURASTONE-02",
        paid_at: todayStr,
        currency_code: "INR",
        notes: "Tranche 2 dispatch release payment for INV-DEMO-701 (Monolith Corporate A/c)",
        is_demo: true,
      });
      trackErr("payments", payInsErr);
    }
    if (hasPay702) {
      // Clean up legacy PAY-DEMO-702 if previously seeded to prevent double-counting INV-DEMO-702
      await supabaseAdmin.from("payments").delete().eq("payment_no", "PAY-DEMO-702");
    }
  } catch (rctErr) {
    console.warn("[seedDemoOperationalEntries] Receipts/Payments seed note:", rctErr);
  }

  // 13. Core Operational Tasks & Recent Activity Log (always seeded BEFORE optional extended tables)
  try {
    const { data: existingTasks } = await supabaseAdmin
      .from("tasks")
      .select("id")
      .eq("is_demo", true)
      .ilike("title", "%DEMO%")
      .limit(1);

    if (!existingTasks || existingTasks.length === 0) {
      const nowIso = new Date().toISOString();
      const { error: taskErr } = await supabaseAdmin.from("tasks").insert([
        {
          title: "Assign delivery tempo & trailer for Rain Forest panels DSP-DEMO-703",
          description:
            "Obsidian High-Rise Tower lot 1 packed at Unit 3; vehicle allocation pending.",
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
            "Payment overdue 35 days. Rohan Mehta assigned. Slabs held at factory pending clearance.",
          priority: "urgent",
          status: "pending",
          due_at: nowIso,
          assigned_to: userId,
          is_demo: true,
        },
        {
          title:
            "Follow up on stale quotation QTE-DEMO-704 for Celestial Heights Developers (₹16.98L)",
          description:
            "Sent 24 days ago. Follow up with Harshavardhan Rao to lock contract before month-end.",
          priority: "high",
          status: "pending",
          due_at: nowIso,
          assigned_to: userId,
          is_demo: true,
        },
      ]);
      trackErr("tasks", taskErr);
    }
  } catch (taskErr) {
    console.warn("[seedDemoOperationalEntries] Tasks seed note:", taskErr);
  }

  try {
    const activities = [
      {
        dedupe_key: "demo-act-rct-701",
        entity_type: "receipt",
        entity_id: auraStone.id,
        project_id: pAuraStone.id,
        action: "created",
        summary:
          "Recorded ₹25,00,000 NEFT advance receipt RCT-DEMO-701 from AuraStone Architectonics",
        created_at: daysAgoIso(0),
        is_demo: true,
      },
      {
        dedupe_key: "demo-act-dsp-701",
        entity_type: "dispatch",
        entity_id: pAuraStone.id,
        project_id: pAuraStone.id,
        action: "status_changed",
        summary:
          "Dispatched 450 sqft Bookmatched Statuario Slabs (DSP-DEMO-701, Trailer KA-01-MJ-8821)",
        created_at: daysAgoIso(1),
        is_demo: true,
      },
      {
        dedupe_key: "demo-act-enq-706",
        entity_type: "enquiry",
        entity_id: e706?.id ?? auraStone.id,
        project_id: pVeridian?.id ?? null,
        action: "created",
        summary: "New ₹12.80L villa elevation inquiry ENQ-DEMO-706 received from Veridian Resorts",
        created_at: daysAgoIso(1),
        is_demo: true,
      },
      {
        dedupe_key: "demo-act-qte-704",
        entity_type: "quote",
        entity_id: q704?.id ?? auraStone.id,
        project_id: pCelestial?.id ?? null,
        action: "status_changed",
        summary:
          "Sent ₹17.96L Khag Statestone quotation QTE-DEMO-704 to Celestial Heights Developers",
        created_at: daysAgoIso(2),
        is_demo: true,
      },
      {
        dedupe_key: "demo-act-inv-702",
        entity_type: "invoice",
        entity_id: inv702?.id ?? auraStone.id,
        project_id: pZenith?.id ?? null,
        action: "created",
        summary: "Full ₹4,93,594 settlement closed on INV-DEMO-702 for Zenith Living Spaces LLP",
        created_at: daysAgoIso(3),
        is_demo: true,
      },
    ];
    const { data: existingActs, error: actSelErr } = await supabaseAdmin
      .from("activity_log")
      .select("dedupe_key")
      .in(
        "dedupe_key",
        activities.map((a) => a.dedupe_key),
      );
    trackErr("activity_log_lookup", actSelErr);
    const existingActKeys = new Set(
      ((existingActs as Array<{ dedupe_key: string }> | null) ?? []).map((a) => a.dedupe_key),
    );
    const missingActivities = activities.filter((a) => !existingActKeys.has(a.dedupe_key));
    if (missingActivities.length > 0) {
      const { error: actInsErr } = await supabaseAdmin
        .from("activity_log")
        .insert(missingActivities);
      trackErr("activity_log", actInsErr);
    }
  } catch (actErr) {
    console.warn("[seedDemoOperationalEntries] Activity log seed note:", actErr);
  }

  // 14. Optional Extended Tables (post-migration: installations, payment schedules, HR, liabilities, banking)
  // Batched so each missing schema feature costs at most 1 subrequest cleanly.
  try {
    const { data: demoTeams, error: teamErr } = await supabaseAdmin
      .from("installation_teams")
      .upsert(
        [
          {
            team_code: "TEAM-DEMO-01",
            name: "Monolith Dry-Cladding Alpha Crew",
            supervisor_name: "Farhan Qureshi",
            supervisor_phone: "+91-9800055441",
            daily_capacity_sqft: 220,
            skills: ["Dry Mechanical Cladding", "Hilti Anchor Fixing", "Laser Alignment"],
            vehicle: "GJ-01-DL-4421",
            is_active: true,
            is_demo: true,
          },
          {
            team_code: "TEAM-DEMO-02",
            name: "Artisan Bookmatch & Sculpting Unit",
            supervisor_name: "Mahesh Panchal",
            supervisor_phone: "+91-9800055442",
            daily_capacity_sqft: 150,
            skills: ["Italian Statuario Dry-Lay", "Epoxy Mitre Joints", "Nano Sealer"],
            vehicle: "GJ-01-DL-8812",
            is_active: true,
            is_demo: true,
          },
        ],
        { onConflict: "team_code" },
      )
      .select("id, team_code");

    if (!teamErr && demoTeams) {
      const teamsList = (demoTeams as LookupRow[] | null) ?? [];
      const tAlpha = teamsList.find((t) => t.team_code === "TEAM-DEMO-01");
      const tSculpt = teamsList.find((t) => t.team_code === "TEAM-DEMO-02");
      const installationsData = [
        ...(so701?.id && tSculpt?.id
          ? [
              {
                installation_no: "INST-DEMO-701",
                sales_order_id: so701.id,
                customer_id: auraStone.id,
                project_id: pAuraStone.id,
                team_id: tSculpt.id,
                supervisor_name: "Mahesh Panchal",
                site_address: "AuraStone Prestige Sanctuary, Whitefield, Bengaluru",
                planned_start_date: twoDaysAgoStr,
                actual_start_date: twoDaysAgoStr,
                planned_end_date: daysAgoDate(-8),
                status: "in_progress",
                progress_pct: 45,
                is_active: true,
                is_demo: true,
                notes: "Dry-lay vein matching approved on-site; foyer bookmatching 45% fixed.",
              },
            ]
          : []),
        ...(so702?.id && tAlpha?.id && zenith?.id && pZenith?.id
          ? [
              {
                installation_no: "INST-DEMO-702",
                sales_order_id: so702.id,
                customer_id: zenith.id,
                project_id: pZenith.id,
                team_id: tAlpha.id,
                supervisor_name: "Farhan Qureshi",
                site_address: "Zenith Seaface Penthouse, Worli Seaface, Mumbai",
                planned_start_date: twentyFourDaysAgoStr,
                actual_start_date: twentyFourDaysAgoStr,
                actual_end_date: sevenDaysAgoStr,
                status: "completed",
                progress_pct: 100,
                is_active: true,
                is_demo: true,
                notes: "Completed & signed off by Ar. Tanya Singhal.",
              },
            ]
          : []),
      ];
      if (installationsData.length > 0) {
        await supabaseAdmin
          .from("installations")
          .upsert(installationsData, { onConflict: "installation_no" });
      }
    }
  } catch (instErr) {
    console.warn("[seedDemoOperationalEntries] Installations seed note:", instErr);
  }

  try {
    const { count: schedCount, error: schedSelErr } = await supabaseAdmin
      .from("customer_payment_schedules")
      .select("id", { count: "exact", head: true })
      .eq("is_demo", true);
    if (!schedSelErr && (schedCount ?? 0) === 0) {
      await supabaseAdmin.from("customer_payment_schedules").insert([
        {
          customer_id: auraStone.id,
          project_id: pAuraStone.id,
          milestone_no: 1,
          label: "55% Mobilization & Slab Dispatch Tranche",
          pct: 55,
          amount: 2500000,
          paid_amount: 2500000,
          due_date: sevenDaysAgoStr,
          status: "paid",
          is_demo: true,
        },
        {
          customer_id: auraStone.id,
          project_id: pAuraStone.id,
          milestone_no: 2,
          label: "45% Post-Dry-Lay Installation Balance",
          pct: 45,
          amount: 2050375,
          paid_amount: 0,
          due_date: daysAgoDate(-5),
          status: "pending",
          is_demo: true,
        },
        ...(obsidian && pObsidian
          ? [
              {
                customer_id: obsidian.id,
                project_id: pObsidian.id,
                milestone_no: 1,
                label: "Overdue Rain Forest Facade Milestone",
                pct: 100,
                amount: 1059640,
                paid_amount: 0,
                due_date: thirtyFiveDaysAgoStr,
                status: "overdue",
                is_demo: true,
              },
            ]
          : []),
      ]);
    }
  } catch (schedErr) {
    console.warn("[seedDemoOperationalEntries] Payment schedules seed note:", schedErr);
  }

  // 15. Seed 6 Faux Employees, Attendance, Payroll Run & Employee Payments (`is_demo: true`)
  try {
    const demoEmployees = [
      {
        employee_code: "EMP-DEMO-01",
        full_name: "Aarav Sharma",
        department: "Sales & Architectural Advisory",
        employment_type: "full_time",
        employment_status: "active",
        joining_date: "2024-02-15",
        phone: "+91-9800021001",
        email: "aarav.sharma@monolithstoneworks.example",
        address: "Satellite Road, Ahmedabad",
        salary_ctc: 960000,
        skills: ["Italian Marble", "Architect Liaison", "Project Costing"],
        bank_details: {
          bank_name: "Axis Corporate Bank",
          account_number: "XXXX4011",
          ifsc: "UTIB0000456",
        },
        is_demo: true,
      },
      {
        employee_code: "EMP-DEMO-02",
        full_name: "Kavita Singhania",
        department: "Sales & Design Studio",
        employment_type: "full_time",
        employment_status: "active",
        joining_date: "2024-06-01",
        phone: "+91-9800021002",
        email: "kavita.singhania@monolithstoneworks.example",
        address: "Prahlad Nagar, Ahmedabad",
        salary_ctc: 900000,
        skills: ["Sandstone Murals", "Interior Specifications", "Key Accounts"],
        bank_details: {
          bank_name: "HDFC Bank",
          account_number: "XXXX4022",
          ifsc: "HDFC0000123",
        },
        is_demo: true,
      },
      {
        employee_code: "EMP-DEMO-03",
        full_name: "Rohan Mehta",
        department: "Enterprise Sales & Collections",
        employment_type: "full_time",
        employment_status: "active",
        joining_date: "2025-01-10",
        phone: "+91-9800021003",
        email: "rohan.mehta@monolithstoneworks.example",
        address: "Thaltej, Ahmedabad",
        salary_ctc: 840000,
        skills: ["B2B Builder Contracts", "Commercial Facades", "Credit Control"],
        bank_details: {
          bank_name: "ICICI Bank",
          account_number: "XXXX4033",
          ifsc: "ICIC0000321",
        },
        is_demo: true,
      },
      {
        employee_code: "EMP-DEMO-04",
        full_name: "Vikram Solanki",
        department: "Factory & CNC Operations",
        employment_type: "full_time",
        employment_status: "active",
        joining_date: "2023-08-20",
        phone: "+91-9800021004",
        email: "vikram.solanki@monolithstoneworks.example",
        address: "Gota Industrial Estate, Ahmedabad",
        salary_ctc: 660000,
        skills: ["5-Axis CNC Routing", "Waterjet Inlay", "Block Gangsaw QC"],
        bank_details: {
          bank_name: "SBI Bank",
          account_number: "XXXX4044",
          ifsc: "SBIN0001122",
        },
        is_demo: true,
      },
      {
        employee_code: "EMP-DEMO-05",
        full_name: "Pooja Parmar",
        department: "Finance & GST Compliance",
        employment_type: "full_time",
        employment_status: "active",
        joining_date: "2024-04-05",
        phone: "+91-9800021005",
        email: "pooja.parmar@monolithstoneworks.example",
        address: "Navrangpura, Ahmedabad",
        salary_ctc: 720000,
        skills: ["GST E-Invoicing", "HSN Reconciliation", "Tally & Ledger Audit"],
        bank_details: {
          bank_name: "Axis Corporate Bank",
          account_number: "XXXX4055",
          ifsc: "UTIB0000456",
        },
        is_demo: true,
      },
      {
        employee_code: "EMP-DEMO-06",
        full_name: "Farhan Qureshi",
        department: "Site Installation & Dispatch",
        employment_type: "full_time",
        employment_status: "active",
        joining_date: "2024-11-12",
        phone: "+91-9800021006",
        email: "farhan.qureshi@monolithstoneworks.example",
        address: "Bopal, Ahmedabad",
        salary_ctc: 540000,
        skills: ["Dry Mechanical Fixing", "Laser Site Survey", "Crew Supervision"],
        bank_details: {
          bank_name: "Kotak Mahindra Bank",
          account_number: "XXXX4066",
          ifsc: "KKBK0000811",
        },
        is_demo: true,
      },
    ];

    const { data: dbEmps, error: empErr } = await supabaseAdmin
      .from("employees")
      .upsert(demoEmployees, { onConflict: "employee_code" })
      .select("id, employee_code");
    if (!empErr && dbEmps) {
      const empsList = (dbEmps as LookupRow[] | null) ?? [];
      const eAarav = empsList.find((e) => e.employee_code === "EMP-DEMO-01");
      const eVikram = empsList.find((e) => e.employee_code === "EMP-DEMO-04");
      const eFarhan = empsList.find((e) => e.employee_code === "EMP-DEMO-06");

      if (empsList.length > 0) {
        const { data: existingAtt } = await supabaseAdmin
          .from("hr_attendance_days")
          .select("employee_id")
          .eq("work_date", todayStr)
          .in(
            "employee_id",
            empsList.map((e) => e.id),
          );
        const attSet = new Set(
          ((existingAtt as Array<{ employee_id: string }> | null) ?? []).map((a) => a.employee_id),
        );
        const missingAtt = empsList
          .filter((e) => !attSet.has(e.id))
          .map((emp) => ({
            employee_id: emp.id,
            work_date: todayStr,
            status: emp.employee_code === "EMP-DEMO-06" ? "field_duty" : "present",
            first_in: `${todayStr}T04:00:00Z`,
            working_minutes: 480,
            late_minutes: 0,
            early_leaving_minutes: 0,
            break_minutes: 45,
            overtime_minutes: 0,
            is_manual_override: false,
            remarks: "Demo seeded daily attendance",
            is_demo: true,
          }));
        if (missingAtt.length > 0) {
          await supabaseAdmin.from("hr_attendance_days").insert(missingAtt);
        }
      }

      const nowD = new Date();
      const payrollMonthStr = `${nowD.getFullYear()}-${String(nowD.getMonth() + 1).padStart(2, "0")}`;
      const { data: existingRun } = await supabaseAdmin
        .from("hr_payroll_runs")
        .select("id")
        .eq("run_code", `PR-DEMO-${payrollMonthStr}`)
        .maybeSingle();
      if (!existingRun) {
        await supabaseAdmin.from("hr_payroll_runs").insert({
          run_code: `PR-DEMO-${payrollMonthStr}`,
          period_month: nowD.getMonth() + 1,
          period_year: nowD.getFullYear(),
          employee_count: 6,
          total_gross: 385000,
          total_deductions: 32000,
          total_net: 353000,
          total_employer_cost: 406200,
          status: "processed",
          notes: "Monolith Stoneworks demo monthly payroll batch",
          is_demo: true,
        });
      }

      if (eAarav?.id && eVikram?.id && eFarhan?.id) {
        const { count: empPayCount } = await supabaseAdmin
          .from("hr_employee_payments")
          .select("id", { count: "exact", head: true })
          .eq("is_demo", true);
        if ((empPayCount ?? 0) === 0) {
          await supabaseAdmin.from("hr_employee_payments").insert([
            {
              employee_id: eAarav.id,
              payment_date: sevenDaysAgoStr,
              amount: 25000,
              payment_type: "incentive",
              payment_method: "bank_transfer",
              account_name: "Axis Corporate Bank",
              reference_no: "INC-DEMO-01",
              payroll_month: payrollMonthStr,
              is_deducted_from_payroll: false,
              status: "paid",
              notes: "Q3 Italian marble closing milestone incentive",
              is_demo: true,
            },
            {
              employee_id: eVikram.id,
              payment_date: twoDaysAgoStr,
              amount: 12000,
              payment_type: "advance",
              payment_method: "upi",
              account_name: "Monolith Petty Cash",
              reference_no: "ADV-DEMO-04",
              payroll_month: payrollMonthStr,
              is_deducted_from_payroll: true,
              status: "paid",
              notes: "Mid-month salary advance",
              is_demo: true,
            },
            {
              employee_id: eFarhan.id,
              payment_date: todayStr,
              amount: 8500,
              payment_type: "salary_part",
              payment_method: "bank_transfer",
              account_name: "Axis Corporate Bank",
              reference_no: "SAL-DEMO-06",
              payroll_month: payrollMonthStr,
              is_deducted_from_payroll: true,
              status: "paid",
              notes: "Site mobilization allowance & part salary",
              is_demo: true,
            },
          ]);
        }
      }
    }
  } catch (hrErr) {
    console.warn("[seedDemoOperationalEntries] HR/Employees seed note:", hrErr);
  }

  // 16. Liabilities & Business Expenses
  try {
    const demoLiabilities = [
      {
        name: "Apex Logistics & Heavy Crane Fleet (Rental)",
        amount: 72000,
        due_day_of_month: 5,
        is_recurring: true,
        is_active: true,
        notes: "Monthly heavy transport and mobile crane rental for slab loading.",
        sort_order: 10,
        is_demo: true,
      },
      {
        name: "Metropolitan Industrial Power Grid — Unit 3",
        amount: 41800,
        due_day_of_month: 10,
        is_recurring: true,
        is_active: true,
        notes: "Industrial power connection for CNC multi-blade gangsaws & waterjet pumps.",
        sort_order: 20,
        is_demo: true,
      },
      {
        name: "Bodakdev Experience Atelier Lease",
        amount: 95000,
        due_day_of_month: 1,
        is_recurring: true,
        is_active: true,
        notes: "Monthly showroom lease for Monolith Stoneworks display gallery.",
        sort_order: 5,
        is_demo: true,
      },
    ];
    const { error: liabErr } = await supabaseAdmin
      .from("liabilities")
      .upsert(demoLiabilities, { onConflict: "name" });

    if (!liabErr) {
      const { count: expCount } = await supabaseAdmin
        .from("business_expenses")
        .select("id", { count: "exact", head: true })
        .eq("is_demo", true);
      if ((expCount ?? 0) === 0) {
        await supabaseAdmin.from("business_expenses").insert([
          {
            expense_date: todayStr,
            description: "Diamond wire saw blades & CNC polishing pads (Unit 3)",
            amount: 14800,
            notes: "Workshop consumables",
            is_demo: true,
          },
          {
            expense_date: twoDaysAgoStr,
            description: "Export timber crating & foam corner protectors — Bengaluru Dispatch",
            amount: 6400,
            notes: "DSP-DEMO-701 protective packaging",
            is_demo: true,
          },
          {
            expense_date: sevenDaysAgoStr,
            description: "Architect sample kit courier — Hyderabad & Udaipur",
            amount: 2150,
            notes: "QTE-DEMO-704 / ENQ-DEMO-706 sample kits",
            is_demo: true,
          },
        ]);
      }
    }
  } catch (liabErr) {
    console.warn("[seedDemoOperationalEntries] Liabilities/Expenses seed note:", liabErr);
  }

  // 17. Faux Bank Accounts & Personal/Bank Transfers (`is_demo: true`)
  try {
    const { count: bankCount, error: bankCountErr } = await supabaseAdmin
      .from("bank_accounts")
      .select("id", { count: "exact", head: true })
      .eq("is_demo", true);
    if (bankCountErr) {
      trackErr("bank_accounts", bankCountErr);
    } else if ((bankCount ?? 0) === 0) {
      const { error: bankErr } = await supabaseAdmin.from("bank_accounts").insert([
        {
          name: "Axis Bank Current A/c (Monolith Stoneworks)",
          bank_name: "Axis Corporate Bank",
          account_number: "918020044112233",
          account_type: "current",
          upi_id: "monolith.demo@okaxis",
          opening_balance: 1250000,
          current_balance: 4243594,
          is_active: true,
          is_primary: true,
          sort_order: 1,
          is_demo: true,
        },
        {
          name: "Merchant UPI (Monolith Stoneworks)",
          bank_name: "NPCI Corporate UPI",
          account_number: "Linked: Axis Current 2233",
          account_type: "clearing",
          upi_id: "monolith.demo@okaxis",
          opening_balance: 50000,
          current_balance: 185000,
          is_active: true,
          is_primary: false,
          sort_order: 2,
          is_demo: true,
        },
        {
          name: "Monolith Petty Cash & Site Float",
          bank_name: "Cash on Hand",
          account_number: "Showroom & Yard Drawer",
          account_type: "cash",
          upi_id: null,
          opening_balance: 25000,
          current_balance: 62500,
          is_active: true,
          is_primary: false,
          sort_order: 3,
          is_demo: true,
        },
      ]);
      trackErr("bank_accounts", bankErr);
    }

    const { count: ptCount, error: ptCountErr } = await supabaseAdmin
      .from("personal_transfers")
      .select("id", { count: "exact", head: true })
      .eq("is_demo", true);
    if (ptCountErr) {
      trackErr("personal_transfers", ptCountErr);
    } else if ((ptCount ?? 0) === 0) {
      const { error: ptErr } = await supabaseAdmin.from("personal_transfers").insert([
        {
          transfer_date: daysAgoDate(12),
          from_account: "rishi_bank",
          to_account: "stone_tech_current",
          amount: 500000,
          category: "capital_infusion",
          reference_no: "NEFT-CAP-901",
          remarks:
            "Working capital infusion by Vikram Joshi into Monolith Stoneworks Axis Current A/c (+₹5,00,000 Company inflow)",
          is_demo: true,
        },
        {
          transfer_date: daysAgoDate(9),
          from_account: "other",
          from_account_custom: "Zenith Living Spaces Site UPI",
          to_account: "raman_upi",
          amount: 125000,
          category: "customer_receipt_diversion",
          reference_no: "UPI-ZN-4412",
          remarks:
            "Urgent site unload advance received into Ananya Deshmukh UPI (+₹1,25,000 Director)",
          is_demo: true,
        },
        {
          transfer_date: daysAgoDate(8),
          from_account: "raman_upi",
          to_account: "stone_tech_current",
          amount: 125000,
          category: "capital_infusion",
          reference_no: "IMPS-REC-4413",
          remarks:
            "Settled Zenith site advance into Monolith Axis Current A/c (Ananya net = ₹0, Company +₹1,25,000)",
          is_demo: true,
        },
        {
          transfer_date: daysAgoDate(5),
          from_account: "stone_tech_current",
          to_account: "rishi_upi",
          amount: 180000,
          category: "drawings",
          reference_no: "IMPS-DRW-712",
          remarks:
            "Director monthly drawings from Monolith Axis Current (-₹1,80,000 Company outflow)",
          is_demo: true,
        },
        {
          transfer_date: daysAgoDate(3),
          from_account: "stone_tech_current",
          to_account: "petty_cash",
          amount: 50000,
          category: "self_transfer",
          reference_no: "CHQ-CONTRA-05",
          remarks:
            "Internal contra transfer to showroom cash drawer (₹0 net effect on Company scoped ledger)",
          is_demo: true,
        },
        {
          transfer_date: daysAgoDate(1),
          from_account: "rishi_bank",
          to_account: "raman_upi",
          amount: 60000,
          category: "partner_settlement",
          reference_no: "UPI-DIR-809",
          remarks:
            "Director inter-settlement: Vikram Bank → Ananya UPI (+₹60,000 Ananya / -₹60,000 Vikram)",
          is_demo: true,
        },
      ]);
      trackErr("personal_transfers", ptErr);
    }
  } catch (bankErr) {
    console.warn("[seedDemoOperationalEntries] Banking/Transfers seed note:", bankErr);
  }

  return {
    migrationRequired: migrationRequired || seedWarnings.length > 0,
    seedWarnings,
  };
}
