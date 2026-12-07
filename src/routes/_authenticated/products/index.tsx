import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Plus, Loader2, PackageSearch, ExternalLink, Sparkles } from "lucide-react";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";

import { toast } from "sonner";
import { PageHeader } from "@/components/layout/PageHeader";
import { EmptyState, ErrorBlock, SkeletonTable } from "@/components/layout/States";
import { useListPageState } from "@/hooks/use-list-page-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { QuickForm } from "@/components/forms/QuickForm";
import { Field } from "@/components/forms/Field";
import { RowActions } from "@/components/data/RowActions";
import { SafeDeleteDialog } from "@/components/mdm/SafeDeleteDialog";
import { DataToolbar } from "@/components/data/DataToolbar";
import { DataTableShell } from "@/components/data/DataTableShell";
import { TablePagination } from "@/components/data/Pagination";
import { ColumnsMenu, type ColumnDef } from "@/components/data/ColumnsMenu";
import { DensityMenu } from "@/components/data/DensityMenu";
import { qk } from "@/lib/query-keys";
import { invalidateProduct, seedPickerCache } from "@/lib/query-invalidation";
import { toUserMessage } from "@/lib/errors";
import {
  createProduct,
  deleteProduct,
  listProducts,
  listProductCategories,
  seedDefaultProducts,
  updateProduct,
  type ProductRow,
} from "@/lib/products/api";
import {
  PRODUCT_UNITS,
  STONE_TYPES,
  STONE_FINISHES,
  productCreateSchema,
  type ProductCreateInput,
} from "@/lib/products/schema";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { WallCladdingCatalog } from "@/components/catalog/WallCladdingCatalog";
import { StoneVeneerCatalog } from "@/components/catalog/StoneVeneerCatalog";
import { GlassBricksCatalog } from "@/components/catalog/GlassBricksCatalog";
import { FlexibleClayCatalog } from "@/components/catalog/FlexibleClayCatalog";
import { StonePebblesCatalog } from "@/components/catalog/StonePebblesCatalog";
import { StoneSculpturesCatalog } from "@/components/catalog/StoneSculpturesCatalog";
import { InstalledWorksGallery } from "@/components/catalog/InstalledWorksGallery";
import { WebsiteProductsBackend } from "@/components/admin/WebsiteProductsBackend";
import { SidebarTabsBackend } from "@/components/admin/SidebarTabsBackend";
import { DEFAULT_NATURAL_STONE_PRODUCTS } from "@/lib/products/default-catalog";
import { Sliders, Globe, PanelLeft, ShieldAlert, CircleDot, Landmark } from "lucide-react";
import { useRoles } from "@/hooks/use-roles";

export const Route = createFileRoute("/_authenticated/products/")({
  ssr: false,
  component: ProductsPage,
  validateSearch: (s: Record<string, unknown>): { edit?: string; create?: boolean } => ({
    edit: typeof s.edit === "string" ? s.edit : undefined,
    create: s.create === true || s.create === "true" ? true : undefined,
  }),
});

