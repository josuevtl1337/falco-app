import { useEffect, useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { formatARS } from "@/modules/commons/utils/helpers";
import type { IProfitabilityRow } from "../types";
import { formatPercent, marginTone } from "./profitability-format";

interface ProfitabilityDetailProps {
  row: IProfitabilityRow | null;
  target: number;
  onClose: () => void;
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between py-1 text-sm ${strong ? "font-semibold text-foreground" : "text-muted-foreground"}`}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

export default function ProfitabilityDetail({ row, target, onClose }: ProfitabilityDetailProps) {
  const [simulatedPrice, setSimulatedPrice] = useState("");

  useEffect(() => {
    setSimulatedPrice(row ? String(row.price) : "");
  }, [row]);

  const price = Number(simulatedPrice || 0);
  const simulatedProfit = row ? price - row.total_cost : 0;
  const simulatedMargin = row && price > 0 ? simulatedProfit / price : null;
  const isSimulating = row !== null && price !== row.price;

  return (
    <Sheet open={row !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        {row && (
          <>
            <SheetHeader>
              <SheetTitle>{row.name}</SheetTitle>
              <SheetDescription>
                {row.category ?? "Sin categoría"}
                {row.recipe_name ? ` · receta "${row.recipe_name}"` : ""}
              </SheetDescription>
            </SheetHeader>

            <div className="space-y-5 px-4 pb-6">
              {row.status === "no_recipe" ? (
                <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-300">
                  Este producto no tiene receta, así que no se puede saber cuánto cuesta. Vinculalo a
                  una receta desde la Carta o creala en la pestaña Recetas.
                </p>
              ) : (
                <>
                  <section>
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Cuánto cuesta hacerlo
                    </h3>
                    <div className="space-y-2">
                      {row.ingredients.length === 0 && (
                        <p className="text-sm text-muted-foreground">La receta no tiene ingredientes cargados.</p>
                      )}
                      {row.ingredients.map((ingredient, index) => (
                        <div key={`${ingredient.name}-${index}`}>
                          <div className="flex justify-between text-sm">
                            <span>
                              {ingredient.name}
                              <span className="ml-1 text-xs text-muted-foreground">
                                {ingredient.quantity} {ingredient.unit}
                              </span>
                            </span>
                            <span className="font-medium">{formatARS(ingredient.cost)}</span>
                          </div>
                          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                            <div
                              className="h-full rounded-full bg-purple-500/70"
                              style={{ width: `${ingredient.share * 100}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 border-t pt-2">
                      <Line label="Receta" value={formatARS(row.recipe_cost)} />
                      <Line label="Gastos fijos por unidad" value={formatARS(row.fixed_cost)} />
                      <Line label="Costo total" value={formatARS(row.total_cost)} strong />
                    </div>
                  </section>

                  <section className="rounded-lg border p-4">
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Cuánto deja
                    </h3>
                    <Line label="Precio en carta" value={formatARS(row.price)} />
                    <Line label="Ganancia por unidad" value={formatARS(row.profit)} strong />
                    <Line label="Margen" value={formatPercent(row.margin)} strong />
                    <Line
                      label={`Vendidos este mes (${row.units_sold})`}
                      value={formatARS(row.profit_total)}
                    />
                    {row.target_price !== null && row.status === "below_target" && (
                      <p className="mt-3 text-sm text-amber-300">
                        Para llegar al {formatPercent(target)} de margen tendría que costar{" "}
                        <strong>{formatARS(row.target_price)}</strong> (o bajar el costo de la receta).
                      </p>
                    )}
                  </section>

                  <section className="rounded-lg border border-dashed p-4">
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      ¿Y si cambio el precio?
                    </h3>
                    <div className="flex gap-2">
                      <Input
                        type="number"
                        min={0}
                        step={100}
                        value={simulatedPrice}
                        onChange={(event) => setSimulatedPrice(event.target.value)}
                      />
                      {row.target_price !== null && (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setSimulatedPrice(String(row.target_price))}
                        >
                          Precio objetivo
                        </Button>
                      )}
                    </div>
                    {isSimulating && (
                      <div className="mt-3">
                        <Line label="Ganancia por unidad" value={formatARS(simulatedProfit)} />
                        <div className="flex justify-between py-1 text-sm font-semibold">
                          <span>Margen</span>
                          <span className={marginTone(simulatedMargin, target)}>
                            {formatPercent(simulatedMargin)}
                          </span>
                        </div>
                        {row.units_sold > 0 && (
                          <Line
                            label="Con las ventas de este mes"
                            value={`${formatARS(simulatedProfit * row.units_sold)} (${
                              simulatedProfit >= row.profit ? "+" : "−"
                            }${formatARS(Math.abs(simulatedProfit - row.profit) * row.units_sold)})`}
                          />
                        )}
                        <p className="mt-2 text-xs text-muted-foreground">
                          Es solo una simulación: el precio real se cambia en la Carta.
                        </p>
                      </div>
                    )}
                  </section>
                </>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
