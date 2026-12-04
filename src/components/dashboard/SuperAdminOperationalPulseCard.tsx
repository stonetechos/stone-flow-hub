import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import {
  ArrowRight,
  Building2,
  ChevronDown,
  Clock,
  DollarSign,
  FileCheck2,
  ShieldCheck,
  TrendingUp,
  Truck,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toIndicDigits } from "@/lib/format";
import type { DashboardKpis } from "@/lib/dashboard/api";
import {
  buildOperationalPulseData,
  type PulseIconKey,
  type PulseSignalItem,
} from "./operational-pulse-signals";

interface SuperAdminOperationalPulseCardProps {
  kpis?: DashboardKpis;
  discrepancyCount?: number;
  vendorPromptCount?: number;
  dueLiabilities?: Array<{ name: string; amount: number; due_day_of_month?: number | null }>;
}

type PulseFilter = "all" | "strength" | "attention";

const PULSE_ICONS: Record<PulseIconKey, typeof TrendingUp> = {
  trending: TrendingUp,
  truck: Truck,
  dollar: DollarSign,
  file: FileCheck2,
  clock: Clock,
  building: Building2,
};

function PulseSignalRow({
  item,
  isExpanded,
  onToggle,
}: {
  item: PulseSignalItem;
  isExpanded: boolean;
  onToggle: () => void;
}) {
  const Icon = PULSE_ICONS[item.icon];
  const isAttention = item.kind === "attention";
  const isHighPriority = isAttention && item.priority === "high";

  const handleActionClick = (scrollToId: string) => {
    document.getElementById(scrollToId)?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div
      className={cn(
        "rounded-xl border transition-all duration-200 overflow-hidden",
        isAttention
          ? cn(
              "border-l-[3px] border-l-[#015474] dark:border-l-cyan-400",
              isExpanded
                ? "border-[#0891b2] bg-white dark:bg-[#053142] shadow-sm"
                : "border-[#b8dde7] dark:border-cyan-900/50 bg-[#f2fafc]/90 dark:bg-[#032431]/80 hover:border-[#006788] hover:bg-white dark:hover:bg-[#053142]",
            )
          : isExpanded
            ? "border-[#06b6d4] bg-white dark:bg-[#053142] shadow-sm"
            : "border-[#c9d1d4] dark:border-cyan-900/50 bg-white/80 dark:bg-[#032431]/75 hover:border-[#0891b2] hover:bg-white dark:hover:bg-[#053142]",
      )}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isExpanded}
        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-left cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <span
            className={cn(
              "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg",
              isAttention
                ? isHighPriority
                  ? "bg-[#015474] text-[#67e8f9] dark:bg-cyan-900 dark:text-cyan-200"
                  : "bg-[#e0f1f5] text-[#015474] dark:bg-cyan-950 dark:text-cyan-300"
                : "bg-[#cffafe]/80 text-[#006788] dark:bg-cyan-950/80 dark:text-cyan-300",
            )}
          >
            <Icon className="h-3.5 w-3.5" />
          </span>

          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold text-[#012b3c] dark:text-cyan-100 leading-snug break-words">
              {item.title}
            </div>
            <div className="mt-0.5 font-mono text-[11px] font-black text-[#006788] dark:text-cyan-300 tabular-nums">
              {item.metricBadge}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className={cn(
              "rounded-full px-2 py-0.5 font-mono text-[9.5px] font-black uppercase tracking-wider whitespace-nowrap",
              isAttention
                ? isHighPriority
                  ? "bg-[#015474] text-[#a5f3fc] dark:bg-cyan-500/20 dark:text-cyan-200"
                  : "bg-[#006788]/15 text-[#015474] dark:bg-cyan-900/60 dark:text-cyan-200"
                : "bg-[#e0f1f5] text-[#00597b] dark:bg-cyan-900/50 dark:text-cyan-200",
            )}
          >
            {item.statusTag}
          </span>
          <ChevronDown
            className={cn(
              "h-4 w-4 text-[#006788] dark:text-cyan-400 transition-transform duration-200",
              isExpanded && "rotate-180",
            )}
          />
        </div>
      </button>

      {isExpanded && (
        <div className="px-3.5 pb-3 pt-0.5 border-t border-[#e0f1f5] dark:border-cyan-900/40 bg-gradient-to-b from-[#f5fbfc]/70 to-white dark:from-[#042938]/50 dark:to-[#042431]">
          <p className="mt-2 text-[11.5px] text-[#355563] dark:text-cyan-200/80 leading-relaxed">
            {item.description}
          </p>
          <div className="mt-2.5 flex items-center justify-end">
            {item.scrollToId ? (
              <button
                type="button"
                onClick={() => handleActionClick(item.scrollToId!)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#e0f1f5] hover:bg-[#cbe7ee] dark:bg-cyan-900/60 dark:hover:bg-cyan-900 px-2.5 py-1 text-[10.5px] font-bold text-[#015474] dark:text-cyan-100 transition-colors cursor-pointer"
              >
                <span>{item.ctaLabel}</span>
                <ArrowRight className="h-3 w-3" />
              </button>
            ) : item.to ? (
              <Link
                to={item.to}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[10.5px] font-bold transition-colors",
                  isAttention
                    ? "bg-[#015474] hover:bg-[#006788] text-white dark:bg-cyan-600 dark:hover:bg-cyan-500"
                    : "bg-[#e0f1f5] hover:bg-[#cbe7ee] text-[#015474] dark:bg-cyan-900/60 dark:hover:bg-cyan-900 dark:text-cyan-100",
                )}
              >
                <span>{item.ctaLabel}</span>
                <ArrowRight className="h-3 w-3" />
              </Link>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}

export function SuperAdminOperationalPulseCard({
  kpis,
  discrepancyCount = 1,
}: SuperAdminOperationalPulseCardProps) {
  const { i18n } = useTranslation();
  const lang = i18n.language;
  const isHindi = lang === "hi";
  const isGujarati = lang === "gu";

  const [filter, setFilter] = useState<PulseFilter>("all");
  const [expandAll, setExpandAll] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({
    "profit-goal": true,
    "overdue-receivables": true,
  });

  const pulse = useMemo(
    () => buildOperationalPulseData({ kpis, discrepancyCount, lang }),
    [kpis, discrepancyCount, lang],
  );

  const toggleItem = (id: string) => {
    setExpandAll(false);
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleToggleExpandAll = () => {
    setExpandAll((prev) => !prev);
  };

  const isRowExpanded = (id: string) => expandAll || Boolean(expandedIds[id]);

  // SVG dual-ring geometry for the turquoise telemetry header pod
  const outerR = 23;
  const innerR = 16;
  const outerC = 2 * Math.PI * outerR;
  const innerC = 2 * Math.PI * innerR;
  const outerOffset = outerC * (1 - pulse.momentumHealthPct / 100);
  const innerOffset = innerC * (1 - pulse.queueControlPct / 100);

  const labels = {
    heading: isHindi
      ? "कार्यकारी इंटेलिजेंस · संचालन स्वास्थ्य और बाधाएं"
      : isGujarati
        ? "એક્ઝિક્યુટિવ ઇન્ટેલિજન્સ · ઓપરેશનલ સ્વાસ્થ્ય"
        : "Executive Intelligence · Operational Health & Bottlenecks",
    all: isHindi ? "सभी" : isGujarati ? "બધા" : "All",
    goingGood: isHindi ? "मजबूत प्रदर्शन" : isGujarati ? "મજબૂત પ્રદર્શન" : "Going Strong",
    attention: isHindi
      ? "ध्यान देने योग्य"
      : isGujarati
        ? "ધ્યાન આપવા યોગ્ય"
        : "Requiring Attention",
    expandAll: isHindi ? "सभी खोलें" : isGujarati ? "બધું ખોલો" : "Expand All",
    compact: isHindi ? "संक्षिप्त" : isGujarati ? "ટૂંકું" : "Compact",
    pulseScore: isHindi ? "पल्स" : isGujarati ? "પલ્સ" : "Pulse",
    profitChip: isHindi ? "लाभ लक्ष्य" : isGujarati ? "નફા લક્ષ્ય" : "Profit Goal",
    dispatchChip: isHindi ? "समय प्रेषण" : isGujarati ? "સમય ડિસ્પેચ" : "On-Time",
    marginChip: isHindi ? "मार्जिन" : isGujarati ? "માર્જિન" : "Margin",
    alertsChip: isHindi ? "सक्रिय अलर्ट" : isGujarati ? "સક્રિય અલર્ટ" : "Action Queue",
  };

  return (
    <section
      className={cn(
        "card-3d-milky relative overflow-hidden rounded-2xl p-4 sm:p-6 border border-[#c9d1d4] dark:border-cyan-900/60",
        "bg-gradient-to-br from-[#f8fcfd] via-[#eef8fa]/70 to-[#e0f1f5]/50 dark:from-[#031c26] dark:via-[#042431] dark:to-[#031b24]",
        "shadow-xs transition-all duration-300",
      )}
      aria-label="Super Admin Operational Pulse"
    >
      {/* Top Header + Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#c9d1d4]/70 dark:border-cyan-900/50 pb-3.5 mb-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#015474] to-[#006788] text-white shadow-xs">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <h2 className="font-display text-sm sm:text-base lg:text-lg font-black uppercase tracking-tight text-engraved-title break-words">
            {labels.heading}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Segmented Filter Pills */}
          <div className="inline-flex items-center rounded-xl bg-[#e0f1f5]/85 dark:bg-[#012b3c] p-0.5 border border-[#c9d1d4] dark:border-cyan-900/60">
            {(
              [
                {
                  id: "all" as const,
                  label: `${labels.all} (${toIndicDigits(pulse.strengths.length + pulse.attentions.length, lang)})`,
                },
                {
                  id: "strength" as const,
                  label: `${labels.goingGood} (${toIndicDigits(pulse.strengths.length, lang)})`,
                },
                {
                  id: "attention" as const,
                  label: `${labels.attention} (${toIndicDigits(pulse.attentions.length, lang)})`,
                },
              ] as const
            ).map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={cn(
                    "px-2.5 py-1 rounded-lg font-mono text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer",
                    active
                      ? "bg-[#015474] text-white shadow-xs dark:bg-cyan-600"
                      : "text-[#015474] dark:text-cyan-300 hover:bg-white/60 dark:hover:bg-cyan-950/60",
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleToggleExpandAll}
            className="px-2.5 py-1.5 rounded-xl border border-[#c9d1d4] dark:border-cyan-900/60 bg-white/80 dark:bg-[#012b3c] font-mono text-[10px] font-bold uppercase tracking-wider text-[#015474] dark:text-cyan-200 hover:bg-[#e0f1f5] dark:hover:bg-cyan-950 transition-colors cursor-pointer"
          >
            {expandAll ? labels.compact : labels.expandAll}
          </button>
        </div>
      </div>

      {/* Deep Turquoise Telemetry Strip */}
      <div className="rounded-xl bg-gradient-to-r from-[#012b3c] via-[#013b52] to-[#00506b] border border-[#006788]/50 p-3 sm:px-4 sm:py-3 mb-4 text-white shadow-[inset_0_1px_0_rgba(165,243,252,0.18)]">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="relative h-14 w-14 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 60 60" className="h-full w-full" aria-hidden="true">
                <circle
                  cx={30}
                  cy={30}
                  r={outerR}
                  fill="none"
                  stroke="rgba(34, 211, 238, 0.2)"
                  strokeWidth={4.5}
                />
                <circle
                  cx={30}
                  cy={30}
                  r={outerR}
                  fill="none"
                  stroke="#22d3ee"
                  strokeWidth={4.5}
                  strokeLinecap="round"
                  strokeDasharray={outerC}
                  strokeDashoffset={outerOffset}
                  transform="rotate(-90 30 30)"
                />
                <circle
                  cx={30}
                  cy={30}
                  r={innerR}
                  fill="none"
                  stroke="rgba(165, 243, 252, 0.18)"
                  strokeWidth={4}
                />
                <circle
                  cx={30}
                  cy={30}
                  r={innerR}
                  fill="none"
                  stroke="#67e8f9"
                  strokeWidth={4}
                  strokeLinecap="round"
                  strokeDasharray={innerC}
                  strokeDashoffset={innerOffset}
                  transform="rotate(-90 30 30)"
                />
              </svg>
              <span className="absolute font-display text-[11px] font-black text-white tabular-nums">
                {toIndicDigits(pulse.momentumHealthPct, lang)}%
              </span>
            </div>

            <div className="min-w-0">
              <div className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#67e8f9]">
                {labels.pulseScore}
              </div>
              <div className="font-display text-sm font-black tracking-tight text-white">
                {toIndicDigits(pulse.strengths.length, lang)} {labels.goingGood} ·{" "}
                {toIndicDigits(pulse.attentions.length, lang)} {labels.attention}
              </div>
            </div>
          </div>

          {/* 4 Quick Turquoise Telemetry Chips */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              {
                key: "profit",
                label: labels.profitChip,
                value: `${toIndicDigits(pulse.targetAchievedPct, lang)}%`,
                targetFilter: "strength" as const,
                targetId: "profit-goal",
              },
              {
                key: "dispatch",
                label: labels.dispatchChip,
                value: `${toIndicDigits(pulse.onTimeDispatchRate, lang)}%`,
                targetFilter: "strength" as const,
                targetId: "dispatch-velocity",
              },
              {
                key: "margin",
                label: labels.marginChip,
                value: `${toIndicDigits(pulse.grossMarginPct, lang)}%`,
                targetFilter: "strength" as const,
                targetId: "gross-margin",
              },
              {
                key: "alerts",
                label: labels.alertsChip,
                value: `${toIndicDigits(pulse.attentions.length, lang)}`,
                targetFilter: "attention" as const,
                targetId: "overdue-receivables",
              },
            ].map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={() => {
                  setFilter(chip.targetFilter);
                  setExpandedIds((prev) => ({ ...prev, [chip.targetId]: true }));
                }}
                className="rounded-lg bg-white/8 hover:bg-white/14 border border-cyan-300/20 px-2.5 py-1.5 text-left transition-colors cursor-pointer"
              >
                <div className="font-mono text-[9px] font-bold uppercase tracking-wider text-[#a5f3fc]/80 truncate">
                  {chip.label}
                </div>
                <div className="font-display text-sm font-black text-white tabular-nums">
                  {chip.value}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Interactive Columns */}
      <div
        className={cn(
          "grid gap-4 sm:gap-5 items-start",
          filter === "all" ? "grid-cols-1 lg:grid-cols-2" : "grid-cols-1",
        )}
      >
        {(filter === "all" || filter === "strength") && (
          <div className="rounded-xl p-3.5 sm:p-4 bg-[#e0f1f5]/50 dark:bg-[#02202c]/70 border border-[#c9d1d4] dark:border-cyan-900/50">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 rounded-full bg-[#06b6d4] shadow-[0_0_8px_#06b6d4]"
                />
                <h3 className="font-mono text-[11px] font-black uppercase tracking-[0.16em] text-[#015474] dark:text-cyan-200">
                  {labels.goingGood}
                </h3>
              </div>
              <span className="rounded-full bg-[#cffafe] dark:bg-cyan-900/70 px-2 py-0.5 font-mono text-[10px] font-black text-[#006788] dark:text-cyan-200 tabular-nums">
                {toIndicDigits(pulse.strengths.length, lang)}
              </span>
            </div>

            <div className="space-y-2">
              {pulse.strengths.map((item) => (
                <PulseSignalRow
                  key={item.id}
                  item={item}
                  isExpanded={isRowExpanded(item.id)}
                  onToggle={() => toggleItem(item.id)}
                />
              ))}
            </div>
          </div>
        )}

        {(filter === "all" || filter === "attention") && (
          <div className="rounded-xl p-3.5 sm:p-4 bg-[#d9eef4]/65 dark:bg-[#011c26]/85 border border-[#9fd4e3] dark:border-cyan-800/60">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 rounded-full bg-[#015474] dark:bg-cyan-400 shadow-[0_0_8px_#0891b2]"
                />
                <h3 className="font-mono text-[11px] font-black uppercase tracking-[0.16em] text-[#013b52] dark:text-cyan-100">
                  {labels.attention}
                </h3>
              </div>
              <span className="rounded-full bg-[#015474] dark:bg-cyan-600 px-2 py-0.5 font-mono text-[10px] font-black text-white tabular-nums">
                {toIndicDigits(pulse.attentions.length, lang)}
              </span>
            </div>

            <div className="space-y-2">
              {pulse.attentions.map((item) => (
                <PulseSignalRow
                  key={item.id}
                  item={item}
                  isExpanded={isRowExpanded(item.id)}
                  onToggle={() => toggleItem(item.id)}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
