import { useCallback, useEffect, useMemo, useState } from "react";
import {
  IconAlertTriangle,
  IconArrowsSort,
  IconChartPie,
  IconCoin,
  IconInfoCircle,
  IconSearch,
  IconToolsKitchen2Off,
} from "@tabler/icons-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import MonthSelector from "@/modules/finance/components/month-selector";
import { formatARS } from "@/modules/commons/utils/helpers";
import type { IProfitabilityResponse, IProfitabilityRow } from "../types";
import ProfitabilityDetail from "./profitability-detail";
import { formatPercent, marginTone } from "./profitability-format";

const API_BASE = "http://localhost:3001/api/cost-engine";
const TARGET_STORAGE_KEY = "falco.costEngine.targetMargin";
const DEFAULT_TARGET = 0.65;

type StatusFilter = "all" | "below_target" | "no_recipe";
type SortKey = "name" | "total_cost" | "price" | "profit" | "margin" | "units_sold" | "profit_total";

function readStoredTarget(): number {
  const stored = Number(localStorage.getItem(TARGET_STORAGE_KEY));
  return stored > 0 && stored < 1 ? stored : DEFAULT_TARGET;
}

const STATUS_LABEL: Record<IProfitabilityRow["status"], string> = {
  ok: "",
  below_target: "Margen bajo",
  no_recipe: "Sin receta",
  no_price: "Sin precio",
};

function Kpi({
  label,
  value,
  hint,
  icon: Icon,
  tone,
  active,
  onClick,
}: {
  label: string;
  value: string;
  hint?: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  tone: string;
  active?: boolean;
  onClick?: () => void;
}) {
  return (
    <Card
      onClick={onClick}
      className={`transition-colors ${onClick ? "cursor-pointer hover:border-foreground/30" : ""} ${
        active ? "border-foreground/50 bg-muted/40" : ""
      }`}
    >
      <CardContent className="px-5 pt-4 pb-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</span>
          <Icon size={18} className={tone} />
        </div>
        <div className={`text-2xl font-bold ${tone}`}>{value}</div>
        {hint && <div className="mt-1 text-xs text-muted-foreground">{hint}</div>}
      </CardContent>
    </Card>
  );
}

