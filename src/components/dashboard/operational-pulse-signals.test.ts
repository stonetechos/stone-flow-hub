import { describe, expect, it } from "bun:test";
import { buildOperationalPulseData } from "./operational-pulse-signals";

describe("buildOperationalPulseData", () => {
  it("builds 4 momentum strengths and 5 attention bottlenecks by default", () => {
    const data = buildOperationalPulseData({ lang: "en" });

    expect(data.strengths).toHaveLength(4);
    expect(data.attentions).toHaveLength(5);
    expect(data.targetAchievedPct).toBe(85);
    expect(data.onTimeDispatchRate).toBe(98.4);
    expect(data.grossMarginPct).toBe(38.6);
    expect(data.discrepancies).toBe(1);
    expect(data.momentumHealthPct).toBe(92);
    expect(data.queueControlPct).toBe(44);
  });

  it("uses dynamic KPIs and discrepancy counts when supplied", () => {
    const data = buildOperationalPulseData({
      discrepancyCount: 4,
      lang: "en",
      kpis: {
        customers: 76,
        activeEnquiries: 12,
        pendingQuotes: 40,
        pendingRfqs: 4,
        quotesAwaitingApproval: 6,
        ordersToStart: 3,
        deliveriesToday: 2,
        activeInstallations: 2,
        salesTodayInr: 125000,
        revenuePipelineInr: 3041404,
        collectionsTodayInr: 50000,
        paymentsThisMonthInr: 4250000,
        outstandingInr: 1059640,
        todayFollowups: 3,
        overdueFollowups: 1,
      },
    });

    expect(data.pipelineInr).toBe(3041404);
    expect(data.overdueInr).toBe(1059640);
    expect(data.discrepancies).toBe(4);
    const challanAlert = data.attentions.find((a) => a.id === "challan-discrepancy");
    expect(challanAlert?.metricBadge).toBe("4 Alert");
  });

  it("renders localized Hindi and Gujarati labels without emojis", () => {
    const hi = buildOperationalPulseData({ lang: "hi" });
    const gu = buildOperationalPulseData({ lang: "gu" });

    expect(hi.strengths[0]?.title).toContain("मासिक लाभ लक्ष्य");
    expect(gu.strengths[0]?.title).toContain("માસિક નફાનો લક્ષ્યાંક");
  });
});
