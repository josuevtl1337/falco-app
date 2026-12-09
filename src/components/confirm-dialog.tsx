import { useCallback, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface ConfirmOptions {
  title: string;
  description?: ReactNode;
  confirmText?: string;
  cancelText?: string;
  destructive?: boolean;
}

/**
 * In-app replacement for window.confirm().
 *
 * The Tauri desktop app on macOS (wry/WKWebView) has no handler for JavaScript confirm panels,
 * so window.confirm() returns false right away without showing anything. This works the same
 * in the desktop app and in the browser.
 *
 * Usage: const [confirm, confirmDialog] = useConfirm();
 *        if (!(await confirm({ title: "¿Borrar?" }))) return;
 *        ...and render {confirmDialog} once in the component.
 */
export function useConfirm(): [
  (options: ConfirmOptions) => Promise<boolean>,
  ReactNode,
] {
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((value: boolean) => void) | null>(null);

  const confirm = useCallback((next: ConfirmOptions) => {
    // A second call while one is open answers the first one with "no".
    resolver.current?.(false);
    setOptions(next);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const close = (value: boolean) => {
    resolver.current?.(value);
    resolver.current = null;
    setOptions(null);
  };

  const dialog = (
    <Dialog
      open={options !== null}
      onOpenChange={(open) => !open && close(false)}
    >
      <DialogContent className="bg-[var(--card-background)] border-[var(--card-border)] text-white sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle>{options?.title}</DialogTitle>
          {options?.description && (
            <DialogDescription>{options.description}</DialogDescription>
          )}
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => close(false)}>
            {options?.cancelText ?? "Cancelar"}
          </Button>
          <Button
            variant={options?.destructive ? "destructive" : "default"}
            onClick={() => close(true)}
            autoFocus
          >
            {options?.confirmText ?? "Confirmar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  return [confirm, dialog];
}
