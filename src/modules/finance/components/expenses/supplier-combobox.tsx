import { useEffect, useMemo, useState } from "react";
import { Command } from "cmdk";
import { IconCheck, IconChevronDown, IconPlus, IconX } from "@tabler/icons-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { ISupplier } from "@/modules/cost-engine/types";

const SUPPLIERS_API = "http://localhost:3001/api/cost-engine/suppliers";

interface SupplierComboboxProps {
    value: number | null;
    onChange: (supplierId: number | null) => void;
}

export default function SupplierCombobox({ value, onChange }: SupplierComboboxProps) {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState("");
    const [suppliers, setSuppliers] = useState<ISupplier[]>([]);
    const [creating, setCreating] = useState(false);

    const loadSuppliers = async () => {
        try {
            const response = await fetch(SUPPLIERS_API);
            if (!response.ok) throw new Error();
            setSuppliers(await response.json());
        } catch {
            toast.error("No se pudieron cargar los proveedores");
        }
    };

    useEffect(() => {
        loadSuppliers();
    }, []);

    const selected = suppliers.find((supplier) => supplier.id === value) ?? null;
    const trimmedQuery = query.trim();
    const exactMatch = useMemo(
        () =>
            suppliers.some(
                (supplier) => supplier.name.toLowerCase() === trimmedQuery.toLowerCase(),
            ),
        [suppliers, trimmedQuery],
    );

    const select = (supplierId: number | null) => {
        onChange(supplierId);
        setQuery("");
        setOpen(false);
    };

    const createSupplier = async () => {
        if (!trimmedQuery || creating) return;
        setCreating(true);
        try {
            const response = await fetch(SUPPLIERS_API, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name: trimmedQuery }),
            });
            if (!response.ok) throw new Error();
            const created = (await response.json()) as { id: number };
            await loadSuppliers();
            toast.success(`Proveedor "${trimmedQuery}" creado`);
            select(Number(created.id));
        } catch {
            toast.error("No se pudo crear el proveedor (¿ya existe?)");
        } finally {
            setCreating(false);
        }
    };

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <div className="flex gap-2">
                <PopoverTrigger asChild>
                    <Button
                        type="button"
                        variant="outline"
                        role="combobox"
                        aria-expanded={open}
                        className="flex-1 justify-between bg-slate-900 border-slate-700 text-slate-200 font-normal"
                    >
                        {selected ? selected.name : <span className="text-slate-500">Sin proveedor</span>}
                        <IconChevronDown size={16} className="opacity-50" />
                    </Button>
                </PopoverTrigger>
                {selected && (
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        title="Quitar proveedor"
                        onClick={() => onChange(null)}
                        className="text-slate-500 hover:text-slate-200"
                    >
                        <IconX size={16} />
                    </Button>
                )}
            </div>
            <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-[280px] p-0 bg-slate-900 border-slate-700">
                <Command className="text-slate-200" loop>
                    <Command.Input
                        value={query}
                        onValueChange={setQuery}
                        placeholder="Buscar o crear proveedor…"
                        className="w-full border-b border-slate-700 bg-transparent px-3 py-2 text-sm outline-none placeholder:text-slate-500"
                    />
                    <Command.List className="max-h-[240px] overflow-y-auto p-1">
                        <Command.Empty className="px-3 py-2 text-sm text-slate-500">
                            No hay proveedores con ese nombre.
                        </Command.Empty>
                        {suppliers.map((supplier) => (
                            <Command.Item
                                key={supplier.id}
                                value={`${supplier.name} ${supplier.id}`}
                                onSelect={() => select(supplier.id)}
                                className="flex cursor-pointer items-center justify-between rounded px-3 py-2 text-sm data-[selected=true]:bg-slate-800"
                            >
                                <span>{supplier.name}</span>
                                {supplier.id === value && <IconCheck size={14} />}
                            </Command.Item>
                        ))}
                        {trimmedQuery && !exactMatch && (
                            <Command.Item
                                value={`__create__ ${trimmedQuery}`}
                                onSelect={createSupplier}
                                disabled={creating}
                                className="flex cursor-pointer items-center gap-2 rounded px-3 py-2 text-sm text-[var(--primary)] data-[selected=true]:bg-slate-800"
                            >
                                <IconPlus size={14} />
                                Crear proveedor «{trimmedQuery}»
                            </Command.Item>
                        )}
                    </Command.List>
                </Command>
            </PopoverContent>
        </Popover>
    );
}