function ProductsPage() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const nav = useNavigate();
  const { edit, create } = Route.useSearch();
  const roles = useRoles();
  const isSuperAdmin = roles.isSuperAdmin;

  // Search/debounce/pagination/table-prefs via the
  // shared list-page hook (same 250ms debounce and "products" prefs key).
  const list = useListPageState("products");
  const dq = list.debouncedQuery;
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ProductRow | null>(null);
  const [toDelete, setToDelete] = useState<ProductRow | null>(null);
  const { prefs, setDensity, toggleColumn, isHidden } = list;
  const [activeTab, setActiveTab] = useState<
    | "website-catalog"
    | "cladding"
    | "veneer"
    | "glass-bricks"
    | "clay-veneers"
    | "pebbles"
    | "sculptures"
    | "installations"
    | "sidebar-tabs"
    | "inventory"
  >("website-catalog");

  // If a non-super-admin employee loads or is on a restricted tab, switch to inventory
  useEffect(() => {
    if (roles.isReady && !isSuperAdmin) {
      if (activeTab === "website-catalog" || activeTab === "sidebar-tabs") {
        setActiveTab("inventory");
      }
    }
  }, [roles.isReady, isSuperAdmin, activeTab]);

  const columnDefs: ColumnDef[] = useMemo(
    () => [
      { key: "code", label: t("products.fields.code", "Code"), required: true },
      { key: "name", label: t("products.fields.name", "Name"), required: true },
      { key: "stone", label: t("products.fields.stone", "Stone") },
      { key: "finish", label: t("products.fields.finish", "Finish") },
      { key: "unit", label: t("products.fields.unit", "Unit") },
      { key: "thickness", label: t("products.fields.thickness", "Thickness (mm)") },
    ],
    [t],
  );

  const query = useQuery({ queryKey: qk.products.list(dq), queryFn: () => listProducts(dq) });

  useEffect(() => {
    if (!edit) return;
    const row = (query.data ?? []).find((r) => r.id === edit);
    if (row) {
      setEditing(row);
      setFormOpen(true);
      nav({ to: "/products", search: {}, replace: true });
    }
  }, [edit, query.data, nav]);

  useEffect(() => {
    if (create) {
      setEditing(null);
      setFormOpen(true);
      nav({ to: "/products", search: {}, replace: true });
    }
  }, [create, nav]);

  const seedMut = useMutation({
    mutationFn: () => seedDefaultProducts(),
    onSuccess: (res) => {
      if (res.seeded > 0) {
        toast.success(`Loaded ${res.seeded} default natural stone products.`);
      } else {
        toast.info(
          `All ${DEFAULT_NATURAL_STONE_PRODUCTS.length} default natural stone products are already in catalogue.`,
        );
      }
      invalidateProduct(qc);
    },
    onError: (err) => toast.error(toUserMessage(err)),
  });

  // Auto-seed if the catalogue is empty on initial load
  useEffect(() => {
    if (
      !query.isLoading &&
      !query.isError &&
      (query.data ?? []).length === 0 &&
      !list.query &&
      !seedMut.isPending &&
      !seedMut.isSuccess
    ) {
      seedMut.mutate();
    }
  }, [query.isLoading, query.isError, query.data, list.query, seedMut]);

  const delMut = useMutation({
    mutationFn: (id: string) => deleteProduct(id),
    onSuccess: () => {
      toast.success(t("products.productDeleted", "Product deleted"));
      invalidateProduct(qc);
      setToDelete(null);
    },
    onError: (err) => toast.error(toUserMessage(err)),
  });

  const rows = query.data ?? [];
  const pageRows = list.paginate(rows);
  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  return (
    <div>
      <PageHeader
        title={t("products.title", "Products")}
        subtitle={t("products.subtitle", "Your natural-stone catalogue.")}
      />

      <Tabs
        value={activeTab}
        onValueChange={(v) =>
          setActiveTab(
            v as
              | "website-catalog"
              | "cladding"
              | "veneer"
              | "glass-bricks"
              | "clay-veneers"
              | "pebbles"
              | "sculptures"
              | "installations"
              | "sidebar-tabs"
              | "inventory",
          )
        }
        className="w-full space-y-4"
      >
        <div className="flex items-center justify-between pb-1 border-b overflow-x-auto scrollbar-thin">
          <TabsList className="bg-muted/70 p-1 border">
            {isSuperAdmin && (
              <TabsTrigger
                value="website-catalog"
                className="text-xs gap-1.5 data-[state=active]:bg-cyan-600 data-[state=active]:text-white font-semibold"
              >
                <Globe className="h-3.5 w-3.5" />
                <span>Website Product Backend &amp; Upload</span>
              </TabsTrigger>
            )}
            <TabsTrigger
              value="cladding"
              className="text-xs gap-1.5 data-[state=active]:bg-cyan-600 data-[state=active]:text-white font-semibold"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              <span>Wall Cladding (275)</span>
            </TabsTrigger>
            <TabsTrigger
              value="veneer"
              className="text-xs gap-1.5 data-[state=active]:bg-cyan-600 data-[state=active]:text-white font-semibold"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              <span>Stone Veneer (98)</span>
            </TabsTrigger>
            <TabsTrigger
              value="pebbles"
              className="text-xs gap-1.5 data-[state=active]:bg-cyan-600 data-[state=active]:text-white font-semibold"
            >
              <CircleDot className="h-3.5 w-3.5 text-amber-500" />
              <span>Stone Pebbles (75)</span>
            </TabsTrigger>
            <TabsTrigger
              value="sculptures"
              className="text-xs gap-1.5 data-[state=active]:bg-cyan-600 data-[state=active]:text-white font-semibold"
            >
              <Landmark className="h-3.5 w-3.5 text-[#0891b2]" />
              <span>Stone Sculptures (99)</span>
            </TabsTrigger>
            <TabsTrigger
              value="clay-veneers"
              className="text-xs gap-1.5 data-[state=active]:bg-cyan-600 data-[state=active]:text-white font-semibold"
            >
              <PanelLeft className="h-3.5 w-3.5 text-orange-500" />
              <span>Clay Veneers (40)</span>
            </TabsTrigger>
            <TabsTrigger
              value="glass-bricks"
              className="text-xs gap-1.5 data-[state=active]:bg-cyan-600 data-[state=active]:text-white font-semibold"
            >
              <Globe className="h-3.5 w-3.5 text-cyan-500" />
              <span>Glass Bricks (67)</span>
            </TabsTrigger>
            <TabsTrigger
              value="installations"
              className="text-xs gap-1.5 data-[state=active]:bg-cyan-600 data-[state=active]:text-white font-semibold"
            >
              <Globe className="h-3.5 w-3.5 text-emerald-500" />
              <span>Live Installed Works</span>
            </TabsTrigger>
            {isSuperAdmin && (
              <TabsTrigger
                value="sidebar-tabs"
                className="text-xs gap-1.5 data-[state=active]:bg-cyan-600 data-[state=active]:text-white font-semibold"
              >
                <Sliders className="h-3.5 w-3.5" />
                <span>Sidebar Toolbar Tabs Renamer</span>
              </TabsTrigger>
            )}
            <TabsTrigger
              value="inventory"
              className="text-xs gap-1.5 data-[state=active]:bg-cyan-600 data-[state=active]:text-white font-semibold"
            >
              <PackageSearch className="h-3.5 w-3.5" />
              <span>Master Stone Inventory ({rows.length})</span>
            </TabsTrigger>
          </TabsList>
        </div>

        {isSuperAdmin ? (
          <TabsContent value="website-catalog" className="pt-2">
            <WebsiteProductsBackend />
          </TabsContent>
        ) : (
          <TabsContent value="website-catalog" className="pt-4">
            <div className="p-8 text-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-slate-600">
              <ShieldAlert className="h-8 w-8 text-amber-600 mx-auto mb-2" />
              <h3 className="text-sm font-semibold text-slate-800">Super Admin Access Only</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                Only platform Super Administrators have permissions to view, add, or edit website
                products and pricing.
              </p>
            </div>
          </TabsContent>
        )}

        <TabsContent value="cladding" className="pt-2">
          <WallCladdingCatalog showAdminBanner={isSuperAdmin} />
        </TabsContent>

        <TabsContent value="veneer" className="pt-2">
          <StoneVeneerCatalog />
        </TabsContent>

        <TabsContent value="glass-bricks" className="pt-2">
          <GlassBricksCatalog />
        </TabsContent>

        <TabsContent value="clay-veneers" className="pt-2">
          <FlexibleClayCatalog />
        </TabsContent>

        <TabsContent value="pebbles" className="pt-2">
          <StonePebblesCatalog />
        </TabsContent>

        <TabsContent value="sculptures" className="pt-2">
          <StoneSculpturesCatalog />
        </TabsContent>

        <TabsContent value="installations" className="pt-2">
          <InstalledWorksGallery />
        </TabsContent>

        {isSuperAdmin ? (
          <TabsContent value="sidebar-tabs" className="pt-2">
            <SidebarTabsBackend />
          </TabsContent>
        ) : (
          <TabsContent value="sidebar-tabs" className="pt-4">
            <div className="p-8 text-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-slate-600">
              <ShieldAlert className="h-8 w-8 text-amber-600 mx-auto mb-2" />
              <h3 className="text-sm font-semibold text-slate-800">Super Admin Access Only</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                Only platform Super Administrators can configure and rename sidebar navigation tabs.
              </p>
            </div>
          </TabsContent>
        )}

        <TabsContent value="inventory" className="space-y-4 pt-1">
          <DataToolbar
            count={rows.length}
            search={list.query}
            onSearchChange={list.setQuery}
            searchPlaceholder={t("products.searchPlaceholder", "Search by name or code…")}
            columns={
              <ColumnsMenu columns={columnDefs} isHidden={isHidden} onToggle={toggleColumn} />
            }
            density={<DensityMenu density={prefs.density} onChange={setDensity} />}
            extra={
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs text-cyan-900 border-cyan-300 hover:bg-cyan-50"
                  onClick={() => seedMut.mutate()}
                  disabled={seedMut.isPending}
                  title={`Ensure all ${DEFAULT_NATURAL_STONE_PRODUCTS.length} standard natural stone products are loaded`}
                >
                  {seedMut.isPending ? (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="mr-1.5 h-3.5 w-3.5 text-amber-500" />
                  )}
                  Sync Default Stones ({DEFAULT_NATURAL_STONE_PRODUCTS.length})
                </Button>
                <Button asChild variant="outline" size="sm" className="h-8">
                  <Link to="/products/configure">{t("common.configure", "Configure")}</Link>
                </Button>
              </div>
            }
            action={
              <Button size="sm" className="h-8" onClick={openCreate}>
                <Plus className="mr-1.5 h-3.5 w-3.5" /> {t("products.newProduct", "New product")}
              </Button>
            }
          />

          {query.isLoading ? (
            <SkeletonTable rows={6} columns={6} />
          ) : query.error ? (
            <ErrorBlock message={toUserMessage(query.error)} onRetry={() => query.refetch()} />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={<PackageSearch className="h-6 w-6" />}
              title={t("products.noProductsYet", "No products yet")}
              message={t(
                "products.emptyMessage",
                "Add stones you deal with to reuse them in enquiries and RFQs.",
              )}
              action={
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button
                    onClick={() => seedMut.mutate()}
                    disabled={seedMut.isPending}
                    className="bg-cyan-800 hover:bg-cyan-900 text-white"
                  >
                    {seedMut.isPending ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="mr-2 h-4 w-4 text-amber-300" />
                    )}
                    Load Default Stone Products (29)
                  </Button>
                  <Button variant="outline" onClick={openCreate}>
                    <Plus className="mr-2 h-4 w-4" /> {t("products.newProduct", "New product")}
                  </Button>
                </div>
              }
            />
          ) : (
            <DataTableShell
              density={prefs.density}
              footer={<TablePagination {...list.paginationProps(rows.length)} />}
            >
              <Table>
                <TableHeader>
                  <TableRow>
                    {!isHidden("code") && (
                      <TableHead>{t("products.fields.code", "Code")}</TableHead>
                    )}
                    {!isHidden("name") && (
                      <TableHead>{t("products.fields.name", "Name")}</TableHead>
                    )}
                    {!isHidden("stone") && (
                      <TableHead>{t("products.fields.stone", "Stone")}</TableHead>
                    )}
                    {!isHidden("finish") && (
                      <TableHead>{t("products.fields.finish", "Finish")}</TableHead>
                    )}
                    {!isHidden("unit") && (
                      <TableHead>{t("products.fields.unit", "Unit")}</TableHead>
                    )}
                    {!isHidden("thickness") && (
                      <TableHead>{t("products.fields.thickness", "Thickness (mm)")}</TableHead>
                    )}
                    <TableHead className="w-12" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pageRows.map((p) => (
                    <TableRow key={p.id}>
                      {!isHidden("code") && (
                        <TableCell className="font-mono text-xs">
                          <Link
                            to="/products/$productId"
                            params={{ productId: p.id }}
                            className="hover:underline"
                          >
                            {p.product_code}
                          </Link>
                        </TableCell>
                      )}
                      {!isHidden("name") && (
                        <TableCell className="font-medium">
                          <Link
                            to="/products/$productId"
                            params={{ productId: p.id }}
                            className="hover:underline"
                          >
                            {p.name}
                          </Link>
                        </TableCell>
                      )}
                      {!isHidden("stone") && (
                        <TableCell>
                          <Badge variant="secondary" className="capitalize">
                            {p.stone_type ?? "—"}
                          </Badge>
                        </TableCell>
                      )}
                      {!isHidden("finish") && (
                        <TableCell className="capitalize">
                          {p.finish?.replace("_", " ") ?? "—"}
                        </TableCell>
                      )}
                      {!isHidden("unit") && <TableCell>{p.default_unit}</TableCell>}
                      {!isHidden("thickness") && <TableCell>{p.thickness_mm ?? "—"}</TableCell>}
                      <TableCell>
                        <RowActions
                          extra={
                            <DropdownMenuItem asChild>
                              <Link to="/products/$productId" params={{ productId: p.id }}>
                                <ExternalLink className="mr-2 h-4 w-4" /> {t("common.open", "Open")}
                              </Link>
                            </DropdownMenuItem>
                          }
                          onEdit={() => {
                            setEditing(p);
                            setFormOpen(true);
                          }}
                          onDelete={() => setToDelete(p)}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </DataTableShell>
          )}
        </TabsContent>
      </Tabs>

      <ProductFormDialog open={formOpen} onOpenChange={setFormOpen} editing={editing} />
      <SafeDeleteDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        entityType="product"
        entityId={toDelete?.id ?? null}
        entityLabel={toDelete ? `${toDelete.name} (${toDelete.product_code})` : ""}
        busy={delMut.isPending}
        onConfirmDelete={() => toDelete && delMut.mutate(toDelete.id)}
      />
    </div>
  );
}

