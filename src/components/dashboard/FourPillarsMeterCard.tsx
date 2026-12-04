import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { toIndicDigits } from "@/lib/format";

export interface FourPillarsMetricsInput {
  profitPct: number;
  revenuePipelineInr: number;
  pipelineTargetInr?: number;
  outstandingInr: number;
  paymentsThisMonthInr?: number;
  ordersToStart: number;
  blockedSlabCount?: number;
}

export interface FourPillarsComputedMetrics {
  profitGoalPct: number;
  pipelinePct: number;
  collectionHealthPct: number;
  fulfilmentReadyPct: number;
  compositeScorePct: number;
}

const DEFAULT_PIPELINE_TARGET_INR = 5_000_000;
const MIN_RECEIVABLES_DENOMINATOR_INR = 500_000;

export function clampPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * Normalizes the four executive pillars to 0-100% ring progress values and a
 * composite health percentage for the concentric dial centerpiece.
 */
export function computeFourPillarsMetrics(
  input: FourPillarsMetricsInput,
): FourPillarsComputedMetrics {
  const profitGoalPct = clampPct(input.profitPct);

  const pipelineTarget =
    input.pipelineTargetInr && input.pipelineTargetInr > 0
      ? input.pipelineTargetInr
      : DEFAULT_PIPELINE_TARGET_INR;
  const pipelinePct =
    input.revenuePipelineInr <= 0 ? 0 : clampPct((input.revenuePipelineInr / pipelineTarget) * 100);

  const totalBook = Math.max(
    Math.max(0, input.revenuePipelineInr) + Math.max(0, input.paymentsThisMonthInr ?? 0),
    Math.max(0, input.outstandingInr),
    MIN_RECEIVABLES_DENOMINATOR_INR,
  );
  const collectionHealthPct =
    input.outstandingInr <= 0
      ? 100
      : clampPct((1 - Math.min(1, input.outstandingInr / totalBook)) * 100);

  const ordersCount = Math.max(0, input.ordersToStart);
  const blockedCount = Math.min(ordersCount, Math.max(0, input.blockedSlabCount ?? 0));
  const fulfilmentReadyPct =
    ordersCount <= 0 ? 100 : clampPct(((ordersCount - blockedCount) / ordersCount) * 100);

  const compositeScorePct = clampPct(
    (profitGoalPct + pipelinePct + collectionHealthPct + fulfilmentReadyPct) / 4,
  );

  return {
    profitGoalPct,
    pipelinePct,
    collectionHealthPct,
    fulfilmentReadyPct,
    compositeScorePct,
  };
}

export interface PillarRingItem {
  id: string;
  label: string;
  shortLabel: string;
  value: string;
  context: string;
  pct: number;
  icon: LucideIcon;
  to?: string;
  onClick?: () => void;
}

interface RingVisualSpec {
  radius: number;
  stroke: string;
  track: string;
  dotBg: string;
  badgeBg: string;
  badgeText: string;
}

// Stone Tech cohesive turquoise/cyan concentric ring palette (outer -> inner)
const TURQUOISE_RING_SPECS: readonly RingVisualSpec[] = [
  {
    radius: 88,
    stroke: "#38bdf8",
    track: "rgba(56, 189, 248, 0.17)",
    dotBg: "#38bdf8",
    badgeBg: "bg-[#e0f2fe] dark:bg-[#0c4a6e]/50",
    badgeText: "text-[#0369a1] dark:text-[#7dd3fc]",
  },
  {
    radius: 72,
    stroke: "#06b6d4",
    track: "rgba(6, 182, 212, 0.17)",
    dotBg: "#06b6d4",
    badgeBg: "bg-[#cffafe] dark:bg-[#164e63]/55",
    badgeText: "text-[#0e7490] dark:text-[#67e8f9]",
  },
  {
    radius: 56,
    stroke: "#14b8a6",
    track: "rgba(20, 184, 166, 0.18)",
    dotBg: "#14b8a6",
    badgeBg: "bg-[#ccfbf1] dark:bg-[#134e4a]/55",
    badgeText: "text-[#0f766e] dark:text-[#5eead4]",
  },
  {
    radius: 40,
    stroke: "#67e8f9",
    track: "rgba(103, 232, 249, 0.15)",
    dotBg: "#67e8f9",
    badgeBg: "bg-[#e0f1f5] dark:bg-[#083344]/60",
    badgeText: "text-[#015474] dark:text-[#a5f3fc]",
  },
];

