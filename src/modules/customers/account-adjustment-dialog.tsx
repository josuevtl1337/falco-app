import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { formatARS } from "@/modules/commons/utils/helpers";
import { describeBalance } from "./utils/balance";
import { todayLocal } from "@/modules/commons/utils/date";

type AdjustmentKind = "charge" | "credit";

interface AccountAdjustmentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  apiUrl: string;
  customerId: number | null;
  customerName?: string;
  balance: number;
  onSaved: () => Promise<void> | void;
}

export function AccountAdjustmentDialog({
  open,
  onOpenChange,
  apiUrl,
  customerId,
  customerName,
  balance,
  onSaved,
}: AccountAdjustmentDialogProps) {
  const [kind, setKind] = useState<AdjustmentKind>("credit");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setKind("credit");
      setAmount("");
      setReason("");
    }
  }, [open]);

  const numericAmount = Number(amount);
  const isValid = numericAmount > 0 && reason.trim().length > 0;
  const signedAmount = kind === "charge" ? numericAmount : -numericAmount;
  const current = describeBalance(balance);
  const next = describeBalance(balance + (Number.isFinite(signedAmount) ? signedAmount : 0));

  const save = async () => {
    if (!customerId || !isValid) return;
    setSaving(true);
    try {
      const response = await fetch(`${apiUrl}/customers/${customerId}/adjustments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: signedAmount,
          reason: reason.trim(),
          date: todayLocal(),
        }),
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || "No se pudo registrar el ajuste");
      }
      toast.success("Ajuste registrado");
      onOpenChange(false);
      await onSaved();
    } catch (err: any) {
      toast.error(err.message || "No se pudo registrar el ajuste");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-[var(--card-background)] border-[var(--card-border)] text-white sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle>Ajustar saldo</DialogTitle>
          <DialogDescription>
            {customerName} · {current.label.toLowerCase()} {formatARS(current.amount)}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant={kind === "credit" ? "default" : "outline"}
              onClick={() => setKind("credit")}
            >
              A favor
            </Button>
            <Button
              type="button"
              variant={kind === "charge" ? "default" : "outline"}
              onClick={() => setKind("charge")}
            >
              Debe
            </Button>
          </div>
          <Input
            type="number"
            min={0}
            step={1}
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            placeholder="Monto"
          />
          <Input
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Motivo"
          />
          <div className="flex justify-between rounded-md bg-muted/20 p-3 text-sm">
            <span className="text-slate-400">Después del ajuste</span>
            <span className={next.tone === "credit" ? "font-semibold text-emerald-400" : "font-semibold text-white"}>
              {next.label} {next.tone === "settled" ? "" : formatARS(next.amount)}
            </span>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={save} disabled={!isValid || saving}>
            Registrar ajuste
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default AccountAdjustmentDialog;
