import { getActiveWebsiteProducts } from "@/lib/catalog/catalog-store";

/**
 * Unified Stone Tech Master Catalog: Stone Products, Adhesives & Sealers.
 *
 * Integrates all Estimate Studio calculators, architectural stone claddings,
 * adhesives, and sealers into a single searchable catalog for quotation
 * line items and delivery challans.
 */

export interface CatalogItem {
  id: string;
  name: string;
  category: "stone_product" | "overlay_slab" | "adhesive" | "sealer" | "labour" | "carting";
  defaultUnit: string;
  defaultPrice?: number;
  hsnCode?: string;
  defaultTaxPct?: number;
  description?: string;
  code?: string;
  patternIndex?: number;
  image?: string;
}

export const STONE_PRODUCTS_CATALOG: CatalogItem[] = [
  {
    id: "sp_table_top",
    name: "Table Top",
    category: "stone_product",
    defaultUnit: "pcs",
    hsnCode: "6802",
  },
  {
    id: "sp_stone_dining_table",
    name: "Stone Dining Table",
    category: "stone_product",
    defaultUnit: "pcs",
    hsnCode: "6802",
  },
  {
    id: "sp_crazy_pattern",
    name: "Crazy Pattern in Stone",
    category: "stone_product",
    defaultUnit: "sqft",
    hsnCode: "6802",
  },
  {
    id: "sp_custom_flooring",
    name: "Custom Flooring",
    category: "stone_product",
    defaultUnit: "sqft",
    hsnCode: "6802",
  },
  {
    id: "sp_stone_veneer",
    name: "Stone Veneer",
    category: "stone_product",
    defaultUnit: "sqft",
    hsnCode: "6802",
  },
  {
    id: "sp_pu_panels",
    name: "PU Panels",
    category: "stone_product",
    defaultUnit: "sqft",
    hsnCode: "3925",
  },
  {
    id: "sp_agate_slabs",
    name: "Agate Slabs",
    category: "stone_product",
    defaultUnit: "sqft",
    hsnCode: "7103",
  },
  {
    id: "sp_custom_stone_cladding",
    name: "Custom Stone Cladding",
    category: "stone_product",
    defaultUnit: "sqft",
    hsnCode: "6802",
  },
  {
    id: "sp_general_flooring",
    name: "General Flooring",
    category: "stone_product",
    defaultUnit: "sqft",
    hsnCode: "6802",
  },
  {
    id: "sp_stepping_stone",
    name: "Stepping Stone",
    category: "stone_product",
    defaultUnit: "pcs",
    hsnCode: "6802",
  },
  {
    id: "sp_clay_veneers",
    name: "Clay Veneers",
    category: "stone_product",
    defaultUnit: "sqft",
    hsnCode: "6904",
  },
  {
    id: "sp_stone_veneer_artwork",
    name: "Stone Veneer Artwork",
    category: "stone_product",
    defaultUnit: "sqft",
    hsnCode: "6802",
  },
  {
    id: "sp_temple_work",
    name: "Temple Work Handcrafting",
    category: "stone_product",
    defaultUnit: "sqft",
    hsnCode: "6802",
  },
  {
    id: "sp_interlocking_panels",
    name: "Natural Stone Interlocking Panels",
    category: "stone_product",
    defaultUnit: "sqft",
    hsnCode: "6802",
  },
  {
    id: "sp_stone_murals",
    name: "Stone Murals",
    category: "stone_product",
    defaultUnit: "sqft",
    hsnCode: "6802",
  },
  {
    id: "sp_cladding_tiles",
    name: "Natural Stone Cladding Tiles",
    category: "stone_product",
    defaultUnit: "sqft",
    hsnCode: "6802",
  },
  {
    id: "sp_stone_mosaics",
    name: "Natural Stone Mosaics",
    category: "stone_product",
    defaultUnit: "sqft",
    hsnCode: "6802",
  },
  {
    id: "sp_inlay_work",
    name: "Inlay Work",
    category: "stone_product",
    defaultUnit: "sqft",
    hsnCode: "6802",
  },
  {
    id: "sp_italian_marble_slabs",
    name: "Italian Marble Slabs",
    category: "stone_product",
    defaultUnit: "sqft",
    hsnCode: "2515",
  },
  {
    id: "sp_granite_slabs",
    name: "Granite Slabs",
    category: "stone_product",
    defaultUnit: "sqft",
    hsnCode: "2516",
  },
  {
    id: "sp_cobblestone",
    name: "Cobblestone",
    category: "stone_product",
    defaultUnit: "sqft",
    hsnCode: "6801",
  },
  {
    id: "sp_boulders",
    name: "Boulders",
    category: "stone_product",
    defaultUnit: "pcs",
    hsnCode: "6802",
  },
  {
    id: "sp_custom_stone_basins",
    name: "Custom Stone Basins",
    category: "stone_product",
    defaultUnit: "pcs",
    hsnCode: "6802",
  },
  {
    id: "sp_waterfall",
    name: "Waterfall",
    category: "stone_product",
    defaultUnit: "unit",
    hsnCode: "6802",
  },
  {
    id: "sp_indian_marble_slabs",
    name: "Indian Marble Slabs",
    category: "stone_product",
    defaultUnit: "sqft",
    hsnCode: "2515",
  },
  {
    id: "sp_limestone_slabs",
    name: "Limestone Slabs",
    category: "stone_product",
    defaultUnit: "sqft",
    hsnCode: "2515",
  },
  {
    id: "sp_pebblestone",
    name: "Pebblestone",
    category: "stone_product",
    defaultUnit: "kg",
    hsnCode: "2517",
  },
  {
    id: "sp_artwork",
    name: "Artwork",
    category: "stone_product",
    defaultUnit: "pcs",
    hsnCode: "9703",
  },
  {
    id: "sp_sculptures",
    name: "Sculptures",
    category: "stone_product",
    defaultUnit: "pcs",
    hsnCode: "6802",
  },
  {
    id: "sp_agate_stone_articles",
    name: "Agate Stone Articles",
    category: "stone_product",
    defaultUnit: "pcs",
    hsnCode: "7103",
  },
  {
    id: "sp_fountain",
    name: "Fountain",
    category: "stone_product",
    defaultUnit: "unit",
    hsnCode: "6802",
  },
  {
    id: "sp_terracotta_jali_blocks",
    name: "Terracotta Jali Blocks",
    category: "stone_product",
    defaultUnit: "pcs",
    hsnCode: "6904",
  },
  {
    id: "sp_terracotta_bricks",
    name: "Terracotta Bricks",
    category: "stone_product",
    defaultUnit: "pcs",
    hsnCode: "6904",
  },
  {
    id: "sp_grc_jali_blocks",
    name: "GRC Jali Blocks",
    category: "stone_product",
    defaultUnit: "pcs",
    hsnCode: "6810",
  },
  {
    id: "sp_grc_bricks",
    name: "GRC Bricks",
    category: "stone_product",
    defaultUnit: "pcs",
    hsnCode: "6810",
  },
];