interface FourPillarsMeterCardProps {
  pillars: PillarRingItem[];
  compositeScorePct: number;
  language: string;
  meterTitle: string;
  scoreCaption: string;
}

export function FourPillarsMeterCard({
  pillars,
  compositeScorePct,
  language,
  meterTitle,
  scoreCaption,
}: FourPillarsMeterCardProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const navigate = useNavigate();

  const activePillar = activeIndex !== null ? pillars[activeIndex] : null;
  const centerPct = activePillar ? activePillar.pct : compositeScorePct;
  const centerCaption = activePillar ? activePillar.shortLabel : scoreCaption;

  const activatePillar = (pillar: PillarRingItem) => {
    if (pillar.onClick) {
      pillar.onClick();
    } else if (pillar.to) {
      void navigate({ to: pillar.to });
    }
  };

  return (
    <div className="mt-4 sm:mt-6 rounded-2xl border border-[#c9d1d4] dark:border-cyan-900/50 bg-gradient-to-br from-[#e0f1f5]/65 via-[#f6fbfc]/90 to-[#d4ecf2]/55 dark:from-[#042431]/90 dark:via-[#031c26]/95 dark:to-[#042938]/90 p-3.5 sm:p-5 shadow-xs">
      <div className="grid grid-cols-1 md:grid-cols-[232px_minmax(0,1fr)] gap-4 sm:gap-6 items-center">
        {/* Left: Concentric 4-Ring Turquoise Meter */}
        <div className="flex flex-col items-center justify-center">
          <div className="relative flex flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-[#012b3c] via-[#013b52] to-[#00506b] p-3.5 sm:p-4 border border-[#006788]/50 shadow-[inset_0_1px_0_rgba(165,243,252,0.22),0_14px_28px_-12px_rgba(1,43,60,0.45)] w-full max-w-[232px]">
            <div className="relative h-[186px] w-[186px] sm:h-[200px] sm:w-[200px] flex items-center justify-center">
              <svg
                viewBox="0 0 216 216"
                className="h-full w-full overflow-visible"
                role="img"
                aria-label={`${meterTitle}: ${compositeScorePct}%`}
              >
                {pillars.slice(0, 4).map((pillar, index) => {
                  const spec = TURQUOISE_RING_SPECS[index] ?? TURQUOISE_RING_SPECS[0];
                  const circumference = 2 * Math.PI * spec.radius;
                  const clamped = clampPct(pillar.pct);
                  const dashOffset = circumference * (1 - clamped / 100);
                  const isHighlighted = activeIndex === index;
                  const isDimmed = activeIndex !== null && activeIndex !== index;

                  return (
                    <g
                      key={pillar.id}
                      className="cursor-pointer transition-opacity duration-200"
                      style={{ opacity: isDimmed ? 0.35 : 1 }}
                      onMouseEnter={() => setActiveIndex(index)}
                      onMouseLeave={() => setActiveIndex(null)}
                      onClick={() => activatePillar(pillar)}
                    >
                      {/* Background ring track */}
                      <circle
                        cx={108}
                        cy={108}
                        r={spec.radius}
                        fill="none"
                        stroke={spec.track}
                        strokeWidth={11}
                      />
                      {/* Active rounded progress arc starting at 12 o'clock */}
                      {clamped > 0 && (
                        <circle
                          cx={108}
                          cy={108}
                          r={spec.radius}
                          fill="none"
                          stroke={spec.stroke}
                          strokeWidth={isHighlighted ? 12 : 11}
                          strokeLinecap="round"
                          strokeDasharray={circumference}
                          strokeDashoffset={dashOffset}
                          transform="rotate(-90 108 108)"
                          className="transition-all duration-500 ease-out"
                          style={
                            isHighlighted
                              ? { filter: `drop-shadow(0 0 6px ${spec.stroke})` }
                              : undefined
                          }
                        />
                      )}
                    </g>
                  );
                })}
              </svg>

              {/* Center Score Readout matching the reference dial */}
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
                <div className="flex items-baseline justify-center font-display text-[26px] sm:text-[30px] font-black leading-none tracking-tight text-white tabular-nums">
                  <span>{toIndicDigits(centerPct, language)}</span>
                  <span className="ml-0.5 text-sm sm:text-base font-extrabold text-[#67e8f9]">
                    %
                  </span>
                </div>
                <span className="mt-1 font-mono text-[8.5px] sm:text-[9px] font-bold uppercase tracking-[0.16em] text-[#bae6fd]/90 max-w-[68px] leading-tight">
                  {centerCaption}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: 4 Color-Coded Turquoise Pillar Rows (matching the reference legend) */}
        <div className="flex flex-col gap-2 min-w-0">
          <div className="flex items-center justify-between gap-2 px-1 pb-0.5">
            <span className="font-mono text-[10px] font-black uppercase tracking-[0.18em] text-[#015474] dark:text-cyan-300">
              {meterTitle}
            </span>
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#006788] dark:text-cyan-400">
              {toIndicDigits(compositeScorePct, language)}% {scoreCaption}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2 min-w-0">
            {pillars.slice(0, 4).map((pillar, index) => {
              const spec = TURQUOISE_RING_SPECS[index] ?? TURQUOISE_RING_SPECS[0];
              const Icon = pillar.icon;
              const isActive = activeIndex === index;

              const rowContent = (
                <div
                  className={cn(
                    "group flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 sm:px-3.5 transition-all border text-left w-full min-w-0",
                    isActive
                      ? "border-[#006788] bg-white/95 dark:bg-[#053142] shadow-sm -translate-y-0.5"
                      : "border-[#c9d1d4]/90 dark:border-cyan-900/50 bg-white/70 dark:bg-[#032431]/75 hover:border-[#006788]/70 hover:bg-white/95 dark:hover:bg-[#053142]",
                  )}
                >
                  <div className="flex items-start sm:items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                    {/* Glowing Turquoise Ring Indicator Dot */}
                    <span
                      aria-hidden
                      className="mt-1 sm:mt-0 h-3 w-3 rounded-full shrink-0 ring-1 ring-[#015474]/25"
                      style={{
                        backgroundColor: spec.dotBg,
                        boxShadow: `0 0 8px ${spec.stroke}`,
                      }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Icon className="h-3.5 w-3.5 text-[#006788] dark:text-cyan-400 shrink-0" />
                        <span className="font-mono text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-[#015474] dark:text-cyan-200 leading-tight break-words">
                          {pillar.label}
                        </span>
                      </div>
                      <div className="mt-0.5 font-mono text-[10px] sm:text-[11px] font-semibold text-[#00597b] dark:text-cyan-300/80 leading-snug break-words">
                        {pillar.context}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right">
                      <div className="font-display text-sm sm:text-base font-black tabular-nums text-[#015474] dark:text-white leading-tight">
                        {pillar.value}
                      </div>
                      <span
                        className={cn(
                          "mt-0.5 inline-block rounded-full px-1.5 py-0.2 font-mono text-[9px] font-bold tabular-nums",
                          spec.badgeBg,
                          spec.badgeText,
                        )}
                      >
                        {toIndicDigits(clampPct(pillar.pct), language)}%
                      </span>
                    </div>
                    <ChevronRight className="h-3.5 w-3.5 text-[#006788]/70 dark:text-cyan-400/70 transition-transform group-hover:translate-x-0.5 shrink-0" />
                  </div>
                </div>
              );

              if (pillar.to) {
                return (
                  <Link
                    key={pillar.id}
                    to={pillar.to}
                    onMouseEnter={() => setActiveIndex(index)}
                    onMouseLeave={() => setActiveIndex(null)}
                    onFocus={() => setActiveIndex(index)}
                    onBlur={() => setActiveIndex(null)}
                    className="block min-w-0 focus:outline-none"
                  >
                    {rowContent}
                  </Link>
                );
              }

              return (
                <button
                  key={pillar.id}
                  type="button"
                  onClick={pillar.onClick}
                  onMouseEnter={() => setActiveIndex(index)}
                  onMouseLeave={() => setActiveIndex(null)}
                  onFocus={() => setActiveIndex(index)}
                  onBlur={() => setActiveIndex(null)}
                  className="block w-full min-w-0 cursor-pointer focus:outline-none text-left"
                >
                  {rowContent}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
