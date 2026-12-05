import { useState, useEffect, useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Check, Copy, MessageSquare, Phone, Share2, Sparkles, User, Users } from "lucide-react";
import { toast } from "sonner";
import { useQuery } from "@tanstack/react-query";
import type { CustomerRow } from "@/lib/customers/api";
import { buildCustomerShareMessage, formatDialablePhone } from "@/lib/customers/share";
import {
  openWhatsappToContact,
  canNativeShare,
  shareViaNativeShare,
  normalizeWhatsappPhone,
} from "@/lib/whatsapp";
import { listEmployees } from "@/lib/workforce/api";
import {
  CUSTOMER_SALESPEOPLE,
  getVisibleSalespersonKeys,
  type CustomerSalespersonKey,
} from "@/lib/customers/crm-status";
import { useDemoMode } from "@/lib/demo/context";

interface RecentRecipient {
  name: string;
  phone: string;
}

const RECENT_RECIPIENTS_STORAGE_KEY = "stos_recent_shared_recipients";

export function ShareCustomerDialog({
  customer,
  open,
  onOpenChange,
}: {
  customer: CustomerRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { isDemo } = useDemoMode();
  const [recipientPhone, setRecipientPhone] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [customMessage, setCustomMessage] = useState("");
  const [isEditingMessage, setIsEditingMessage] = useState(false);
  const [copied, setCopied] = useState(false);

  // Load team members / employees for quick selection
  const employeesQ = useQuery({
    queryKey: ["employees-for-share", isDemo ? "demo" : "live"],
    queryFn: () => listEmployees(""),
    staleTime: 5 * 60_000,
    enabled: open,
  });

  // Load recently shared contacts from localStorage
  const [recentRecipients, setRecentRecipients] = useState<RecentRecipient[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const stored = localStorage.getItem(RECENT_RECIPIENTS_STORAGE_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  // Re-generate default message whenever customer changes
  useEffect(() => {
    if (customer) {
      const defaultMsg = buildCustomerShareMessage(customer);
      setCustomMessage(defaultMsg);
      setIsEditingMessage(false);
      setCopied(false);
    }
  }, [customer]);

  // Derive phone for customer
  const customerCallPhone = useMemo(() => {
    if (!customer) return "";
    const raw =
      customer.primary_phone ||
      (customer as unknown as { mobile?: string | null }).mobile ||
      (customer as unknown as { phone?: string | null }).phone ||
      "";
    return formatDialablePhone(raw);
  }, [customer]);

  const customerWaDigits = useMemo(() => {
    if (!customer) return "";
    const raw =
      customer.whatsapp ||
      customer.primary_phone ||
      (customer as unknown as { mobile?: string | null }).mobile ||
      "";
    return normalizeWhatsappPhone(raw);
  }, [customer]);

  // List of quick recipient suggestions (Sales team + Employees + Recents)
  const quickRecipients = useMemo(() => {
    const list: { name: string; phone: string; role?: string }[] = [];
    const seenPhones = new Set<string>();

    // 1. Employees from database with phone
    for (const emp of employeesQ.data ?? []) {
      if (emp.phone && emp.employment_status !== "terminated") {
        const norm = normalizeWhatsappPhone(emp.phone);
        if (norm && !seenPhones.has(norm)) {
          seenPhones.add(norm);
          list.push({
            name: emp.full_name,
            phone: emp.phone,
            role: "Team",
          });
        }
      }
    }

    // 2. Salespeople fallbacks if not in employees (scoped cleanly to active profile: Live vs Demo)
    for (const key of getVisibleSalespersonKeys(isDemo)) {
      const sp = CUSTOMER_SALESPEOPLE[key];
      // If salesperson matches customer's assigned_to, place them first
      const isAssigned =
        (customer?.workflow_state as Record<string, unknown> | null)?.assigned_to === key;
      if (
        isAssigned &&
        !list.some((l) => l.name.toLowerCase().includes(sp.shortName.toLowerCase()))
      ) {
        list.unshift({
          name: `${sp.label} (Assigned)`,
          phone: "",
          role: "Assigned Rep",
        });
      }
    }

    // 3. Recent recipients
    for (const r of recentRecipients) {
      const norm = normalizeWhatsappPhone(r.phone);
      if (norm && !seenPhones.has(norm)) {
        seenPhones.add(norm);
        list.push({
          name: r.name,
          phone: r.phone,
          role: "Recent",
        });
      }
    }

    return list.slice(0, 8);
  }, [employeesQ.data, recentRecipients, customer, isDemo]);

  if (!customer) return null;

  const saveRecentRecipient = (phone: string, name?: string) => {
    if (!phone) return;
    try {
      const norm = normalizeWhatsappPhone(phone);
      const cleanName = name || phone;
      const updated = [
        { name: cleanName, phone },
        ...recentRecipients.filter((r) => normalizeWhatsappPhone(r.phone) !== norm),
      ].slice(0, 6);
      setRecentRecipients(updated);
      localStorage.setItem(RECENT_RECIPIENTS_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ignore localStorage errors
    }
  };

  const handleSendWhatsApp = () => {
    const textToSend = customMessage.trim();
    if (!textToSend) {
      toast.error("Message content cannot be empty");
      return;
    }

    const cleanRecipient = normalizeWhatsappPhone(recipientPhone);
    if (recipientPhone.trim() && !cleanRecipient) {
      toast.error("Please enter a valid recipient mobile number");
      return;
    }

    if (cleanRecipient) {
      saveRecentRecipient(recipientPhone, recipientName);
    }

    // Open WhatsApp directly to recipient or to WhatsApp contact picker via wa.me
    openWhatsappToContact(recipientPhone, textToSend, null, { mode: "wa.me" });

    toast.success(
      cleanRecipient
        ? `Opening WhatsApp to share with ${recipientName || recipientPhone}...`
        : "Opening WhatsApp contact selector...",
    );

    onOpenChange(false);
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(customMessage);
      setCopied(true);
      toast.success("Customer contact card copied to clipboard!");
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error("Failed to copy details to clipboard");
    }
  };

  const handleNativeShare = async () => {
    if (!canNativeShare()) {
      handleCopyMessage();
      return;
    }
    try {
      await shareViaNativeShare({
        title: `Customer Contact: ${customer.name}`,
        text: customMessage,
      });
      toast.success("Shared successfully!");
      onOpenChange(false);
    } catch (err) {
      if (err instanceof Error && err.name !== "AbortError") {
        toast.error("Failed to share");
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg p-0 overflow-hidden border-border-default shadow-e3">
        {/* Header with Emerald/Turquoise branding */}
        <div className="bg-gradient-to-r from-emerald-800 via-teal-800 to-[#015474] p-4 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15 text-white backdrop-blur-sm border border-white/20">
              <Share2 className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-base font-bold text-white tracking-tight">
                Share Customer Contact
              </DialogTitle>
              <DialogDescription className="text-xs text-emerald-100/90">
                Share {customer.name}&apos;s verified details directly via WhatsApp
              </DialogDescription>
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Quick Highlight of Verified Calling & WhatsApp Access */}
          <div className="rounded-lg border border-emerald-200/90 bg-emerald-50/70 p-3 flex items-start gap-2.5 text-xs text-emerald-950">
            <Sparkles className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1 leading-relaxed">
              <p className="font-semibold text-emerald-900">Direct Call & WhatsApp Ready</p>
              <p className="text-emerald-800 text-[11px] mt-0.5">
                The shared card formats the mobile number as{" "}
                <span className="font-mono font-bold text-emerald-950">
                  {customerCallPhone || "dialable +91"}
                </span>{" "}
                for 1-tap phone calls and includes a clickable{" "}
                <span className="font-mono font-bold text-emerald-950">
                  {customerWaDigits ? `https://wa.me/${customerWaDigits}` : "WhatsApp link"}
                </span>{" "}
                for instant messaging.
              </p>
            </div>
          </div>

          {/* Recipient Input */}
          <div className="space-y-2">
            <Label
              htmlFor="recipient-phone"
              className="text-xs font-semibold text-slate-800 flex items-center justify-between"
            >
              <span>Send To (Recipient&apos;s WhatsApp Number)</span>
              <span className="text-[11px] font-normal text-muted-foreground">
                Optional · leave blank to choose in WhatsApp
              </span>
            </Label>
            <div className="relative">
              <Phone className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                id="recipient-phone"
                type="tel"
                value={recipientPhone}
                onChange={(e) => {
                  setRecipientPhone(e.target.value);
                  setRecipientName("");
                }}
                placeholder="e.g. 98250 12345 or +91 98250 12345"
                className="pl-9 text-sm font-mono h-9"
              />
            </div>

            {/* Quick recipient suggestions */}
            {quickRecipients.length > 0 && (
              <div className="pt-1">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 mb-1.5">
                  <Users className="h-3 w-3" />
                  <span>Quick Team & Recents:</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {quickRecipients.map((r, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        if (r.phone) {
                          setRecipientPhone(r.phone);
                          setRecipientName(r.name);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-900 transition-colors cursor-pointer"
                    >
                      <User className="h-2.5 w-2.5 text-slate-400" />
                      <span>{r.name}</span>
                      {r.phone && (
                        <span className="font-mono text-[9px] text-slate-400">
                          ({r.phone.slice(-4)})
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Message Preview */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold text-slate-800">Message Preview</Label>
              <button
                type="button"
                onClick={() => setIsEditingMessage(!isEditingMessage)}
                className="text-[11px] text-[#015474] hover:underline font-medium cursor-pointer"
              >
                {isEditingMessage ? "Done Editing" : "Edit Message"}
              </button>
            </div>

            {isEditingMessage ? (
              <Textarea
                rows={7}
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                className="font-mono text-xs leading-relaxed resize-none"
              />
            ) : (
              <div className="rounded-md border border-slate-200 bg-slate-50/80 p-3 font-mono text-xs text-slate-800 whitespace-pre-wrap leading-relaxed max-h-48 overflow-y-auto select-text">
                {customMessage}
              </div>
            )}
          </div>
        </div>

        <DialogFooter className="p-3 bg-slate-50 border-t border-slate-200 flex sm:justify-between items-center gap-2">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCopyMessage}
              className="gap-1.5 text-xs h-9"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy Details</span>
                </>
              )}
            </Button>

            {canNativeShare() && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleNativeShare}
                className="gap-1.5 text-xs h-9"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>Share Sheet</span>
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="text-xs h-9"
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleSendWhatsApp}
              className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 text-xs h-9 font-semibold shadow-sm cursor-pointer"
            >
              <MessageSquare className="h-4 w-4" />
              <span>Share on WhatsApp</span>
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
