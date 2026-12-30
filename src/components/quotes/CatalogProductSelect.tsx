import { memo, useState, useMemo } from "react";
import { Check, ChevronsUpDown, Globe } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  MASTER_PRODUCT_CATALOG,
  STONE_PRODUCTS_CATALOG,
  OVERLAY_SLABS_CATALOG,
  ADHESIVES_CATALOG,
  SEALERS_CATALOG,
  SERVICES_CATALOG,
  CARTING_CATALOG,
  type CatalogItem,
} from "@/lib/quotes/catalog";
import { useWebsiteCatalog } from "@/lib/catalog/catalog-store";

interface CatalogProductSelectProps {
  value: string;
  onChange: (value: string) => void;
  onSelectCatalogItem?: (item: CatalogItem) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}

export const CatalogProductSelect = memo(function CatalogProductSelect({
  value,
  onChange,
  onSelectCatalogItem,
  placeholder = "Select or enter product…",
  className,
  disabled = false,
}: CatalogProductSelectProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const { products: websiteProducts, getProductPrice } = useWebsiteCatalog();

  const websiteCatalogItems = useMemo<CatalogItem[]>(() => {
    return websiteProducts
      .filter((p) => p.isActive !== false)
      .map((p) => {
        const pr = getProductPrice(p);
        const codeNum = p.index || (p.code ? parseInt(p.code.replace(/\D/g, ""), 10) : 0);
        const paddedCode = codeNum > 0 ? String(codeNum).padStart(3, "0") : "";
        const displayCode = p.code || (codeNum > 0 ? `ST-WC-${paddedCode}` : p.id);
        return {
          id: p.id,
          code: displayCode,
          name: p.name,
          category: "stone_product" as const,
          defaultUnit: pr.unit || p.unit || "sqft",
          defaultPrice: pr.price ?? p.price,
          hsnCode: "68022190",
          defaultTaxPct: 18,
          description: `${p.name} — ${p.stoneType} (${p.thickness || "20-30mm"})`,
          image: p.image || (p.images && p.images[0]) || undefined,
          patternIndex: codeNum > 0 ? codeNum : undefined,
        };
      });
  }, [websiteProducts, getProductPrice]);

  const handleSelect = (item: CatalogItem) => {
    const selectedTitle = item.code || item.name;
    onChange(selectedTitle);
    if (onSelectCatalogItem) {
      onSelectCatalogItem(item);
    }
    setOpen(false);
  };

  const handleCustomInput = (customValue: string) => {
    onChange(customValue);
    setOpen(false);
  };

  return (
    <Popover modal={true} open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild disabled={disabled}>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={cn(
            "w-full justify-between font-normal text-left h-9 px-3 bg-white text-xs truncate",
            !value && "text-muted-foreground",
            className,
          )}
        >
          <span className="truncate">{value || placeholder}</span>
          <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      {open && (
        <PopoverContent
          className="w-[320px] sm:w-[380px] p-0 shadow-lg"
          align="start"
          onWheel={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
        >
          <Command
            filter={(value, search) => {
              const q = search.trim().toLowerCase();
              if (!q) return 1;
              const v = value.toLowerCase();
              if (v.includes(q)) return 1;

              // Check pure numbers or digits like "80", "080", "080/ 80", "278"
              const digitsMatch = q.match(/\d+/g);
              if (digitsMatch) {
                for (const d of digitsMatch) {
                  const num = parseInt(d, 10);
                  if (!isNaN(num) && num > 0) {
                    const raw = String(num);
                    const pad = String(num).padStart(3, "0");
                    if (
                      v.includes(` ${raw} `) ||
                      v.includes(` ${pad} `) ||
                      v.includes(`-${pad}`) ||
                      v.includes(`-${raw}`) ||
                      v.includes(` ${pad}`) ||
                      v.includes(`${pad} `)
                    ) {
                      return 1;
                    }
                  }
                }
              }
              return 0;
            }}
          >
            <CommandInput
              placeholder="Search by code (e.g. 080, 80), stone, or adhesive…"
              value={search}
              onValueChange={setSearch}
              className="text-xs"
            />
            <CommandList className="max-h-[300px] overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y">
              <CommandEmpty>
                <div className="p-2 text-center text-xs">
                  <p className="text-muted-foreground mb-2">No catalog match found</p>
                  {search && (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="h-7 text-xs w-full"
                      onClick={() => handleCustomInput(search)}
                    >
                      Use &ldquo;{search}&rdquo;
                    </Button>
                  )}
                </div>
              </CommandEmpty>

              <CommandGroup heading="Website Natural Stone Products & Claddings">
                {websiteCatalogItems.map((item) => {
                  const num = item.patternIndex;
                  const numRaw = num ? String(num) : "";
                  const numPadded = num ? String(num).padStart(3, "0") : "";
                  const displayCode = item.code || item.id;
                  const searchKeywords =
                    `${item.name} ${displayCode} ${numRaw} ${numPadded} ${item.id} ${item.description || ""}`.toLowerCase();
                  return (
                    <CommandItem
                      key={item.id}
                      value={searchKeywords}
                      onSelect={() => handleSelect(item)}
                      className="text-xs flex items-center justify-between cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5 truncate">
                        <Globe className="h-3 w-3 text-cyan-600 shrink-0" />
                        <span className="font-medium truncate">{item.name}</span>
                        {Boolean(item.defaultPrice) && (
                          <span className="text-[11px] font-semibold text-emerald-700 shrink-0">
                            (₹{item.defaultPrice}/{item.defaultUnit})
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground shrink-0 ml-2">
                        <span className="rounded bg-cyan-50 text-cyan-800 border border-cyan-200 px-1.5 py-0.5 font-mono font-semibold">
                          {displayCode}
                        </span>
                        {(value === item.name || value === displayCode || value === item.code) && (
                          <Check className="h-3.5 w-3.5 text-primary" />
                        )}
                      </div>
                    </CommandItem>
                  );
                })}
              </CommandGroup>

              <CommandGroup heading="Standard Stone Products">
                {STONE_PRODUCTS_CATALOG.map((item) => (
                  <CommandItem
                    key={item.id}
                    value={item.name}
                    onSelect={() => handleSelect(item)}
                    className="text-xs flex items-center justify-between cursor-pointer"
                  >
                    <span className="font-medium">{item.name}</span>
                    <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                      <span className="rounded bg-slate-100 px-1 py-0.2">{item.defaultUnit}</span>
                      {value === item.name && <Check className="h-3.5 w-3.5 text-primary" />}
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>

              <CommandGroup heading="Overlay Slabs">
                {OVERLAY_SLABS_CATALOG.map((item) => (
                  <CommandItem
                    key={item.id}
                    value={`${item.name} ${item.description || ""} overlay slab`}
                    onSelect={() => handleSelect(item)}
                    className="text-xs flex items-center justify-between cursor-pointer"
                  >
                    <div>
                      <span className="font-medium">{item.name}</span>
                      {Boolean(item.defaultPrice) && (
                        <span className="ml-1 text-[11px] text-emerald-700">
                          (₹{item.defaultPrice}/{item.defaultUnit})
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                      <span className="rounded bg-purple-50 text-purple-800 border border-purple-200 px-1 py-0.2">
                        Overlay Slab
                      </span>
                      {value === item.name && <Check className="h-3.5 w-3.5 text-primary" />}
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>

              <CommandGroup heading="Adhesives">
                {ADHESIVES_CATALOG.map((item) => (
                  <CommandItem
                    key={item.id}
                    value={item.name}
                    onSelect={() => handleSelect(item)}
                    className="text-xs flex items-center justify-between cursor-pointer"
                  >
                    <div>
                      <span className="font-medium">{item.name}</span>
                      {Boolean(item.defaultPrice) && (
                        <span className="ml-1 text-[11px] text-emerald-700">
                          (₹{item.defaultPrice}/{item.defaultUnit})
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                      <span className="rounded bg-amber-50 text-amber-800 border border-amber-200 px-1 py-0.2">
                        Adhesive
                      </span>
                      {value === item.name && <Check className="h-3.5 w-3.5 text-primary" />}
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>

              <CommandGroup heading="Sealers & Repellents">
                {SEALERS_CATALOG.map((item) => (
                  <CommandItem
                    key={item.id}
                    value={item.name}
                    onSelect={() => handleSelect(item)}
                    className="text-xs flex items-center justify-between cursor-pointer"
                  >
                    <div>
                      <span className="font-medium">{item.name}</span>
                      {Boolean(item.defaultPrice) && (
                        <span className="ml-1 text-[11px] text-emerald-700">
                          (₹{item.defaultPrice}/{item.defaultUnit})
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                      <span className="rounded bg-sky-50 text-sky-800 border border-sky-200 px-1 py-0.2">
                        Sealer
                      </span>
                      {value === item.name && <Check className="h-3.5 w-3.5 text-primary" />}
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>

              <CommandGroup heading="Installation & Application Labour">
                {SERVICES_CATALOG.map((item) => (
                  <CommandItem
                    key={item.id}
                    value={item.name}
                    onSelect={() => handleSelect(item)}
                    className="text-xs flex items-center justify-between cursor-pointer"
                  >
                    <div>
                      <span className="font-medium">{item.name}</span>
                      {Boolean(item.defaultPrice) && (
                        <span className="ml-1 text-[11px] text-emerald-700">
                          (₹{item.defaultPrice}/{item.defaultUnit})
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                      <span className="rounded bg-indigo-50 text-indigo-800 border border-indigo-200 px-1 py-0.2">
                        Labour
                      </span>
                      {value === item.name && <Check className="h-3.5 w-3.5 text-primary" />}
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>

              <CommandGroup heading="Transportation & Local Carting">
                {CARTING_CATALOG.map((item) => (
                  <CommandItem
                    key={item.id}
                    value={item.name}
                    onSelect={() => handleSelect(item)}
                    className="text-xs flex items-center justify-between cursor-pointer"
                  >
                    <div>
                      <span className="font-medium">{item.name}</span>
                      {item.defaultPrice ? (
                        <span className="ml-1 text-[11px] text-emerald-700">
                          (₹{item.defaultPrice}/{item.defaultUnit})
                        </span>
                      ) : (
                        <span className="ml-1 text-[11px] text-muted-foreground">(As quoted)</span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                      <span className="rounded bg-amber-50 text-amber-800 border border-amber-200 px-1 py-0.2">
                        Carting
                      </span>
                      {value === item.name && <Check className="h-3.5 w-3.5 text-primary" />}
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      )}
    </Popover>
  );
});
