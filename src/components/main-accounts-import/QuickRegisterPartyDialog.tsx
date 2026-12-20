import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { ExternalLink, Loader2, UserPlus } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogBody,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/forms/Field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createCustomer } from "@/lib/customers/api";
import { createVendor } from "@/lib/vendors/api";
import { createInstallationTeam } from "@/lib/installation/teams";
import { qk } from "@/lib/query-keys";
import { toUserMessage } from "@/lib/errors";

export type RegisterPartyRole = "vendor" | "customer" | "agency";

export interface QuickRegisterPartyDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialRole: RegisterPartyRole;
  initialName: string;
  onRegistered: (result: { role: RegisterPartyRole; id: string; name: string }) => void;
}

export function QuickRegisterPartyDialog({
  open,
  onOpenChange,
  initialRole,
  initialName,
  onRegistered,
}: QuickRegisterPartyDialogProps) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [role, setRole] = useState<RegisterPartyRole>(initialRole);
  const [name, setName] = useState(initialName);
  const [contactPerson, setContactPerson] = useState(initialName);
  const [mobile, setMobile] = useState("");
  const [city, setCity] = useState("");
  const [gstNumber, setGstNumber] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setRole(initialRole);
      setName(initialName);
      setContactPerson(initialName);
      setMobile("");
      setCity("");
      setGstNumber("");
    }
  }, [open, initialRole, initialName]);

  const handleSave = async () => {
    const cleanName = name.trim();
    if (!cleanName) {
      toast.error("Please enter a name.");
      return;
    }
    setSaving(true);
    try {
      if (role === "vendor") {
        const created = await createVendor({
          company_name: cleanName,
          contact_name: contactPerson.trim() || cleanName,
          mobile: mobile.trim() || undefined,
          city: city.trim() || undefined,
          gst_number: gstNumber.trim() || undefined,
          products_dealt: [],
          work_types: [],
        });
        await qc.invalidateQueries({ queryKey: qk.vendors.all });
        toast.success(`Vendor "${created.company_name}" registered & linked to datasheet!`);
        onRegistered({ role: "vendor", id: created.id, name: created.company_name });
        onOpenChange(false);
      } else if (role === "customer") {
        const created = await createCustomer({
          name: cleanName,
          contact_person: contactPerson.trim() || undefined,
          mobile: mobile.trim() || undefined,
          city: city.trim() || undefined,
          customer_type: "walk_in",
          material_interests: [],
        });
        await qc.invalidateQueries({ queryKey: qk.customers.all });
        toast.success(`Customer "${created.name}" registered & linked to datasheet!`);
        onRegistered({ role: "customer", id: created.id, name: created.name });
        onOpenChange(false);
      } else {
        const created = await createInstallationTeam({
          name: cleanName,
          supervisor_name: contactPerson.trim() || cleanName,
          supervisor_phone: mobile.trim() || null,
          members: [],
          skills: [],
        });
        await qc.invalidateQueries({ queryKey: qk.installationTeams.all });
        toast.success(`Installation Agency "${created.name}" registered & linked to datasheet!`);
        onRegistered({ role: "agency", id: created.id, name: created.name });
        onOpenChange(false);
      }
    } catch (e) {
      toast.error(toUserMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const handleOpenFullPage = () => {
    onOpenChange(false);
    if (role === "vendor") {
      void navigate({ to: "/vendors" });
    } else if (role === "customer") {
      void navigate({ to: "/customers" });
    } else {
      void navigate({ to: "/installation-teams" });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <UserPlus className="h-4 w-4 text-primary" />
            Quick Register Party (Keeps All Datasheet Entries)
          </DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-3">
          <Field label="Register As">
            <Select value={role} onValueChange={(v) => setRole(v as RegisterPartyRole)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="vendor">Vendor / Supplier</SelectItem>
                <SelectItem value="customer">Customer</SelectItem>
                <SelectItem value="agency">Installation Agency / Contractor</SelectItem>
              </SelectContent>
            </Select>
          </Field>

          <Field
            label={
              role === "vendor"
                ? "Vendor / Company Name"
                : role === "agency"
                  ? "Agency / Team Name"
                  : "Customer Name"
            }
            required
          >
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter name"
            />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Contact Person">
              <Input
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                placeholder="Contact person"
              />
            </Field>
            <Field label="Mobile / WhatsApp">
              <Input
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="10-digit mobile"
              />
            </Field>
          </div>

          {role !== "agency" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="City">
                <Input
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. Ahmedabad"
                />
              </Field>
              {role === "vendor" && (
                <Field label="GSTIN (Optional)">
                  <Input
                    value={gstNumber}
                    onChange={(e) => setGstNumber(e.target.value)}
                    placeholder="15-digit GSTIN"
                  />
                </Field>
              )}
            </div>
          )}

          <p className="text-xs text-muted-foreground">
            Your entire imported datasheet is auto-saved. Saving here immediately links this party
            to all matching rows without losing any edits.
          </p>
        </DialogBody>
        <DialogFooter className="flex-col sm:flex-row gap-2 sm:justify-between">
          <Button type="button" variant="ghost" size="sm" onClick={handleOpenFullPage}>
            <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
            Full Registration Page
          </Button>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="button" disabled={saving} onClick={() => void handleSave()}>
              {saving && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
              Save &amp; Link
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
