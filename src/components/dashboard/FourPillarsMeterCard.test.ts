import { describe, expect, it } from "bun:test";
import { clampPct, computeFourPillarsMetrics } from "./FourPillarsMeterCard";

describe("FourPillarsMeterCard metrics", () => {
  it("clamps percentages cleanly between 0 and 100", () => {
    expect(clampPct(-12)).toBe(0);
    expect(clampPct(0)).toBe(0);
    expect(clampPct(44.4)).toBe(44);
    expect(clampPct(132)).toBe(100);
    expect(clampPct(Number.NaN)).toBe(0);
  });

  it("computes Live dashboard baseline pillar percentages and composite score", () => {
    const metrics = computeFourPillarsMetrics({
      profitPct: 44,
      revenuePipelineInr: 3_040_000,
      outstandingInr: 11_099,
      paymentsThisMonthInr: 0,
      ordersToStart: 3,
      blockedSlabCount: 2,
    });

    expect(metrics.profitGoalPct).toBe(44);
    expect(metrics.pipelinePct).toBe(61);
    expect(metrics.collectionHealthPct).toBe(100);
    expect(metrics.fulfilmentReadyPct).toBe(33);
    expect(metrics.compositeScorePct).toBe(60);
  });

  it("rewards clean collections and fully slab-allocated production queue with 100%", () => {
    const metrics = computeFourPillarsMetrics({
      profitPct: 120,
      revenuePipelineInr: 8_500_000,
      outstandingInr: 0,
      paymentsThisMonthInr: 1_500_000,
      ordersToStart: 4,
      blockedSlabCount: 0,
    });

    expect(metrics.profitGoalPct).toBe(100);
    expect(metrics.pipelinePct).toBe(100);
    expect(metrics.collectionHealthPct).toBe(100);
    expect(metrics.fulfilmentReadyPct).toBe(100);
    expect(metrics.compositeScorePct).toBe(100);
  });

  it("reduces collection health when overdue receivables are a high share of active book", () => {
    const metrics = computeFourPillarsMetrics({
      profitPct: 25,
      revenuePipelineInr: 2_000_000,
      outstandingInr: 1_000_000,
      paymentsThisMonthInr: 500_000,
      ordersToStart: 0,
      blockedSlabCount: 0,
    });

    expect(metrics.profitGoalPct).toBe(25);
    expect(metrics.pipelinePct).toBe(40);
    expect(metrics.collectionHealthPct).toBe(60);
    expect(metrics.fulfilmentReadyPct).toBe(100);
    expect(metrics.compositeScorePct).toBe(56);
  });
});
