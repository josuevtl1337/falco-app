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
  const nextBalance = balance + (Number.isFinite(signedAmount) ? signedAmount : 0);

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
          date: new Date().toISOString().slice(0, 10),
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
            {customerName} · saldo actual {formatARS(balance)}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant={kind === "credit" ? "default" : "outline"}
              onClick={() => setKind("credit")}
            >
              Abono (baja la deuda)
            </Button>
            <Button
              type="button"
              variant={kind === "charge" ? "default" : "outline"}
              onClick={() => setKind("charge")}
            >
              Cargo (sube la deuda)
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
            placeholder="Motivo (obligatorio)"
          />
          <div className="flex justify-between rounded-md bg-muted/20 p-3 text-sm">
            <span className="text-slate-400">Saldo después del ajuste</span>
            <span className="font-semibold text-white">{formatARS(nextBalance)}</span>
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