function emptyForm(): ProductCreateInput {
  return {
    name: "",
    stone_type: "marble",
    default_unit: "sqft",
    finish: null,
    category_id: null,
    thickness_mm: null,
    origin_country: null,
    hsn_code: null,
    description: null,
  };
}
function fromRow(p: ProductRow): ProductCreateInput {
  return {
    name: p.name,
    stone_type: p.stone_type ?? "marble",
    default_unit: p.default_unit,
    finish: p.finish,
    category_id: p.category_id,
    thickness_mm: p.thickness_mm,
    origin_country: p.origin_country,
    hsn_code: p.hsn_code,
    description: p.description,
  };
}

function ProductFormDialog({
  open,
  onOpenChange,
  editing,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  editing: ProductRow | null;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const cats = useQuery({ queryKey: qk.productCategories, queryFn: listProductCategories });
  const [form, setForm] = useState<ProductCreateInput>(emptyForm);

  useEffect(() => {
    if (open) setForm(editing ? fromRow(editing) : emptyForm());
  }, [open, editing]);

  const mutation = useMutation({
    mutationFn: (input: ProductCreateInput) =>
      editing ? updateProduct(editing.id, input) : createProduct(input),
    onSuccess: (row) => {
      toast.success(
        editing
          ? t("products.productUpdated", "Product updated")
          : t("products.productCreated", "Product {{code}} created", {
              code: row.product_code,
            }),
      );
      if (!editing) seedPickerCache(qc, "product", row);
      invalidateProduct(qc, row.id);
      onOpenChange(false);
    },
    onError: (err) => toast.error(toUserMessage(err)),
  });

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = productCreateSchema.safeParse(form);
    if (!parsed.success) return toast.error(parsed.error.issues.map((i) => i.message).join(" • "));
    mutation.mutate(parsed.data);
  }
  const set = <K extends keyof ProductCreateInput>(k: K, v: ProductCreateInput[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {editing
              ? t("products.editTitle", "Edit {{name}}", { name: editing.name })
              : t("products.newProduct", "New product")}
          </DialogTitle>
        </DialogHeader>
        <QuickForm onSubmit={onSubmit} busy={mutation.isPending}>
          <QuickForm.QuickFill>
            <Field label={t("products.fields.name", "Product name")} required>
              <Input value={form.name} onChange={(e) => set("name", e.target.value)} required />
            </Field>
            <Field label={t("products.fields.stoneType", "Stone type")} required>
              <Select
                value={form.stone_type}
                onValueChange={(v) => set("stone_type", v as ProductCreateInput["stone_type"])}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STONE_TYPES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </QuickForm.QuickFill>

          <QuickForm.MoreDetails>
            <Field label={t("products.fields.unit", "Unit")}>
              <Select
                value={form.default_unit}
                onValueChange={(v) => set("default_unit", v as ProductCreateInput["default_unit"])}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRODUCT_UNITS.map((u) => (
                    <SelectItem key={u.value} value={u.value}>
                      {u.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label={t("products.fields.finish", "Finish")}>
              <Select
                value={form.finish ?? "none"}
                onValueChange={(v) =>
                  set("finish", v === "none" ? null : (v as ProductCreateInput["finish"]))
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="—" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">—</SelectItem>
                  {STONE_FINISHES.map((f) => (
                    <SelectItem key={f.value} value={f.value}>
                      {f.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label={t("products.fields.category", "Category")}>
              <Select
                value={form.category_id ?? "none"}
                onValueChange={(v) => set("category_id", v === "none" ? null : v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="—" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">—</SelectItem>
                  {(cats.data ?? []).map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label={t("products.fields.thickness", "Thickness (mm)")}>
              <Input
                type="number"
                value={form.thickness_mm ?? ""}
                onChange={(e) =>
                  set("thickness_mm", e.target.value === "" ? null : Number(e.target.value))
                }
              />
            </Field>
          </QuickForm.MoreDetails>

          <QuickForm.Advanced>
            <Field label={t("products.fields.originCountry", "Origin country")}>
              <Input
                value={form.origin_country ?? ""}
                onChange={(e) => set("origin_country", e.target.value)}
              />
            </Field>
            <Field label={t("products.fields.hsnCode", "HSN code")}>
              <Input
                value={form.hsn_code ?? ""}
                onChange={(e) => set("hsn_code", e.target.value)}
              />
            </Field>
            <Field
              label={t("products.fields.description", "Description")}
              className="md:col-span-2"
            >
              <Textarea
                rows={2}
                value={form.description ?? ""}
                onChange={(e) => set("description", e.target.value)}
              />
            </Field>
          </QuickForm.Advanced>

          <QuickForm.Actions>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t("common.cancel", "Cancel")}
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {editing ? t("common.save", "Save") : t("common.create", "Create")}
            </Button>
          </QuickForm.Actions>
        </QuickForm>
      </DialogContent>
    </Dialog>
  );
}
