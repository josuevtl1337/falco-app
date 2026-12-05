import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { IconArrowDownRight, IconArrowUpRight, IconTruck } from "@tabler/icons-react";
import { EXPENSE_CATEGORIES } from "../../types";
import type { ExpenseSummary } from "../../types";

const money = (value: number) =>
    `$${Number(value || 0).toLocaleString("es-AR", { maximumFractionDigits: 0 })}`;

function categoryInfo(category: string) {
    return (
        EXPENSE_CATEGORIES.find((c) => c.value === category) ?? {
            value: category,
            label: category,
            emoji: "📝",
        }
    );
}

function Variation({ current, previous }: { current: number; previous: number }) {
    if (previous <= 0) {
        return <span className="text-xs text-slate-500">nuevo este mes</span>;
    }
    const change = ((current - previous) / previous) * 100;
    if (Math.abs(change) < 1) {
        return <span className="text-xs text-slate-500">igual que el mes pasado</span>;
    }
    // More spending is bad news, so "up" is red.
    const up = change > 0;
    const Icon = up ? IconArrowUpRight : IconArrowDownRight;
    return (
        <span className={`inline-flex items-center gap-0.5 text-xs ${up ? "text-red-400" : "text-emerald-400"}`}>
            <Icon size={12} />
            {Math.abs(change).toFixed(0)}% vs. mes anterior
        </span>
    );
}

export default function ExpenseSummaryPanel({ summary }: { summary: ExpenseSummary | null }) {
    if (!summary || summary.total <= 0) return null;

    const topSuppliers = summary.bySupplier.slice(0, 6);
    const maxSupplier = Math.max(...topSuppliers.map((s) => s.total), 1);

    return (
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
            <Card className="border-slate-800 bg-slate-900/50">
                <CardHeader className="pb-2">
                    <div className="flex items-baseline justify-between gap-3">
                        <CardTitle className="text-base text-slate-200">¿A dónde se fue la plata?</CardTitle>
                        <div className="text-right">
                            <div className="text-xl font-bold text-slate-100">{money(summary.total)}</div>
                            <Variation current={summary.total} previous={summary.previousTotal} />
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="space-y-3">
                    {summary.byCategory.map((category) => {
                        const info = categoryInfo(category.category);
                        return (
                            <div key={category.category}>
                                <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                                    <span className="text-slate-300">
                                        {info.emoji} {info.label}
                                        <span className="ml-2 text-xs text-slate-500">
                                            {category.count} {category.count === 1 ? "gasto" : "gastos"}
                                        </span>
                                    </span>
                                    <span className="font-semibold text-slate-100">
                                        {money(category.total)}
                                        <span className="ml-2 text-xs font-normal text-slate-400">
                                            {(category.share * 100).toFixed(0)}%
                                        </span>
                                    </span>
                                </div>
                                <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                                    <div
                                        className="h-full rounded-full bg-red-500/70"
                                        style={{ width: `${Math.max(category.share * 100, 1)}%` }}
                                    />
                                </div>
                                <div className="mt-0.5 text-right">
                                    <Variation current={category.total} previous={category.previousTotal} />
                                </div>
                            </div>
                        );
                    })}
                </CardContent>
            </Card>

            <Card className="border-slate-800 bg-slate-900/50">
                <CardHeader className="pb-2">
                    <div className="flex items-center gap-2">
                        <IconTruck size={18} className="text-blue-400" />
                        <CardTitle className="text-base text-slate-200">A quién le pagué</CardTitle>
                    </div>
                </CardHeader>
                <CardContent className="space-y-3">
                    {topSuppliers.map((supplier) => (
                        <div key={supplier.supplier_id ?? "none"}>
                            <div className="mb-1 flex justify-between gap-2 text-sm">
                                <span className={supplier.supplier_id === null ? "text-slate-500 italic" : "text-slate-300"}>
                                    {supplier.supplier_name}
                                </span>
                                <span className="font-semibold text-slate-100">{money(supplier.total)}</span>
                            </div>
                            <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
                                <div
                                    className={`h-full rounded-full ${supplier.supplier_id === null ? "bg-slate-600" : "bg-blue-500/70"}`}
                                    style={{ width: `${(supplier.total / maxSupplier) * 100}%` }}
                                />
                            </div>
                        </div>
                    ))}
                    {summary.bySupplier.length > topSuppliers.length && (
                        <p className="text-xs text-slate-500">
                            y {summary.bySupplier.length - topSuppliers.length} más
                        </p>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
