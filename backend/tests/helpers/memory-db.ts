// Models import the db.ts singleton, which opens FALCO_DB_PATH (default "app.db", the real
// business data). Tests must point it at memory BEFORE the first import of db.ts or a model.
process.env.FALCO_DB_PATH = ":memory:";

export async function loadMemoryDb() {
  const mod = await import("../../db.ts");
  return mod.default;
}
