/**
 * Stone Tech OS (STOS) — Quotation Terms & Delivery Timeline Manager
 *
 * Allows users to:
 * 1. Directly view and edit Quotation Terms & Conditions.
 * 2. Optionally insert standard Supply Only or Supply + Installation terms.
 * 3. Add or remove the client-supplied stone breakage liability waiver.
 * 4. Configure delivery timeline (days / date).
 * 5. Leave blank to omit terms from the Quotation PDF and WhatsApp message.
 */
import { useState, useEffect } from "react";
import { formatInr } from "@/lib/format";
import {
  type DealScope,
  type DeliveryTimelineMode,
  generateQuoteTerms,
  buildClientProvidedSlabBreakageTerm,
  hasClientBreakageDisclaimer,
  buildDeliveryTimelineTerm,
  hasEarlyPaymentDiscountDisclaimer,
  ensureTermsHaveEarlyPaymentOffer,
  stripEarlyPaymentOffer,
  EARLY_PAYMENT_DISCOUNT_DISCLAIMER,
  ADVANCE_PAYMENT_THRESHOLD_INR,
  hasUnderFiftyThousandMandatoryPayment,
  updatePaymentTermInTerms,
  buildPaymentTermsTerm,
  buildWallMuralPaymentTermsTerm,
  calculateHalfTimelineDays,
} from "@/lib/quotes/terms";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Calendar,
  Clock,
  ShieldCheck,
  AlertCircle,
  FileText,
  ShieldAlert,
  Sparkles,
  Trash2,
  ReceiptText,
} from "lucide-react";

export interface QuoteTermsManagerProps {
  terms: string;
  onChangeTerms: (terms: string) => void;
  dealScope: DealScope;
  onChangeDealScope?: (scope: DealScope) => void;
  totalAmount: number;
  initialTimelineDays?: string;
  initialDeliveryDate?: string;
  clientProvidedSlab?: boolean;
  onChangeClientProvidedSlab?: (clientProvided: boolean) => void;
  includePrepaymentOffer?: boolean;
  onChangeIncludePrepaymentOffer?: (include: boolean) => void;
  isCashDeal?: boolean;
  isWallMural?: boolean;
  onTimelineChange?: (timeline: {
    mode: DeliveryTimelineMode;
    days?: string;
    date?: string;
  }) => void;
  className?: string;
}

const COMMON_DAYS_CHIPS = ["7", "10", "15", "21", "30", "45"];