export default function ProfitabilityTab() {
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [target, setTarget] = useState(readStoredTarget);
  const [targetInput, setTargetInput] = useState(() => String(Math.round(readStoredTarget() * 100)));
  const [data, setData] = useState<IProfitabilityResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [category, setCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({ key: "margin", dir: "asc" });
  const [selected, setSelected] = useState<IProfitabilityRow | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`${API_BASE}/profitability?month=${month}&year=${year}&target=${target}`);
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error || "No se pudo calcular la rentabilidad");
      }
      setData(await response.json());
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [month, year, target]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const commitTarget = () => {
    const percent = Number(targetInput);
    if (percent > 0 && percent < 100) {
      const next = percent / 100;
      setTarget(next);
      localStorage.setItem(TARGET_STORAGE_KEY, String(next));
    } else {
      setTargetInput(String(Math.round(target * 100)));
    }
  };

  const categories = useMemo(
    () => [...new Set((data?.rows ?? []).map((row) => row.category ?? "Sin categoría"))].sort(),
    [data],
  );

  const rows = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = (data?.rows ?? []).filter((row) => {
      if (statusFilter !== "all" && row.status !== statusFilter) return false;
      if (category !== "all" && (row.category ?? "Sin categoría") !== category) return false;
      if (query && !row.name.toLowerCase().includes(query)) return false;
      return true;
    });
    const factor = sort.dir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      // Items without recipe have no meaningful numbers: always last.
      if ((a.status === "no_recipe") !== (b.status === "no_recipe")) return a.status === "no_recipe" ? 1 : -1;
      if (sort.key === "name") return a.name.localeCompare(b.name) * factor;
      // Missing values (no price) always go last; comparing two -Infinity would give NaN.
      const left = a[sort.key] as number | null | undefined;
      const right = b[sort.key] as number | null | undefined;
      if (left == null || right == null) return left == null ? (right == null ? 0 : 1) : -1;
      return (left - right) * factor;
    });
  }, [data, statusFilter, category, search, sort]);

  const toggleSort = (key: SortKey) =>
    setSort((current) =>
      current.key === key ? { key, dir: current.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "name" ? "asc" : "desc" },
    );

  const toggleStatus = (status: StatusFilter) =>
    setStatusFilter((current) => (current === status ? "all" : status));

  const SortHead = ({ label, column, className }: { label: string; column: SortKey; className?: string }) => (
    <TableHead className={className}>
      <button
        type="button"
        onClick={() => toggleSort(column)}
        className={`inline-flex items-center gap-1 hover:text-foreground ${sort.key === column ? "text-foreground" : ""}`}
      >
        {label}
        <IconArrowsSort size={12} className="opacity-50" />
      </button>
    </TableHead>
  );

  const summary = data?.summary;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="text-sm text-muted-foreground">
          Precio real de la carta contra el costo de la receta. Tocá un producto para ver el detalle.
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              Margen objetivo
              <Tooltip>
                <TooltipTrigger asChild>
                  <IconInfoCircle size={13} className="cursor-help" />
                </TooltipTrigger>
                <TooltipContent className="max-w-xs">
                  Margen = qué parte del precio te queda de ganancia. Un café a $5.000 que cuesta $1.500
                  deja $3.500: 70% de margen. No es lo mismo que el markup (233% sobre el costo).
                </TooltipContent>
              </Tooltip>
            </span>
            <div className="flex items-center gap-1">
              <Input
                type="number"
                min={1}
                max={99}
                value={targetInput}
                onChange={(event) => setTargetInput(event.target.value)}
                onBlur={commitTarget}
                onKeyDown={(event) => event.key === "Enter" && commitTarget()}
                className="w-20"
              />
              <span>%</span>
            </div>
          </label>
          <MonthSelector month={month} year={year} onMonthChange={setMonth} onYearChange={setYear} />
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi
          label="Margen promedio"
          value={formatPercent(summary?.weighted_margin ?? null)}
          hint={summary?.weighted_margin === null ? "Sin ventas este mes" : "Ponderado por lo vendido"}
          icon={IconChartPie}
          tone={marginTone(summary?.weighted_margin ?? null, target)}
        />
        <Kpi
          label="Ganancia del mes"
          value={formatARS(summary?.profit_total ?? 0)}
          hint="Precio menos costo, por unidades vendidas"
          icon={IconCoin}
          tone="text-emerald-400"
        />
        <Kpi
          label="Bajo el objetivo"
          value={String(summary?.below_target ?? 0)}
          hint={statusFilter === "below_target" ? "Mostrando solo estos" : "Tocá para filtrar"}
          icon={IconAlertTriangle}
          tone={summary?.below_target ? "text-red-400" : "text-muted-foreground"}
          active={statusFilter === "below_target"}
          onClick={() => toggleStatus("below_target")}
        />
        <Kpi
          label="Sin receta"
          value={String(summary?.no_recipe ?? 0)}
          hint={statusFilter === "no_recipe" ? "Mostrando solo estos" : "No se puede calcular su costo"}
          icon={IconToolsKitchen2Off}
          tone={summary?.no_recipe ? "text-amber-400" : "text-muted-foreground"}
          active={statusFilter === "no_recipe"}
          onClick={() => toggleStatus("no_recipe")}
        />
      </div>

      <div className="flex flex-col gap-2 md:flex-row">
        <div className="relative flex-1">
          <IconSearch size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar producto…"
            className="pl-9"
          />
        </div>
        <select
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          className="h-9 rounded-md border bg-transparent px-3 text-sm"
        >
          <option value="all">Todas las categorías</option>
          {categories.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </div>

      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <SortHead label="Producto" column="name" />
              <SortHead label="Costo" column="total_cost" className="text-right" />
              <SortHead label="Precio" column="price" className="text-right" />
              <SortHead label="Ganancia" column="profit" className="text-right" />
              <SortHead label="Margen" column="margin" className="text-right" />
              <SortHead label="Vendidos" column="units_sold" className="text-right" />
              <SortHead label="Dejó en el mes" column="profit_total" className="text-right" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && !data && (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">
                  Calculando…
                </TableCell>
              </TableRow>
            )}
            {!loading && rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">
                  No hay productos con estos filtros.
                </TableCell>
              </TableRow>
            )}
            {rows.map((row) => {
              const noNumbers = row.status === "no_recipe";
              return (
                <TableRow
                  key={row.menu_item_id}
                  onClick={() => setSelected(row)}
                  className="cursor-pointer"
                >
                  <TableCell>
                    <div className="font-medium">{row.name}</div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      {row.category ?? "Sin categoría"}
                      {STATUS_LABEL[row.status] && (
                        <Badge
                          variant="outline"
                          className={
                            row.status === "below_target"
                              ? "border-red-500/40 text-red-400"
                              : "border-amber-500/40 text-amber-400"
                          }
                        >
                          {STATUS_LABEL[row.status]}
                        </Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-right">{noNumbers ? "—" : formatARS(row.total_cost)}</TableCell>
                  <TableCell className="text-right">{formatARS(row.price)}</TableCell>
                  <TableCell className="text-right">{noNumbers ? "—" : formatARS(row.profit)}</TableCell>
                  <TableCell className={`text-right font-semibold ${marginTone(row.margin, target)}`}>
                    {formatPercent(row.margin)}
                  </TableCell>
                  <TableCell className="text-right">{row.units_sold}</TableCell>
                  <TableCell className="text-right font-medium">
                    {noNumbers ? "—" : formatARS(row.profit_total)}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <ProfitabilityDetail row={selected} target={target} onClose={() => setSelected(null)} />
    </div>
  );
}
