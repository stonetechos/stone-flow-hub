import { describe, expect, it } from "bun:test";
import {
  extractCustomerSerialNumber,
  getCustomerPaymentStatus,
  getCustomerDirectoryRank,
  compareCustomersForDirectory,
  CUSTOMER_PAYMENT_STATUS_CONFIG,
} from "./payment-status";
import type { CustomerRow } from "./api";

describe("extractCustomerSerialNumber", () => {
  it("extracts serial numbers correctly from formatted customer codes", () => {
    expect(extractCustomerSerialNumber("CUS-000035")).toBe(35);
    expect(extractCustomerSerialNumber("CUS-000024")).toBe(24);
    expect(extractCustomerSerialNumber("CUST-9243-2611")).toBe(2611);
    expect(extractCustomerSerialNumber("CUS-1")).toBe(1);
  });

  it("returns null for missing, null, or empty customer codes", () => {
    expect(extractCustomerSerialNumber(null)).toBeNull();
    expect(extractCustomerSerialNumber(undefined)).toBeNull();
    expect(extractCustomerSerialNumber("")).toBeNull();
    expect(extractCustomerSerialNumber("NO_DIGITS_HERE")).toBeNull();
  });
});

describe("getCustomerPaymentStatus", () => {
  it("returns 'no_dues' for new customers without transactions or explicit status", () => {
    const customer = {
      workflow_state: {},
      external_ref: {},
    };
    expect(getCustomerPaymentStatus(customer)).toBe("no_dues");
    expect(getCustomerPaymentStatus(null)).toBe("no_dues");
  });

  it("returns explicit status when assigned in workflow_state or external_ref", () => {
    expect(
      getCustomerPaymentStatus({
        workflow_state: { payment_status: "part_payment_received" },
      }),
    ).toBe("part_payment_received");

    expect(
      getCustomerPaymentStatus({
        external_ref: { payment_status: "payment_pending" },
      }),
    ).toBe("payment_pending");
  });

  it("derives status correctly from ledger summaries", () => {
    const customer = { workflow_state: {}, external_ref: {} };

    // Debit with 0 credit -> payment_pending
    expect(
      getCustomerPaymentStatus(customer, {
        totalDebit: 10000,
        totalCredit: 0,
        balance: 10000,
        entryCount: 1,
        lastEntryAt: null,
      }),
    ).toBe("payment_pending");

    // Partial credit -> part_payment_received
    expect(
      getCustomerPaymentStatus(customer, {
        totalDebit: 10000,
        totalCredit: 4000,
        balance: 6000,
        entryCount: 2,
        lastEntryAt: null,
      }),
    ).toBe("part_payment_received");

    // Full credit -> full_payment_received
    expect(
      getCustomerPaymentStatus(customer, {
        totalDebit: 10000,
        totalCredit: 10000,
        balance: 0,
        entryCount: 2,
        lastEntryAt: null,
      }),
    ).toBe("full_payment_received");

    // Zero debit and zero credit -> no_dues
    expect(
      getCustomerPaymentStatus(customer, {
        totalDebit: 0,
        totalCredit: 0,
        balance: 0,
        entryCount: 0,
        lastEntryAt: null,
      }),
    ).toBe("no_dues");
  });

  it("has config for no_dues status", () => {
    expect(CUSTOMER_PAYMENT_STATUS_CONFIG.no_dues).toBeDefined();
    expect(CUSTOMER_PAYMENT_STATUS_CONFIG.no_dues.value).toBe("no_dues");
  });

  it("verifies MATERIAL_OPTIONS contains the complete 36-product range including marble, granite, waterfall, fountain, artwork, job_work, stone_dining_table", async () => {
    const { MATERIAL_OPTIONS } = await import("./schema");
    expect(MATERIAL_OPTIONS.length).toBe(36);
    const keys = MATERIAL_OPTIONS.map((m) => m.value);
    expect(keys).toContain("stone_dining_table");
    expect(keys).toContain("job_work");
    expect(keys).toContain("terracotta_jali_blocks");
    expect(keys).toContain("terracotta_bricks");
    expect(keys).toContain("grc_jali_blocks");
    expect(keys).toContain("grc_bricks");
    expect(keys).toContain("italian_marble_slabs");
    expect(keys).toContain("indian_marble_slabs");
    expect(keys).toContain("granite_slabs");
    expect(keys).toContain("limestone_slabs");
    expect(keys).toContain("cobblestone");
    expect(keys).toContain("pebblestone");
    expect(keys).toContain("boulders");
    expect(keys).toContain("sculptures");
    expect(keys).toContain("artwork");
    expect(keys).toContain("custom_stone_basins");
    expect(keys).toContain("waterfall");
    expect(keys).toContain("fountain");
    expect(keys).toContain("temple_work_handcrafting");
    expect(keys).toContain("stone_veneer");
    expect(keys).toContain("clay_veneers");
  });
});