export const ADHESIVES_CATALOG: CatalogItem[] = [
  {
    id: "adh_cement_white",
    name: "Standard Cement Based Stone Adhesive White",
    category: "adhesive",
    defaultUnit: "bag",
    defaultPrice: 900,
    hsnCode: "32141000",
    defaultTaxPct: 18,
  },
  {
    id: "adh_cementitious_grey",
    name: "Standard Cementitious Stone Adhesive Grey",
    category: "adhesive",
    defaultUnit: "bag",
    defaultPrice: 800,
    hsnCode: "32141000",
    defaultTaxPct: 18,
  },
  {
    id: "adh_no_limit_grey",
    name: "No-Limit Grey",
    category: "adhesive",
    defaultUnit: "bag",
    defaultPrice: 1650,
    hsnCode: "35069190",
    defaultTaxPct: 18,
  },
  {
    id: "adh_no_limit_white",
    name: "No-Limit White",
    category: "adhesive",
    defaultUnit: "bag",
    defaultPrice: 1650,
    hsnCode: "35069190",
    defaultTaxPct: 18,
  },
  {
    id: "adh_pu_based",
    name: "PU Based Adhesive",
    category: "adhesive",
    defaultUnit: "bucket",
    defaultPrice: 1650,
    hsnCode: "35069190",
    defaultTaxPct: 18,
  },
  {
    id: "adh_overlay_pasting",
    name: "Adhesive for Pasting Overlay Material (Epoxy / PU)",
    category: "adhesive",
    defaultUnit: "bucket",
    defaultPrice: 1650,
    hsnCode: "35069190",
    defaultTaxPct: 18,
    description: "Dedicated adhesive for pasting CNC-carved overlay slabs/motifs onto base stone",
  },
];

