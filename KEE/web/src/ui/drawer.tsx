/* 右侧抽屉：对话证据等「对照着看、不离开当前页」的面板。 */
import { Dialog as RadixDialog } from "radix-ui";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { IconButton } from "./index";

export function SideDrawer({
  open,
  onOpenChange,
  title,
  description,
  closeLabel,
  children,
  footer,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  closeLabel: string;
  children?: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="u-modal-scrim fixed inset-0 z-50" />
        <RadixDialog.Content className="u-drawer-panel fixed inset-y-0 right-0 z-50 flex w-full max-w-lg flex-col border-l border-line outline-none">
          <div className="flex shrink-0 items-start gap-3 border-b border-line px-4 py-3">
            <div className="min-w-0 flex-1">
              <RadixDialog.Title className="text-title text-ink">
                {title}
              </RadixDialog.Title>
              {description ? (
                <RadixDialog.Description className="mt-1 text-small text-ink-2">
                  {description}
                </RadixDialog.Description>
              ) : (
                <RadixDialog.Description className="sr-only">
                  {typeof title === "string" ? title : ""}
                </RadixDialog.Description>
              )}
            </div>
            <RadixDialog.Close asChild>
              <IconButton label={closeLabel} size="sm" variant="ghost">
                <X size={14} />
              </IconButton>
            </RadixDialog.Close>
          </div>
          {children && (
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 u-scroll">
              {children}
            </div>
          )}
          {footer && (
            <div className="flex shrink-0 justify-end gap-2 border-t border-line px-4 py-3">
              {footer}
            </div>
          )}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
