import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  IconTruck,
  IconLeaf,
  IconToolsKitchen2,
  IconReceipt,
  IconCurrencyDollar,
  IconChartPie,
  IconCloudUpload,
} from "@tabler/icons-react";
import RawMaterialsTab from "./components/raw-materials-tab";
import SuppliersTab from "./components/suppliers-tab";
import RecipesTab from "./components/recipes-tab";
import FixedCostsTab from "./components/fixed-costs-tab";
import CatalogSyncPanel from "./components/catalog-sync-panel";
import ProfitabilityTab from "./components/profitability-tab";

// The old "Productos" tab (cost_products, a parallel price suggested by markup) is hidden on
// purpose: the source of truth for prices is the menu. Its data and endpoints are kept.
function CostEnginePage() {
  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-8">
      <div>
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight">Motor de Costos</h1>
          <IconCurrencyDollar size={22} className="text-emerald-400" />
        </div>
        <p className="text-sm text-muted-foreground mt-0.5">
          Cuánto cuesta hacer cada producto, a cuánto lo vendés y cuánto te deja
        </p>
      </div>

      <Tabs defaultValue="profitability" className="w-full">
        <TabsList className="grid w-full grid-cols-6">
          <TabsTrigger value="profitability" className="gap-1.5">
            <IconChartPie size={16} />
            Rentabilidad
          </TabsTrigger>
          <TabsTrigger value="raw-materials" className="gap-1.5">
            <IconLeaf size={16} />
            Materias Primas
          </TabsTrigger>
          <TabsTrigger value="recipes" className="gap-1.5">
            <IconToolsKitchen2 size={16} />
            Recetas
          </TabsTrigger>
          <TabsTrigger value="fixed-costs" className="gap-1.5">
            <IconReceipt size={16} />
            Gastos Fijos
          </TabsTrigger>
          <TabsTrigger value="suppliers" className="gap-1.5">
            <IconTruck size={16} />
            Proveedores
          </TabsTrigger>
          <TabsTrigger value="catalog-sync" className="gap-1.5">
            <IconCloudUpload size={16} />
            Sync
          </TabsTrigger>
        </TabsList>

        <TabsContent value="profitability" className="mt-6">
          <ProfitabilityTab />
        </TabsContent>

        <TabsContent value="raw-materials" className="mt-6">
          <RawMaterialsTab />
        </TabsContent>

        <TabsContent value="recipes" className="mt-6">
          <RecipesTab />
        </TabsContent>

        <TabsContent value="fixed-costs" className="mt-6">
          <p className="mb-4 text-sm text-muted-foreground">
            En la rentabilidad se suman los gastos fijos globales "por ítem". Los "por minuto" no se
            aplican porque los productos de la carta no tienen tiempo de preparación.
          </p>
          <FixedCostsTab />
        </TabsContent>

        <TabsContent value="suppliers" className="mt-6">
          <SuppliersTab />
        </TabsContent>

        <TabsContent value="catalog-sync" className="mt-6">
          <CatalogSyncPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default CostEnginePage;