export const OVERLAY_SLABS_CATALOG: CatalogItem[] = [
  {
    id: "ovs_white_marble",
    name: "White Marble Overlay Slab",
    category: "overlay_slab",
    defaultUnit: "sqft",
    defaultPrice: 450,
    hsnCode: "2515",
    defaultTaxPct: 18,
    description: "Overlay slab for CNC-engraved motifs, elephants & relief cutouts",
  },
  {
    id: "ovs_ambaji_white_marble",
    name: "Ambaji White Marble Overlay Slab",
    category: "overlay_slab",
    defaultUnit: "sqft",
    defaultPrice: 450,
    hsnCode: "2515",
    defaultTaxPct: 18,
    description: "Overlay slab for CNC-engraved motifs, elephants & relief cutouts",
  },
  {
    id: "ovs_mint_sandstone",
    name: "Mint Sandstone Overlay Slab",
    category: "overlay_slab",
    defaultUnit: "sqft",
    defaultPrice: 450,
    hsnCode: "6802",
    defaultTaxPct: 18,
    description: "Overlay slab for CNC-engraved motifs, elephants & relief cutouts",
  },
  {
    id: "ovs_teakwood_sandstone",
    name: "Teakwood Sandstone Overlay Slab",
    category: "overlay_slab",
    defaultUnit: "sqft",
    defaultPrice: 450,
    hsnCode: "6802",
    defaultTaxPct: 18,
    description: "Overlay slab for CNC-engraved motifs, elephants & relief cutouts",
  },
  {
    id: "ovs_rainbow_sandstone",
    name: "Rainbow Sandstone Overlay Slab",
    category: "overlay_slab",
    defaultUnit: "sqft",
    defaultPrice: 450,
    hsnCode: "6802",
    defaultTaxPct: 18,
    description: "Overlay slab for CNC-engraved motifs, elephants & relief cutouts",
  },
  {
    id: "ovs_red_sandstone",
    name: "Red Sandstone Overlay Slab",
    category: "overlay_slab",
    defaultUnit: "sqft",
    defaultPrice: 450,
    hsnCode: "6802",
    defaultTaxPct: 18,
    description: "Overlay slab for CNC-engraved motifs, elephants & relief cutouts",
  },
  {
    id: "ovs_black_granite",
    name: "Black Granite Overlay Slab",
    category: "overlay_slab",
    defaultUnit: "sqft",
    defaultPrice: 450,
    hsnCode: "2516",
    defaultTaxPct: 18,
    description: "Overlay slab for CNC-engraved motifs, elephants & relief cutouts",
  },
  {
    id: "ovs_jaisalmer_yellow",
    name: "Jaisalmer Yellow Stone Overlay Slab",
    category: "overlay_slab",
    defaultUnit: "sqft",
    defaultPrice: 450,
    hsnCode: "6802",
    defaultTaxPct: 18,
    description: "Overlay slab for CNC-engraved motifs, elephants & relief cutouts",
  },
];

export const SEALERS_CATALOG: CatalogItem[] = [
  {
    id: "seal_water_based",
    name: "Water Based Water Repellent",
    category: "sealer",
    defaultUnit: "ltr",
    defaultPrice: 1700,
    hsnCode: "38249900",
    defaultTaxPct: 18,
  },
  {
    id: "seal_solvent_oil_dust",
    name: "Solvent Based Water Oil and Dust Repellent",
    category: "sealer",
    defaultUnit: "ltr",
    defaultPrice: 2500,
    hsnCode: "38249900",
    defaultTaxPct: 18,
  },
  {
    id: "seal_wetlook",
    name: "Wetlook Sealer",
    category: "sealer",
    defaultUnit: "ltr",
    defaultPrice: 3000,
    hsnCode: "38249900",
    defaultTaxPct: 18,
  },
  {
    id: "seal_back_coat",
    name: "Back Coat",
    category: "sealer",
    defaultUnit: "ltr",
    defaultPrice: 3000,
    hsnCode: "38249900",
    defaultTaxPct: 18,
  },
  {
    id: "seal_film_forming",
    name: "Film Forming Surface Sealers",
    category: "sealer",
    defaultUnit: "ltr",
    defaultPrice: 3000,
    hsnCode: "38249900",
    defaultTaxPct: 18,
  },
  {
    id: "seal_anti_graffiti",
    name: "Anti-Graffiti",
    category: "sealer",
    defaultUnit: "ltr",
    defaultPrice: 5500,
    hsnCode: "38249900",
    defaultTaxPct: 18,
  },
];

