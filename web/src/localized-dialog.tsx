import type { ComponentProps } from "react";
import { X } from "lucide-react";
import { DialogContent, DialogClose } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useI18n } from "./i18n";

export function LocalizedDialogContent({
  children,
  ...props
}: ComponentProps<typeof DialogContent>) {
  const { t } = useI18n();
  return (
    <DialogContent {...props} showCloseButton={false}>
      {children}
      <DialogClose
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="absolute right-2 top-2"
            aria-label={t("Close")}
          />
        }
      >
        <X />
      </DialogClose>
    </DialogContent>
  );
}
