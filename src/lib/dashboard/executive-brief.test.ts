import { describe, expect, it } from "bun:test";
import type { TFunction } from "i18next";
import type { ProcessedInsight } from "@/lib/insights/quality/pipeline";
import type { TaskRow } from "@/lib/tasks/api";
import { buildExecutiveBrief, splitRouteTarget, stripLeadingEmoji } from "./executive-brief";

const mockT = ((key: string, defaultOrOpts?: string | Record<string, unknown>) =>
  typeof defaultOrOpts === "string"
    ? defaultOrOpts
    : (defaultOrOpts?.defaultValue as string) || key) as unknown as TFunction;

describe("executive-brief", () => {
  it("strips pictographic emojis without eating leading numbers", () => {
    expect(stripLeadingEmoji("2 client follow-ups are overdue today.")).toBe(
      "2 client follow-ups are overdue today.",
    );
    expect(stripLeadingEmoji("🚩 Red Flag alert")).toBe("Red Flag alert");
    expect(stripLeadingEmoji("1 confirmed order requires slabs.")).toBe(
      "1 confirmed order requires slabs.",
    );
  });

  it("splits route URLs with query strings for TanStack Router links", () => {
    expect(splitRouteTarget("/quotes/q-123?action=assign-fulfilment")).toEqual({
      to: "/quotes/q-123",
      search: { action: "assign-fulfilment" },
    });
    expect(splitRouteTarget("/followups")).toEqual({ to: "/followups" });
  });

  it("builds grammatically correct singular/plural briefs with direct entity and task links", () => {
    const insights = [
      {
        id: "ins-1",
        source: "orderVendorAssignment",
        module: "Operations",
        kind: "risk",
        tone: "danger",
        confidence: 0.95,
        title: "Assign Fulfilment for Mehta Ornaments Pvt Ltd (Quote QUO-000046)",
        why: "Pending",
        action: {
          label: "Assign Live Stock / Partner · Mehta Ornaments Pvt Ltd",
          href: "/quotes/q-1?action=assign-fulfilment",
        },
        normalizedPriority: 98,
        generatedAt: "2026-12-05T00:00:00Z",
      },
      {
        id: "ins-2",
        source: "orderVendorAssignment",
        module: "Operations",
        kind: "risk",
        tone: "danger",
        confidence: 0.95,
        title: "Assign Fulfilment for Smit Panchal (Order SO-000012)",
        why: "Pending",
        action: {
          label: "Assign Live Stock / Partner · Smit Panchal",
          href: "/sales-orders/so-1?action=assign-fulfilment",
        },
        normalizedPriority: 96,
        generatedAt: "2026-12-05T00:00:00Z",
      },
    ] as unknown as ProcessedInsight[];

    const brief = buildExecutiveBrief({
      topInsights: insights,
      tasks: [{ id: "t-1", priority: "urgent" } as unknown as TaskRow],
      t: mockT,
      lang: "en",
      kpis: {
        customers: 10,
        activeEnquiries: 3,
        pendingQuotes: 4,
        pendingRfqs: 0,
        quotesAwaitingApproval: 0,
        ordersToStart: 2,
        deliveriesToday: 0,
        salesTodayInr: 0,
        revenuePipelineInr: 100000,
        collectionsTodayInr: 0,
        paymentsThisMonthInr: 0,
        outstandingInr: 0,
        todayFollowups: 1,
        overdueFollowups: 2,
        activeInstallations: 0,
      },
    });

    expect(brief[0]?.id).toBe("fulfilment-blocker");
    expect(brief[0]?.text).toBe(
      "2 confirmed orders require live stock slab reservation before cutting begins.",
    );
    expect(brief[0]?.entityLinks).toEqual([
      { label: "Mehta Ornaments Pvt Ltd", to: "/quotes/q-1?action=assign-fulfilment" },
      { label: "Smit Panchal", to: "/sales-orders/so-1?action=assign-fulfilment" },
    ]);
    expect(brief[0]?.to).toBe("/quotes/q-1?action=assign-fulfilment");

    expect(brief[1]?.id).toBe("overdue-followups");
    expect(brief[1]?.text).toBe("2 client follow-ups are overdue today.");
    expect(brief[1]?.to).toBe("/followups");

    expect(brief[2]?.id).toBe("urgent-tasks");
    expect(brief[2]?.text).toBe("1 task requires immediate attention.");
    expect(brief[2]?.to).toBe("/tasks");
  });
});
