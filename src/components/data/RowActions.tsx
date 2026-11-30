import { MoreHorizontal, Pencil, Share2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useRoles } from "@/hooks/use-roles";
import { useTranslation } from "react-i18next";

export function RowActions({
  onEdit,
  onShare,
  onDelete,
  extra,
  canEdit,
  canShare,
  canDelete,
  shareLabel,
}: {
  onEdit?: () => void;
  onShare?: () => void;
  onDelete?: () => void;
  extra?: React.ReactNode;
  /** Override default role check. Defaults to any staff role. */
  canEdit?: boolean;
  /** Override default role check. Defaults to true for all authenticated staff. */
  canShare?: boolean;
  /** Override default role check. Defaults to admin/sales_manager only. */
  canDelete?: boolean;
  shareLabel?: string;
}) {
  const { t } = useTranslation();
  const roles = useRoles();
  const editVisible = onEdit && (canEdit ?? roles.canWrite);
  const shareVisible = onShare && (canShare ?? true);
  const deleteVisible = onDelete && (canDelete ?? roles.canDelete);
  if (!editVisible && !shareVisible && !deleteVisible && !extra) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={(e) => e.stopPropagation()}
          aria-label={t("common.actions", "Row actions")}
        >
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
        {editVisible && (
          <DropdownMenuItem onSelect={() => onEdit!()}>
            <Pencil className="mr-2 h-4 w-4 text-slate-700" /> {t("common.edit", "Edit")}
          </DropdownMenuItem>
        )}
        {shareVisible && (
          <DropdownMenuItem onSelect={() => onShare!()}>
            <Share2 className="mr-2 h-4 w-4 text-emerald-600" />{" "}
            {shareLabel ?? t("common.share", "Share")}
          </DropdownMenuItem>
        )}
        {deleteVisible && (
          <DropdownMenuItem
            className="text-destructive focus:text-destructive"
            onSelect={() => onDelete!()}
          >
            <Trash2 className="mr-2 h-4 w-4" /> {t("common.delete", "Delete")}
          </DropdownMenuItem>
        )}
        {Boolean(editVisible || shareVisible || deleteVisible) && Boolean(extra) && (
          <DropdownMenuSeparator />
        )}
        {extra}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