export const SERVICES_CATALOG: CatalogItem[] = [
  {
    id: "srv_installation_labour_lumpsum",
    name: "Installation Labour (Lump Sum < 50 sq ft)",
    category: "labour",
    defaultUnit: "lump sum",
    defaultPrice: 4000,
    hsnCode: "9954",
    defaultTaxPct: 18,
    description: "Minimum lumpsum labour charge for stone cladding areas under 50 sq ft",
  },
  {
    id: "srv_installation_labour",
    name: "Installation Labour",
    category: "labour",
    defaultUnit: "sqft",
    defaultPrice: 80,
    hsnCode: "9954",
    defaultTaxPct: 18,
  },
  {
    id: "srv_sealer_application_labour",
    name: "Sealer Application Labour",
    category: "labour",
    defaultUnit: "sqft",
    defaultPrice: 10,
    hsnCode: "9954",
    defaultTaxPct: 18,
  },
  {
    id: "srv_cnc_overlay_engraving",
    name: "CNC Engraving Work on Overlay Material",
    category: "labour",
    defaultUnit: "sqft",
    defaultPrice: 450,
    hsnCode: "9988",
    defaultTaxPct: 18,
    description: "CNC engraving/carving on overlay slabs for motifs and relief cutouts",
  },
  {
    id: "srv_base_stone_installation_labour",
    name: "Base Stone Installation Labour",
    category: "labour",
    defaultUnit: "sqft",
    defaultPrice: 200,
    hsnCode: "9954",
    defaultTaxPct: 18,
    description: "Installation labour for fixing engraved base stone slabs onto the wall",
  },
  {
    id: "srv_overlay_pasting_labour",
    name: "Overlay Material Pasting Labour",
    category: "labour",
    defaultUnit: "sqft",
    defaultPrice: 150,
    hsnCode: "9954",
    defaultTaxPct: 18,
    description: "Separate labour for pasting CNC-carved overlay motifs onto base slabs",
  },
  {
    id: "srv_job_work",
    name: "Job Work",
    category: "labour",
    defaultUnit: "sqft",
    defaultPrice: 0,
    hsnCode: "9988",
    defaultTaxPct: 18,
    description: "Custom stone job work including polishing, CNC work, laser work, and paintwork",
  },
  {
    id: "srv_job_work_polishing",
    name: "Job Work - Polishing",
    category: "labour",
    defaultUnit: "sqft",
    defaultPrice: 0,
    hsnCode: "9988",
    defaultTaxPct: 18,
    description: "Surface polishing, honing, mirror finishing, and edge profiling job work",
  },
  {
    id: "srv_job_work_cnc",
    name: "Job Work - CNC Work",
    category: "labour",
    defaultUnit: "sqft",
    defaultPrice: 0,
    hsnCode: "9988",
    defaultTaxPct: 18,
    description: "Precision 2D/3D CNC carving, routing, jali cutting, and engraving job work",
  },
  {
    id: "srv_job_work_laser",
    name: "Job Work - Laser Work",
    category: "labour",
    defaultUnit: "sqft",
    defaultPrice: 0,
    hsnCode: "9988",
    defaultTaxPct: 18,
    description: "High-precision laser engraving, etching, and marking job work",
  },
  {
    id: "srv_job_work_paintwork",
    name: "Job Work - Paintwork",
    category: "labour",
    defaultUnit: "sqft",
    defaultPrice: 0,
    hsnCode: "9988",
    defaultTaxPct: 18,
    description: "Stone surface coloring, patina, gold leafing, and protective paintwork job work",
  },
];