export function QuoteTermsManager({
  terms,
  onChangeTerms,
  dealScope,
  onChangeDealScope,
  totalAmount,
  initialTimelineDays = "15",
  initialDeliveryDate = "",
  clientProvidedSlab,
  onChangeClientProvidedSlab,
  includePrepaymentOffer,
  onChangeIncludePrepaymentOffer,
  isCashDeal = false,
  isWallMural = false,
  onTimelineChange,
  className = "",
}: QuoteTermsManagerProps) {
  const [timelineMode, setTimelineMode] = useState<DeliveryTimelineMode>(
    initialDeliveryDate ? "date" : "days",
  );
  const [days, setDays] = useState<string>(initialTimelineDays);
  const [date, setDate] = useState<string>(initialDeliveryDate);
  const [muralAdvPct, setMuralAdvPct] = useState<string>("40");
  const [muralMidPct, setMuralMidPct] = useState<string>("30");
  const [muralCompPct, setMuralCompPct] = useState<string>("30");
  const [muralMidDaysOverride, setMuralMidDaysOverride] = useState<string>("");
  const [isClientProvided, setIsClientProvided] = useState<boolean>(
    clientProvidedSlab ?? hasClientBreakageDisclaimer(terms),
  );
  const [isPrepaymentOffer, setIsPrepaymentOffer] = useState<boolean>(() => {
    if (includePrepaymentOffer !== undefined) return includePrepaymentOffer;
    return terms && terms.trim() ? hasEarlyPaymentDiscountDisclaimer(terms) : true;
  });

  // Sync external clientProvidedSlab prop changes without wiping custom terms
  useEffect(() => {
    if (clientProvidedSlab !== undefined && clientProvidedSlab !== isClientProvided) {
      setIsClientProvided(clientProvidedSlab);
    }
  }, [clientProvidedSlab, isClientProvided]);

  // Sync external includePrepaymentOffer prop changes
  useEffect(() => {
    if (includePrepaymentOffer !== undefined && includePrepaymentOffer !== isPrepaymentOffer) {
      setIsPrepaymentOffer(includePrepaymentOffer);
    }
  }, [includePrepaymentOffer, isPrepaymentOffer]);

  const isUnderFiftyThousand = totalAmount > 0 && totalAmount < ADVANCE_PAYMENT_THRESHOLD_INR;
  const hasTermsContent = Boolean(terms && terms.trim());
  const autoHalfDays = calculateHalfTimelineDays(days);
  const effectiveMuralMidDays =
    muralMidDaysOverride.trim() !== "" && Number(muralMidDaysOverride) > 0
      ? Math.round(Number(muralMidDaysOverride))
      : autoHalfDays;

  // Explicit user action to insert standard terms for selected scope
  const handleApplyStandardTerms = (scopeToApply: DealScope = dealScope) => {
    const generated = generateQuoteTerms({
      dealScope: scopeToApply,
      totalAmount,
      timelineMode,
      timelineDays: days,
      deliveryDate: date,
      clientProvidedSlab: isClientProvided,
      includePrepaymentOffer: isPrepaymentOffer,
      isCashDeal,
      isWallMural,
      muralPaymentSchedule: isWallMural
        ? {
            advancePct: Number(muralAdvPct) || 40,
            milestonePct: Number(muralMidPct) || 30,
            milestoneDays: effectiveMuralMidDays,
            completionPct: Number(muralCompPct) || 30,
          }
        : undefined,
    });

    onChangeTerms(generated);

    if (onTimelineChange) {
      onTimelineChange({
        mode: timelineMode,
        days,
        date,
      });
    }
  };

  const handleSyncMuralPaymentTerms = () => {
    const paymentTerm = buildWallMuralPaymentTermsTerm({
      timelineDays: days,
      advancePct: Number(muralAdvPct) || 40,
      milestonePct: Number(muralMidPct) || 30,
      milestoneDays: effectiveMuralMidDays,
      completionPct: Number(muralCompPct) || 30,
      includePrepaymentOffer: isPrepaymentOffer,
    });
    if (!terms || !terms.trim()) {
      handleApplyStandardTerms(dealScope);
      return;
    }
    onChangeTerms(updatePaymentTermInTerms(terms, paymentTerm));
  };

  const handleModeChange = (newMode: DeliveryTimelineMode) => {
    setTimelineMode(newMode);
    if (onTimelineChange) {
      onTimelineChange({
        mode: newMode,
        days,
        date,
      });
    }
  };

  const handleDaysChange = (newDays: string) => {
    setDays(newDays);
    if (onTimelineChange) {
      onTimelineChange({
        mode: "days",
        days: newDays,
        date,
      });
    }
  };

  const handleDateChange = (newDate: string) => {
    setDate(newDate);
    if (onTimelineChange) {
      onTimelineChange({
        mode: "date",
        days,
        date: newDate,
      });
    }
  };

  const handleScopeChange = (newScope: DealScope) => {
    if (onChangeDealScope) {
      onChangeDealScope(newScope);
    }
  };

  // Toggle disclaimer on existing terms without clearing custom edits
  const handleToggleClientSlab = (enable: boolean) => {
    setIsClientProvided(enable);
    if (onChangeClientProvidedSlab) {
      onChangeClientProvidedSlab(enable);
    }

    if (!terms || !terms.trim()) return;

    const disclaimerText = buildClientProvidedSlabBreakageTerm();
    const currentLines = terms
      .split("\n\n")
      .map((l) => l.trim())
      .filter(Boolean);

    if (enable) {
      // Prepend disclaimer if not present
      if (!hasClientBreakageDisclaimer(terms)) {
        const cleaned = currentLines.map((l) => l.replace(/^\d+[.)]\s*/, ""));
        const newTerms = [disclaimerText, ...cleaned]
          .map((t, idx) => `${idx + 1}. ${t}`)
          .join("\n\n");
        onChangeTerms(newTerms);
      }
    } else {
      // Remove disclaimer if present
      const filtered = currentLines.filter(
        (l) =>
          !l.toLowerCase().includes("client-supplied stone") &&
          !l.toLowerCase().includes("client's own risk"),
      );
      const cleaned = filtered.map((l) => l.replace(/^\d+[.)]\s*/, ""));
      const newTerms = cleaned.map((t, idx) => `${idx + 1}. ${t}`).join("\n\n");
      onChangeTerms(newTerms);
    }
  };

  // Toggle prepayment offer on existing terms without clearing custom edits
  const handleTogglePrepaymentOffer = (enable: boolean) => {
    setIsPrepaymentOffer(enable);
    if (onChangeIncludePrepaymentOffer) {
      onChangeIncludePrepaymentOffer(enable);
    }

    if (!terms || !terms.trim()) return;

    if (enable) {
      if (!hasEarlyPaymentDiscountDisclaimer(terms)) {
        const updated = ensureTermsHaveEarlyPaymentOffer(terms);
        onChangeTerms(updated);
      }
    } else {
      const updated = stripEarlyPaymentOffer(terms);
      onChangeTerms(updated);
    }
  };

  // Update only timeline clause in existing terms
  const handleUpdateTimelineInTerms = () => {
    const timelineTerm = buildDeliveryTimelineTerm(timelineMode, {
      timelineDays: days,
      deliveryDate: date,
    });
    const deliveryClause = `Delivery Timeline: ${timelineTerm}`;

    if (!terms || !terms.trim()) {
      handleApplyStandardTerms();
      return;
    }

    const lines = terms
      .split("\n\n")
      .map((l) => l.trim())
      .filter(Boolean);
    let updated = false;
    const remapped = lines.map((line) => {
      if (
        line.toLowerCase().includes("delivery timeline:") ||
        line.toLowerCase().includes("time duration to deliver")
      ) {
        updated = true;
        return deliveryClause;
      }
      return line.replace(/^\d+[.)]\s*/, "");
    });

    if (!updated) {
      remapped.splice(isClientProvided ? 1 : 0, 0, deliveryClause);
    }

    const renumbered = remapped.map((t, idx) => `${idx + 1}. ${t}`).join("\n\n");
    onChangeTerms(renumbered);
  };

  return (
    <div className={`rounded-lg border border-border bg-card p-4 space-y-4 shadow-xs ${className}`}>
      {/* Header & Badges */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/70 pb-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-600" />
          <h4 className="text-sm font-semibold text-foreground">
            Quotation Terms &amp; Conditions (Editable)
          </h4>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {hasTermsContent ? (
            <Badge
              variant="outline"
              className="bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/30 dark:text-emerald-300 text-[11px] gap-1"
            >
              Affixed to Quote &amp; PDF
            </Badge>
          ) : (
            <Badge
              variant="outline"
              className="bg-slate-50 text-slate-600 border-slate-300 text-[11px]"
            >
              No Terms (Minimal PDF)
            </Badge>
          )}

          {isPrepaymentOffer ? (
            <Badge
              variant="outline"
              className="bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/30 dark:text-emerald-300 text-[11px] font-medium"
            >
              100% Payment: 5% Discount
            </Badge>
          ) : (
            <Badge
              variant="outline"
              className="bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 text-[11px] font-medium"
            >
              Offer Removed (No Extra Discount)
            </Badge>
          )}

          {isWallMural ? (
            <Badge
              variant="outline"
              className="bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/30 dark:text-amber-300 text-[11px] font-semibold"
            >
              Wall Mural: {muralAdvPct || 40}% Adv + {muralMidPct || 30}% (
              {effectiveMuralMidDays ? `${effectiveMuralMidDays}d` : "Half Timeline"}) +{" "}
              {muralCompPct || 30}% Completion
            </Badge>
          ) : isUnderFiftyThousand ? (
            <Badge
              variant="outline"
              className="bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/30 dark:text-amber-300 text-[11px] gap-1 font-semibold"
            >
              <AlertCircle className="h-3 w-3" />
              Order &lt; ₹50k: 100% Mandatory Payment
            </Badge>
          ) : (
            <Badge
              variant="outline"
              className="bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/30 dark:text-blue-300 text-[11px]"
            >
              {dealScope === "supply_only"
                ? "Payment: 80% Adv + 20% Delivery"
                : "Payment: 50% Adv + 30% Del + 20% Install"}
            </Badge>
          )}

          {isClientProvided && (
            <Badge
              variant="outline"
              className="bg-purple-50 text-purple-800 border-purple-300 dark:bg-purple-950/30 dark:text-purple-300 text-[11px] gap-1 font-semibold"
            >
              <ShieldAlert className="h-3 w-3 text-purple-700" />
              Breakage Disclaimer Active
            </Badge>
          )}
        </div>
      </div>

      {/* Row 1: Deal Scope & Delivery Timeline Selector */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Deal Scope Selector */}
        <div className="space-y-1.5">
          <Label className="text-xs font-medium text-muted-foreground">Deal Scope</Label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleScopeChange("supply_only")}
              className={`px-3 py-1.5 rounded-md text-xs font-medium border text-center transition-colors cursor-pointer ${
                dealScope === "supply_only"
                  ? "bg-primary text-primary-foreground border-primary shadow-xs"
                  : "bg-muted/30 hover:bg-muted text-muted-foreground border-border"
              }`}
            >
              Supply Only (80/20)
            </button>
            <button
              type="button"
              onClick={() => handleScopeChange("supply_and_installation")}
              className={`px-3 py-1.5 rounded-md text-xs font-medium border text-center transition-colors cursor-pointer ${
                dealScope === "supply_and_installation"
                  ? "bg-primary text-primary-foreground border-primary shadow-xs"
                  : "bg-muted/30 hover:bg-muted text-muted-foreground border-border"
              }`}
            >
              Supply + Install (50/30/20)
            </button>
          </div>
          <p className="text-[10px] text-muted-foreground">
            {dealScope === "supply_and_installation"
              ? "Installation includes scaffolding, workable wall surface inspection, and 50/30/20 payment terms."
              : "Supply only includes product dispatch, natural variation, non-returnable policy, and 80/20 payment terms."}
          </p>
        </div>

        {/* Delivery Timeline Mode & Input */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-medium text-muted-foreground">
              Delivery / Dispatch Timeline
            </Label>
            <div className="inline-flex rounded-md border border-border p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => handleModeChange("days")}
                className={`px-2 py-0.5 rounded text-xs font-medium transition-colors cursor-pointer flex items-center gap-1 ${
                  timelineMode === "days"
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Clock className="h-3 w-3" />
                Days
              </button>
              <button
                type="button"
                onClick={() => handleModeChange("date")}
                className={`px-2 py-0.5 rounded text-xs font-medium transition-colors cursor-pointer flex items-center gap-1 ${
                  timelineMode === "date"
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Calendar className="h-3 w-3" />
                On or Before Date
              </button>
            </div>
          </div>

          {timelineMode === "days" ? (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Input
                  value={days}
                  onChange={(e) => handleDaysChange(e.target.value)}
                  placeholder="e.g. 15 or 15-20 working days"
                  className="h-8 text-xs font-medium"
                />
                <span className="text-xs text-muted-foreground shrink-0">days</span>
                {hasTermsContent && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleUpdateTimelineInTerms}
                    className="h-8 text-[11px] shrink-0 cursor-pointer"
                    title="Update only the delivery timeline line in the terms below"
                  >
                    Sync to Terms
                  </Button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] text-muted-foreground mr-1">Quick chips:</span>
                {COMMON_DAYS_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => handleDaysChange(chip)}
                    className={`px-2 py-0.5 rounded text-[11px] font-mono border transition-colors cursor-pointer ${
                      days === chip
                        ? "bg-primary/10 text-primary border-primary font-bold"
                        : "bg-muted/40 text-muted-foreground border-border hover:bg-muted"
                    }`}
                  >
                    {chip}d
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Input
                  type="date"
                  value={date}
                  onChange={(e) => handleDateChange(e.target.value)}
                  className="h-8 text-xs font-medium"
                />
                {hasTermsContent && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleUpdateTimelineInTerms}
                    className="h-8 text-[11px] shrink-0 cursor-pointer"
                    title="Update only the delivery timeline date in the terms below"
                  >
                    Sync to Terms
                  </Button>
                )}
              </div>
              <p className="text-[10px] text-muted-foreground">
                Sets term to &quot;Completed on or before [Date]&quot;.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Client Stone Sourcing & Breakage Clause Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-md border border-border/70 bg-muted/20 px-3 py-2 text-xs">
        <div className="flex items-center gap-2">
          <ShieldAlert
            className={`h-4 w-4 shrink-0 ${isClientProvided ? "text-purple-600" : "text-muted-foreground"}`}
          />
          <div>
            <span className="font-semibold text-foreground">
              Client-Supplied Stone / Slab Scope
            </span>
            <span className="text-[11px] text-muted-foreground ml-1.5 hidden sm:inline">
              (Affixes Priority Term #1: Stone breakage &amp; cracking liability waiver during CNC
              carving &amp; transit)
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 self-end sm:self-auto">
          <button
            type="button"
            onClick={() => handleToggleClientSlab(!isClientProvided)}
            className={`text-xs px-2.5 py-1 rounded font-medium border transition-colors cursor-pointer flex items-center gap-1.5 ${
              isClientProvided
                ? "bg-purple-700 text-white border-purple-700 shadow-2xs font-semibold"
                : "bg-background text-muted-foreground border-border hover:bg-muted"
            }`}
          >
            {isClientProvided ? "Disclaimer Active" : "Add Breakage Disclaimer"}
          </button>
        </div>
      </div>

      {/* Prepayment Incentive Offer (5% Off + Shree Yantra) Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-md border border-border/70 bg-muted/20 px-3 py-2 text-xs">
        <div className="flex items-center gap-2">
          <Sparkles
            className={`h-4 w-4 shrink-0 ${isPrepaymentOffer ? "text-emerald-600" : "text-muted-foreground"}`}
          />
          <div>
            <span className="font-semibold text-foreground">
              Prepayment Privilege Offer (5% Instant Discount + Complimentary Shree Yantra)
            </span>
            <span className="text-[11px] text-muted-foreground ml-1.5 hidden sm:inline">
              (Toggle off when you have already given a custom discount to suppress further
              discounting)
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 self-end sm:self-auto">
          <button
            type="button"
            onClick={() => handleTogglePrepaymentOffer(!isPrepaymentOffer)}
            className={`text-xs px-2.5 py-1 rounded font-medium border transition-colors cursor-pointer flex items-center gap-1.5 ${
              isPrepaymentOffer
                ? "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600 shadow-2xs font-semibold"
                : "bg-background text-muted-foreground border-border hover:bg-muted"
            }`}
          >
            {isPrepaymentOffer ? "Offer Active (5% Off + Yantra)" : "Offer Removed / Disabled"}
          </button>
        </div>
      </div>

      {/* Cash Deal Notice */}
      {isCashDeal && (
        <div className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50/70 dark:bg-emerald-950/20 px-3 py-2 text-xs text-emerald-900 dark:text-emerald-200">
          <ReceiptText className="h-4 w-4 shrink-0 text-emerald-600" />
          <div>
            <span className="font-semibold">Cash Deal (Challan Only):</span> Tax is completely
            excluded from quotes. Statutory terms automatically state:{" "}
            <span className="font-medium italic">
              &quot;Taxes: GST will be applicable once the invoice is processed.&quot;
            </span>
          </div>
        </div>
      )}

      {/* Wall Mural Editable Payment Schedule (40% / 30% / 30%) */}
      {isWallMural && (
        <div className="rounded-md border border-amber-300/80 bg-amber-50/60 dark:bg-amber-950/20 p-3 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-semibold text-amber-950 dark:text-amber-200">
                Wall Mural Payment Terms (Editable)
              </span>
              <span className="text-[11px] text-amber-800/90 dark:text-amber-300/80 ml-1.5">
                Default: 40% advance, 30% in next half-timeline days (rounded off), 30% on
                completion
              </span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleSyncMuralPaymentTerms}
              className="h-7 text-[11px] font-semibold bg-white dark:bg-slate-900 border-amber-400 hover:bg-amber-100 cursor-pointer"
            >
              Sync Payment Terms
            </Button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div>
              <label className="text-[10px] text-muted-foreground">Advance (%)</label>
              <Input
                type="number"
                min="0"
                max="100"
                value={muralAdvPct}
                onChange={(e) => setMuralAdvPct(e.target.value)}
                className="mt-0.5 h-7 text-xs font-mono bg-background"
              />
            </div>
            <div>
              <label className="text-[10px] text-muted-foreground">Mid-Timeline (%)</label>
              <Input
                type="number"
                min="0"
                max="100"
                value={muralMidPct}
                onChange={(e) => setMuralMidPct(e.target.value)}
                className="mt-0.5 h-7 text-xs font-mono bg-background"
              />
            </div>
            <div>
              <label className="text-[10px] text-muted-foreground">
                Next Days {autoHalfDays ? `(Half: ${autoHalfDays}d)` : ""}
              </label>
              <Input
                type="number"
                min="1"
                placeholder={autoHalfDays ? String(autoHalfDays) : "e.g. 8"}
                value={muralMidDaysOverride}
                onChange={(e) => setMuralMidDaysOverride(e.target.value)}
                className="mt-0.5 h-7 text-xs font-mono bg-background"
              />
            </div>
            <div>
              <label className="text-[10px] text-muted-foreground">On Completion (%)</label>
              <Input
                type="number"
                min="0"
                max="100"
                value={muralCompPct}
                onChange={(e) => setMuralCompPct(e.target.value)}
                className="mt-0.5 h-7 text-xs font-mono bg-background"
              />
            </div>
          </div>
        </div>
      )}

      {/* Action Toolbar to Insert / Clear Terms */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border/60">
        <Label className="text-xs font-medium text-foreground flex items-center gap-1.5">
          <FileText className="h-3.5 w-3.5 text-primary" />
          Editable Terms Text
        </Label>
        <div className="flex flex-wrap items-center gap-1.5">
          {isWallMural && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleApplyStandardTerms(dealScope)}
              className="h-7 text-xs gap-1 cursor-pointer bg-amber-50/70 border-amber-300 text-amber-900 hover:bg-amber-100"
              title="Populate Wall Mural terms with 40% advance, 30% mid-timeline, 30% on completion"
            >
              Insert Wall Mural Terms (40/30/30)
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleApplyStandardTerms("supply_only")}
            className="h-7 text-xs gap-1 cursor-pointer bg-muted/30 hover:bg-muted"
            title={
              isUnderFiftyThousand
                ? "Populate standard Supply Only terms with 100% mandatory payment"
                : "Populate standard Supply Only terms with 80/20 payment"
            }
          >
            {isUnderFiftyThousand
              ? "Insert Supply Terms (100% Mandatory)"
              : "Insert Supply Terms (80/20)"}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleApplyStandardTerms("supply_and_installation")}
            className="h-7 text-xs gap-1 cursor-pointer bg-muted/30 hover:bg-muted"
            title={
              isUnderFiftyThousand
                ? "Populate standard Supply + Installation terms with 100% mandatory payment"
                : "Populate standard Supply + Installation terms with 50/30/20 payment"
            }
          >
            {isUnderFiftyThousand
              ? "Insert Supply + Install Terms (100% Mandatory)"
              : "Insert Supply + Install Terms (50/30/20)"}
          </Button>
          {hasTermsContent && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onChangeTerms("")}
              className="h-7 text-xs gap-1 text-muted-foreground hover:text-destructive hover:bg-destructive/10 cursor-pointer"
              title="Clear all terms (leaves quote PDF clean and minimal)"
            >
              <Trash2 className="h-3 w-3" />
              Clear Terms
            </Button>
          )}
        </div>
      </div>

      {/* Warning banner when order is under ₹50k but terms do not have 100% mandatory payment */}
      {isUnderFiftyThousand && hasTermsContent && !hasUnderFiftyThousandMandatoryPayment(terms) && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50/80 dark:bg-amber-950/30 p-2.5 text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              <strong>Complete Order Under ₹50,000 ({formatInr(totalAmount)}):</strong> 100% payment
              is mandatory for placing the order.
            </span>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              const paymentTerm = buildPaymentTermsTerm(dealScope, totalAmount, isPrepaymentOffer);
              const updated = updatePaymentTermInTerms(terms, paymentTerm);
              onChangeTerms(updated);
            }}
            className="h-7 text-[11px] font-semibold bg-white dark:bg-slate-900 border-amber-400 hover:bg-amber-100 shrink-0 cursor-pointer text-amber-900 dark:text-amber-100"
          >
            Apply 100% Mandatory Payment
          </Button>
        </div>
      )}

      {/* Terms & Conditions Textarea */}
      <div className="space-y-1.5">
        <Textarea
          rows={8}
          value={terms ?? ""}
          onChange={(e) => onChangeTerms(e.target.value)}
          placeholder="Terms & Conditions are optional. Leave blank to omit terms from the quotation PDF & WhatsApp, or click one of the buttons above to insert standard polished terms..."
          className="text-xs font-mono leading-relaxed bg-muted/10 border-border focus:bg-background"
        />
        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
          <span>
            {hasTermsContent
              ? "Directly editable — what is written above is exactly what prints on the quotation PDF and WhatsApp."
              : "No terms affixed. Quotation PDF will be clean and minimal without legal bullet points."}
          </span>
          <span>Order Value: {formatInr(totalAmount)}</span>
        </div>
      </div>
    </div>
  );
}
