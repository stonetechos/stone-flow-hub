import { useState, useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  ChevronDown,
  Check,
  Loader2,
  Sparkles,
  UserX,
  UserCheck,
  AlertTriangle,
  MessageCircle,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  CUSTOMER_RESPONSE_STATUS_CONFIG,
  getCustomerResponseStatus,
  getCustomerStatusNotificationInfo,
  getCustomerResponseStatusLabel,
  type CustomerResponseStatus,
} from "@/lib/customers/crm-status";
import { updateCustomerCrmStatus } from "@/lib/customers/api";
import { qk } from "@/lib/query-keys";
import { toUserMessage } from "@/lib/errors";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { StatusWhatsappNotificationDialog } from "./StatusWhatsappNotificationDialog";

export interface CustomerResponseStatusSelectProps {
  customerId: string;
  customerName?: string;
  contactPerson?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  salesperson?: string | null;
  companyName?: string | null;
  balanceDue?: number | null;
  isActive?: boolean;
  workflowState?: unknown;
  externalRef?: unknown;
  size?: "sm" | "default";
  variant?: "badge" | "button";
  showNotificationStatus?: boolean;
}

export function CustomerResponseStatusSelect({
  customerId,
  customerName,
  contactPerson,
  phone,
  whatsapp,
  salesperson,
  companyName,
  balanceDue,
  isActive = true,
  workflowState,
  externalRef,
  size = "sm",
  variant = "badge",
  showNotificationStatus = true,
}: CustomerResponseStatusSelectProps) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [waDialogOpen, setWaDialogOpen] = useState(false);
  const [isMobileTouch, setIsMobileTouch] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 767px), (pointer: coarse)");
    const update = () => setIsMobileTouch(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);

  const currentStatus = getCustomerResponseStatus({
    is_active: isActive,
    workflow_state: workflowState,
    external_ref: externalRef,
  });

  const [pendingStatus, setPendingStatus] = useState<CustomerResponseStatus>(currentStatus);

  const config =
    CUSTOMER_RESPONSE_STATUS_CONFIG[currentStatus] ??
    CUSTOMER_RESPONSE_STATUS_CONFIG.active_responsive;

  const notifInfo = getCustomerStatusNotificationInfo({
    is_active: isActive,
    workflow_state: workflowState,
    external_ref: externalRef,
  });

  const mutation = useMutation({
    mutationFn: (newStatus: CustomerResponseStatus) =>
      updateCustomerCrmStatus({
        customerId,
        response_status: newStatus,
      }),
    onSuccess: (updated, newStatus) => {
      const effStatus = getCustomerResponseStatus(updated);
      const newConfig = CUSTOMER_RESPONSE_STATUS_CONFIG[effStatus];
      const localizedLabel = getCustomerResponseStatusLabel(effStatus, i18n.language);
      toast.success(
        customerName
          ? `${customerName} marked as "${localizedLabel}"`
          : `Status updated to "${localizedLabel}"`,
      );
      void qc.invalidateQueries({ queryKey: qk.customers.byId(customerId) });
      void qc.invalidateQueries({ queryKey: qk.customers.all });
      void qc.invalidateQueries({ queryKey: ["hub", "customer", customerId] });
      void qc.invalidateQueries({ queryKey: ["customer-pending-followups", customerId] });
      void qc.invalidateQueries({ queryKey: ["customer-followups-history", customerId] });
      void qc.invalidateQueries({ queryKey: ["followups"] });
      setOpen(false);

      // Open WhatsApp notification dialog to prompt staff to notify customer
      setPendingStatus(newStatus);
      setWaDialogOpen(true);
    },
    onError: (err) => {
      toast.error(toUserMessage(err));
    },
  });

  const toggleActiveMutation = useMutation({
    mutationFn: (newActive: boolean) =>
      updateCustomerCrmStatus({
        customerId,
        is_active: newActive,
        response_status: newActive ? "active_responsive" : "inactive_no_response",
      }),
    onSuccess: (updated) => {
      toast.success(
        updated.is_active
          ? `${customerName ?? "Customer"} marked Active`
          : `${customerName ?? "Customer"} marked Inactive`,
      );
      void qc.invalidateQueries({ queryKey: qk.customers.byId(customerId) });
      void qc.invalidateQueries({ queryKey: qk.customers.all });
      void qc.invalidateQueries({ queryKey: ["hub", "customer", customerId] });
    },
    onError: (err) => {
      toast.error(toUserMessage(err));
    },
  });

  return (
    <>
      <div className="inline-flex flex-col items-start gap-1 max-w-full w-full sm:w-auto">
        {isMobileTouch ? (
          <>
            {variant === "badge" ? (
              <button
                type="button"
                disabled={mutation.isPending || toggleActiveMutation.isPending}
                onClick={(e) => {
                  e.stopPropagation();
                  setOpen(true);
                }}
                className={cn(
                  "inline-flex w-full sm:w-auto max-w-full items-center justify-between gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold shadow-2xs transition-all focus:outline-hidden touch-manipulation cursor-pointer",
                  config.badgeTone,
                  size === "sm" ? "min-h-[30px] text-[11px]" : "min-h-[34px] text-xs",
                )}
              >
                <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                  {mutation.isPending ? (
                    <Loader2 className="h-3 w-3 animate-spin text-current shrink-0" />
                  ) : (
                    <span className={cn("h-2 w-2 rounded-full shrink-0", config.dotColor)} />
                  )}
                  <span className="truncate">
                    {getCustomerResponseStatusLabel(currentStatus, i18n.language, true)}
                  </span>
                </span>
                <ChevronDown className="h-3.5 w-3.5 opacity-60 shrink-0" />
              </button>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={mutation.isPending || toggleActiveMutation.isPending}
                onClick={(e) => {
                  e.stopPropagation();
                  setOpen(true);
                }}
                className={cn(
                  "gap-1.5 font-semibold w-full sm:w-auto max-w-full justify-between touch-manipulation cursor-pointer",
                  config.tone,
                )}
              >
                <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                  {mutation.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                  ) : (
                    <span className={cn("h-2 w-2 rounded-full shrink-0", config.dotColor)} />
                  )}
                  <span className="truncate">
                    {getCustomerResponseStatusLabel(currentStatus, i18n.language, true)}
                  </span>
                </span>
                <ChevronDown className="h-3.5 w-3.5 opacity-60 shrink-0" />
              </Button>
            )}

            <Dialog open={open} onOpenChange={setOpen}>
              <DialogContent className="w-[92vw] max-w-sm rounded-2xl p-4 max-h-[82vh] overflow-y-auto">
                <DialogHeader className="pb-2 border-b text-left">
                  <DialogTitle className="text-sm font-bold">
                    {t("crm.clientResponseStatus", "Client Response Status")}
                  </DialogTitle>
                </DialogHeader>
                <div className="space-y-1.5 py-2">
                  {(Object.keys(CUSTOMER_RESPONSE_STATUS_CONFIG) as CustomerResponseStatus[]).map(
                    (statusKey) => {
                      const item = CUSTOMER_RESPONSE_STATUS_CONFIG[statusKey];
                      const isSelected = currentStatus === statusKey;
                      return (
                        <button
                          key={statusKey}
                          type="button"
                          onClick={() => mutation.mutate(statusKey)}
                          className={cn(
                            "w-full flex items-start gap-2.5 rounded-xl border p-2.5 text-left text-xs transition-colors min-h-[44px] touch-manipulation",
                            isSelected
                              ? "border-cyan-500 bg-cyan-50/90 font-bold text-cyan-950"
                              : "border-border/60 bg-background hover:bg-muted/40",
                          )}
                        >
                          <span
                            className={cn("mt-1 h-2.5 w-2.5 rounded-full shrink-0", item.dotColor)}
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold">
                                {getCustomerResponseStatusLabel(statusKey, i18n.language)}
                              </span>
                              {isSelected && <Check className="h-4 w-4 text-cyan-700 shrink-0" />}
                            </div>
                            <p className="mt-0.5 text-[11px] text-muted-foreground leading-snug font-normal">
                              {item.description}
                            </p>
                          </div>
                        </button>
                      );
                    },
                  )}
                </div>
                <div className="pt-2 border-t space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      setPendingStatus(currentStatus);
                      setWaDialogOpen(true);
                    }}
                    className="w-full flex items-center justify-center gap-2 rounded-xl p-2.5 text-xs font-semibold text-[#015474] bg-[#e0f1f5]/80 min-h-[42px] touch-manipulation"
                  >
                    <MessageCircle className="h-4 w-4 text-[#006788]" />
                    <span>{t("crm.sendWhatsappStatusUpdate", "Send WhatsApp Status Update")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleActiveMutation.mutate(!isActive)}
                    className="w-full flex items-center justify-center gap-2 rounded-xl border p-2.5 text-xs font-medium min-h-[42px] touch-manipulation"
                  >
                    {isActive ? (
                      <>
                        <UserX className="h-4 w-4 text-slate-500" />
                        <span>
                          {t("crm.markInactive", "Mark Account Inactive (Archive response)")}
                        </span>
                      </>
                    ) : (
                      <>
                        <UserCheck className="h-4 w-4 text-[#006788]" />
                        <span>{t("crm.reactivateAccount", "Reactivate Client Account")}</span>
                      </>
                    )}
                  </button>
                </div>
              </DialogContent>
            </Dialog>
          </>
        ) : (
          <DropdownMenu modal={true} open={open} onOpenChange={setOpen}>
            <DropdownMenuTrigger asChild>
              {variant === "badge" ? (
                <button
                  type="button"
                  disabled={mutation.isPending || toggleActiveMutation.isPending}
                  onClick={(e) => e.stopPropagation()}
                  className={cn(
                    "inline-flex max-w-full items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold shadow-2xs transition-all hover:opacity-90 hover:ring-2 hover:ring-teal-500/20 focus:outline-hidden touch-manipulation cursor-pointer",
                    config.badgeTone,
                    size === "sm" ? "h-6 text-[11px]" : "h-7 text-xs",
                  )}
                  title={`Customer status: ${getCustomerResponseStatusLabel(currentStatus, i18n.language)}. Click to change.`}
                >
                  {mutation.isPending ? (
                    <Loader2 className="h-3 w-3 animate-spin text-current shrink-0" />
                  ) : (
                    <span className={cn("h-2 w-2 rounded-full shrink-0", config.dotColor)} />
                  )}
                  <span className="truncate">
                    {getCustomerResponseStatusLabel(currentStatus, i18n.language, true)}
                  </span>
                  <ChevronDown className="h-3 w-3 opacity-60 shrink-0" />
                </button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={mutation.isPending || toggleActiveMutation.isPending}
                  onClick={(e) => e.stopPropagation()}
                  className={cn(
                    "gap-1.5 font-semibold max-w-full touch-manipulation cursor-pointer",
                    config.tone,
                  )}
                  title={`Customer status: ${getCustomerResponseStatusLabel(currentStatus, i18n.language)}. Click to change.`}
                >
                  {mutation.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                  ) : (
                    <span className={cn("h-2 w-2 rounded-full shrink-0", config.dotColor)} />
                  )}
                  <span className="truncate">
                    {getCustomerResponseStatusLabel(currentStatus, i18n.language, true)}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 opacity-60 shrink-0" />
                </Button>
              )}
            </DropdownMenuTrigger>

            <DropdownMenuContent
              align="start"
              sideOffset={6}
              collisionPadding={12}
              className="w-80 max-h-[min(var(--radix-dropdown-menu-content-available-height,70vh),480px)] overflow-y-auto p-1.5 z-50"
            >
              <DropdownMenuLabel className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                <span>{t("crm.clientResponseStatus", "Client Response Status")}</span>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />

              {(Object.keys(CUSTOMER_RESPONSE_STATUS_CONFIG) as CustomerResponseStatus[]).map(
                (statusKey) => {
                  const item = CUSTOMER_RESPONSE_STATUS_CONFIG[statusKey];
                  const isSelected = currentStatus === statusKey;
                  return (
                    <DropdownMenuItem
                      key={statusKey}
                      onSelect={() => mutation.mutate(statusKey)}
                      className={cn(
                        "flex items-start gap-2.5 rounded-md p-2 text-xs cursor-pointer min-h-[38px] touch-manipulation",
                        isSelected && "bg-cyan-50/80 font-bold text-cyan-950",
                      )}
                    >
                      <span className={cn("mt-1 h-2 w-2 rounded-full shrink-0", item.dotColor)} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold">
                            {getCustomerResponseStatusLabel(statusKey, i18n.language)}
                          </span>
                          {isSelected && <Check className="h-3.5 w-3.5 text-cyan-700" />}
                        </div>
                        <p className="mt-0.5 text-[10px] text-muted-foreground leading-snug font-normal">
                          {item.description}
                        </p>
                      </div>
                    </DropdownMenuItem>
                  );
                },
              )}

              <DropdownMenuSeparator />

              {/* Quick action to open WhatsApp dialog for current status */}
              <DropdownMenuItem
                onSelect={() => {
                  setPendingStatus(currentStatus);
                  setWaDialogOpen(true);
                }}
                className="flex items-center gap-2 p-2 text-xs cursor-pointer min-h-[36px] touch-manipulation text-[#015474] bg-[#e0f1f5]/70 font-medium"
              >
                <MessageCircle className="h-3.5 w-3.5 text-[#006788]" />
                <span>{t("crm.sendWhatsappStatusUpdate", "Send WhatsApp Status Update")}</span>
              </DropdownMenuItem>

              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                {t("crm.accountDirectoryStatus", "Account Directory Status")}
              </DropdownMenuLabel>
              <DropdownMenuItem
                onSelect={() => toggleActiveMutation.mutate(!isActive)}
                className="flex items-center gap-2 p-2 text-xs cursor-pointer min-h-[36px] touch-manipulation"
              >
                {isActive ? (
                  <>
                    <UserX className="h-3.5 w-3.5 text-slate-500" />
                    <span>{t("crm.markInactive", "Mark Account Inactive (Archive response)")}</span>
                  </>
                ) : (
                  <>
                    <UserCheck className="h-3.5 w-3.5 text-[#006788]" />
                    <span>{t("crm.reactivateAccount", "Reactivate Client Account")}</span>
                  </>
                )}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        {/* WhatsApp Notification Indicator: Warns staff if customer is not updated with current status */}
        {showNotificationStatus && notifInfo.needsNotification && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              setPendingStatus(currentStatus);
              setWaDialogOpen(true);
            }}
            className="inline-flex max-w-full items-center gap-1 rounded bg-[#e0f1f5]/80 hover:bg-[#e0f1f5] border border-[#006788]/30 px-1.5 py-0.5 text-[10px] font-semibold text-[#015474] transition-colors shadow-2xs cursor-pointer text-left"
            title={t(
              "crm.notUpdatedStatusTooltip",
              "The customer is not updated with the current status. Click to send WhatsApp notification.",
            )}
          >
            <AlertTriangle className="h-2.5 w-2.5 text-[#006788] shrink-0" />
            <span className="truncate">
              {t("crm.notUpdatedStatus", "The customer is not updated with the current status")}
            </span>
            <MessageCircle className="h-2.5 w-2.5 text-[#006788] shrink-0 ml-0.5" />
          </button>
        )}

        {showNotificationStatus && notifInfo.isNotified && notifInfo.sentAt && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              setPendingStatus(currentStatus);
              setWaDialogOpen(true);
            }}
            className="inline-flex max-w-full items-center gap-1 text-[10px] text-emerald-700 hover:text-emerald-800 transition-colors cursor-pointer px-0.5"
            title={`Customer updated on WhatsApp (${new Date(notifInfo.sentAt).toLocaleDateString("en-IN")}). Click to re-send or edit message.`}
          >
            <CheckCircle2 className="h-2.5 w-2.5 text-emerald-600 shrink-0" />
            <span className="truncate">{t("crm.customerUpdated", "Customer updated")}</span>
          </button>
        )}
      </div>

      <StatusWhatsappNotificationDialog
        open={waDialogOpen}
        onOpenChange={setWaDialogOpen}
        customerId={customerId}
        customerName={customerName}
        contactPerson={contactPerson}
        phone={phone}
        whatsapp={whatsapp}
        status={pendingStatus}
        salesperson={salesperson}
        companyName={companyName}
        balanceDue={balanceDue}
      />
    </>
  );
}