describe("Customer directory sorting and 4-Tier ranking", () => {
  it("determines directory rank correctly for all tiers", () => {
    // Tier 1: Order Placed / Pending
    expect(
      getCustomerDirectoryRank({
        workflow_state: { response_status: "order_placed" },
      }),
    ).toBe(1);

    // Tier 4: Order Completed AND Payment Pending (placed below newly registered Tier 3)
    expect(
      getCustomerDirectoryRank(
        {
          workflow_state: { response_status: "order_completed", payment_status: "payment_pending" },
        },
        null,
      ),
    ).toBe(4);

    expect(
      getCustomerDirectoryRank(
        {
          workflow_state: { response_status: "order_completed" },
        },
        {
          orderInfo: { health: "completed" },
          ledgerSummary: {
            totalDebit: 50000,
            totalCredit: 20000,
            balance: 30000,
            entryCount: 2,
            lastEntryAt: null,
          },
        },
      ),
    ).toBe(4);

    // Tier 3: Newly entered or active leads without completed order + pending payment
    expect(
      getCustomerDirectoryRank({
        workflow_state: { response_status: "active_responsive" },
      }),
    ).toBe(3);

    // Tier 10: Order is completed AND fully paid (put back to the list by customer number)
    expect(
      getCustomerDirectoryRank({
        workflow_state: {
          response_status: "order_completed",
          payment_status: "full_payment_received",
        },
      }),
    ).toBe(10);

    expect(
      getCustomerDirectoryRank(
        {
          workflow_state: { response_status: "order_completed" },
        },
        {
          orderInfo: { health: "completed" },
          ledgerSummary: {
            totalDebit: 50000,
            totalCredit: 50000,
            balance: 0,
            entryCount: 2,
            lastEntryAt: null,
          },
        },
      ),
    ).toBe(10);

    // Tier 99: Closed · Not Interested or Cancelled Orders without dues
    expect(
      getCustomerDirectoryRank({
        workflow_state: { response_status: "do_not_contact" },
      }),
    ).toBe(99);

    expect(
      getCustomerDirectoryRank({
        workflow_state: { response_status: "order_cancelled_delay" },
      }),
    ).toBe(99);

    expect(
      getCustomerDirectoryRank({
        workflow_state: { response_status: "order_cancelled_change_of_plans" },
      }),
    ).toBe(99);

    // Cancelled order (even with pending payment) -> Tier 99 (never linger in the middle of the directory)
    expect(
      getCustomerDirectoryRank(
        {
          workflow_state: {
            response_status: "order_cancelled_delay",
            payment_status: "payment_pending",
          },
        },
        null,
      ),
    ).toBe(99);

    // Completed delivery/order AND fully paid / no dues -> Tier 10 even if activeOrderCount or ledger balance is reported
    expect(
      getCustomerDirectoryRank(
        {
          workflow_state: {
            response_status: "order_completed",
            payment_status: "no_dues",
          },
        },
        {
          orderInfo: { activeOrderCount: 1, completedOrderCount: 1, hasCompletedOrder: true },
          ledgerSummary: {
            totalDebit: 64317,
            totalCredit: 64317,
            balance: 0,
            entryCount: 2,
            lastEntryAt: null,
          },
        },
      ),
    ).toBe(10);

    expect(
      getCustomerDirectoryRank(
        {
          workflow_state: {
            response_status: "order_completed",
            payment_status: "full_payment_received",
          },
        },
        {
          orderInfo: { activeOrderCount: 1, completedOrderCount: 1, hasCompletedOrder: true },
          ledgerSummary: {
            totalDebit: 10000,
            totalCredit: 10000,
            balance: 0,
            entryCount: 2,
            lastEntryAt: null,
          },
        },
      ),
    ).toBe(10);
  });

  it("sorts customers across tiers and places completed & fully paid customers back in the list by customer number", () => {
    const customers: Partial<CustomerRow>[] = [
      // Tier 99: Closed · Not Interested (should be at the very bottom)
      {
        id: "closed-27",
        customer_code: "CUS-000027",
        workflow_state: { response_status: "do_not_contact" },
      },
      // Tier 3: newly entered / active leads
      {
        id: "new-50",
        customer_code: "CUS-000050",
        workflow_state: { response_status: "active_responsive" },
        created_at: "2026-10-10T10:00:00Z",
      },
      {
        id: "new-49",
        customer_code: "CUS-000049",
        workflow_state: { response_status: "followup_pending" },
        created_at: "2026-10-09T10:00:00Z",
      },
      // Tier 1: Order Placed / Pending
      {
        id: "placed-41",
        customer_code: "CUS-000041",
        workflow_state: { response_status: "order_placed" },
      },
      {
        id: "placed-45",
        customer_code: "CUS-000045",
        workflow_state: { response_status: "order_placed" },
      },
      // Tier 2: Order Completed AND Payment Pending
      {
        id: "completed-38",
        customer_code: "CUS-000038",
        workflow_state: { response_status: "order_completed", payment_status: "payment_pending" },
      },
      {
        id: "completed-42",
        customer_code: "CUS-000042",
        workflow_state: {
          response_status: "order_completed",
          payment_status: "part_payment_received",
        },
      },
      // Tier 10: Order is Completed AND Fully Paid (put back to the list by customer number)
      {
        id: "completed-paid-37",
        customer_code: "CUS-000037",
        workflow_state: {
          response_status: "order_completed",
          payment_status: "full_payment_received",
        },
      },
      {
        id: "completed-paid-26",
        customer_code: "CUS-000026",
        workflow_state: {
          response_status: "order_completed",
          payment_status: "full_payment_received",
        },
      },
    ];

    const sorted = [...customers].sort((a, b) =>
      compareCustomersForDirectory(a as CustomerRow, b as CustomerRow),
    );

    // Expected order:
    // Tier 1 (Order Placed / Pending): 45, 41
    // Tier 3 (Newly Registered / Active Inquiries — ABOVE completed work): 50, 49
    // Tier 4 (Order Completed + Payment Pending): 42, 38
    // Tier 10 (Order Completed & Fully Paid, sorted back in list by customer number): 37, 26
    // Tier 99 (Closed · Not Interested pushed to last): 27
    expect(sorted.map((c) => c.customer_code)).toEqual([
      "CUS-000045", // Tier 1 (serial 45)
      "CUS-000041", // Tier 1 (serial 41)
      "CUS-000050", // Tier 3 (serial 50 - new lead above completed work)
      "CUS-000049", // Tier 3 (serial 49 - new lead above completed work)
      "CUS-000042", // Tier 4 (serial 42 - completed, payment pending)
      "CUS-000038", // Tier 4 (serial 38 - completed, payment pending)
      "CUS-000037", // Tier 10 (serial 37, completed & fully paid)
      "CUS-000026", // Tier 10 (serial 26, completed & fully paid)
      "CUS-000027", // Tier 99 (serial 27, pushed to very last)
    ]);
  });

  it("ensures completed and fully paid / no dues customers move to Tier 10 so newly added customers ladder up", () => {
    const list: Partial<CustomerRow>[] = [
      {
        id: "stallion-44",
        customer_code: "CUS-000044",
        workflow_state: {
          response_status: "order_completed",
          payment_status: "part_payment_received",
        },
      },
      {
        id: "designnbuy-37",
        customer_code: "CUS-000037",
        workflow_state: { response_status: "order_completed", payment_status: "no_dues" },
      },
      {
        id: "gagan-35",
        customer_code: "CUS-000035",
        workflow_state: {
          response_status: "order_completed",
          payment_status: "part_payment_received",
        },
      },
      {
        id: "dinesh-1",
        customer_code: "CUS-000001",
        workflow_state: {
          response_status: "order_completed",
          payment_status: "full_payment_received",
        },
      },
      {
        id: "dhiren-75",
        customer_code: "CUS-000075",
        workflow_state: { response_status: "active_responsive" },
      },
    ];

    const sorted = [...list].sort((a, b) =>
      compareCustomersForDirectory(a as CustomerRow, b as CustomerRow, {
        getOrderInfo: (id) =>
          id === "dhiren-75"
            ? null
            : { activeOrderCount: 1, completedOrderCount: 1, hasCompletedOrder: true },
        getLedgerSummary: () => ({
          totalDebit: 50000,
          totalCredit: 50000,
          balance: 0,
          entryCount: 2,
          lastEntryAt: null,
        }),
      }),
    );

    // Expected order:
    // Tier 3 (Newly added customer above all completed work): 75
    // Tier 4 (Order completed + part payment received): 44, 35
    // Tier 10 (Completed and fully paid / no dues): 37, 1
    expect(sorted.map((c) => c.customer_code)).toEqual([
      "CUS-000075", // Tier 3 (New Lead above completed work!)
      "CUS-000044", // Tier 4 (Completed, Part Paid)
      "CUS-000035", // Tier 4 (Completed, Part Paid)
      "CUS-000037", // Tier 10 (Completed, No Dues placed by serial number)
      "CUS-000001", // Tier 10 (Completed, Fully Paid placed by serial number)
    ]);
  });

  it("pushes dormant customers to the very last of the list (Tier 99)", () => {
    const dormantCustomer = {
      id: "dormant-1",
      customer_code: "CUS-000090",
      name: "Dormant Lead",
      created_at: "2026-12-23T00:00:00Z",
      workflow_state: { response_status: "dormant" },
    } as unknown as CustomerRow;

    const activeLead = {
      id: "active-1",
      customer_code: "CUS-000010",
      name: "Active Lead",
      created_at: "2026-01-01T00:00:00Z",
      workflow_state: { response_status: "active_responsive" },
    } as unknown as CustomerRow;

    expect(getCustomerDirectoryRank(dormantCustomer)).toBe(99);
    expect(getCustomerDirectoryRank(activeLead)).toBe(3);

    const sorted = [dormantCustomer, activeLead].sort((a, b) => compareCustomersForDirectory(a, b));
    expect(sorted.map((c) => c.id)).toEqual(["active-1", "dormant-1"]);
  });
});