export const CARTING_CATALOG: CatalogItem[] = [
  {
    id: "cart_local_transportation",
    name: "Local Carting & Transportation",
    category: "carting",
    defaultUnit: "trip",
    defaultPrice: 1500,
    hsnCode: "9965",
    defaultTaxPct: 5,
    description: "Local tempo / truck transport from factory or yard to project site",
  },
  {
    id: "cart_site_delivery_freight",
    name: "Site Delivery & Freight",
    category: "carting",
    defaultUnit: "trip",
    defaultPrice: 2000,
    hsnCode: "9965",
    defaultTaxPct: 5,
    description: "Dedicated transport and delivery to customer site",
  },
  {
    id: "cart_unloading_shifting",
    name: "Site Unloading & Shifting Labour",
    category: "carting",
    defaultUnit: "lot",
    defaultPrice: 1000,
    hsnCode: "9965",
    defaultTaxPct: 5,
    description: "Manual unloading and shifting of stone slabs at site",
  },
  {
    id: "cart_on_actuals",
    name: "Carting & Transportation (On Actuals)",
    category: "carting",
    defaultUnit: "trip",
    defaultPrice: 0,
    hsnCode: "9965",
    defaultTaxPct: 5,
    description: "Transportation charges on actual transporter receipt / billed separately",
  },
];

export const MASTER_PRODUCT_CATALOG: CatalogItem[] = [
  ...STONE_PRODUCTS_CATALOG,
  ...OVERLAY_SLABS_CATALOG,
  ...ADHESIVES_CATALOG,
  ...SEALERS_CATALOG,
  ...SERVICES_CATALOG,
  ...CARTING_CATALOG,
];

/**
 * Returns dynamic live catalog items including all website catalog products,
 * their updated names, specs, and prices, alongside adhesives, sealers, and services.
 */
export function getLiveMasterProductCatalog(): CatalogItem[] {
  let websiteItems: CatalogItem[] = [];
  try {
    const activeProds = getActiveWebsiteProducts();
    websiteItems = activeProds.map((p) => {
      const codeNum = p.index || (p.code ? parseInt(p.code.replace(/\D/g, ""), 10) : 0);
      const paddedCode = codeNum > 0 ? String(codeNum).padStart(3, "0") : "";
      const displayCode = p.code || (codeNum > 0 ? `ST-WC-${paddedCode}` : p.id);
      return {
        id: p.id,
        code: displayCode,
        name: p.name,
        category: "stone_product" as const,
        defaultUnit: p.activePrice?.unit || p.unit || "sqft",
        defaultPrice: p.activePrice?.price ?? p.price,
        hsnCode: "68022190",
        defaultTaxPct: 18,
        description: `${p.name} — ${p.stoneType} (${p.thickness || "20-30mm"})`,
        image: p.image || (p.images && p.images[0]) || undefined,
        patternIndex: codeNum > 0 ? codeNum : undefined,
      };
    });
  } catch {
    /* fallback to base catalog */
  }

  // Deduplicate by name (website product overrides static item if matching)
  const map = new Map<string, CatalogItem>();
  for (const item of MASTER_PRODUCT_CATALOG) {
    map.set(item.name.toLowerCase(), item);
  }
  for (const item of websiteItems) {
    map.set(item.name.toLowerCase(), item);
  }

  return Array.from(map.values());
}

export function findCatalogItemByNameOrCode(nameOrCode: string): CatalogItem | undefined {
  const clean = nameOrCode.trim().toLowerCase();
  if (!clean) return undefined;
  const live = getLiveMasterProductCatalog();
  // 1. Exact code match
  const byExactCode = live.find((item) => (item.code || "").toLowerCase() === clean);
  if (byExactCode) return byExactCode;
  // 2. Exact name match
  const byExactName = live.find((item) => item.name.toLowerCase() === clean);
  if (byExactName) return byExactName;
  // 3. Number match in code (e.g. "080" or "80")
  const numMatch = clean.match(/\b\d{1,3}\b/);
  if (numMatch) {
    const padded = numMatch[0].padStart(3, "0");
    const byNum = live.find(
      (item) =>
        item.code?.toLowerCase().endsWith(padded) ||
        item.patternIndex === parseInt(numMatch[0], 10),
    );
    if (byNum) return byNum;
  }
  // 4. Substring code or name match
  return (
    live.find((item) => item.code && item.code.toLowerCase().includes(clean)) ||
    live.find((item) => item.name.toLowerCase().includes(clean))
  );
}

export function findCatalogItemByName(name: string): CatalogItem | undefined {
  return findCatalogItemByNameOrCode(name);
}
