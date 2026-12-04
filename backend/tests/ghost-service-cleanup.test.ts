import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { loadMemoryDb } from "./helpers/memory-db.ts";

const db = await loadMemoryDb();
const { hideGhostApiService } = await import("../db.ts");

const outboxCount = () =>
  (db.prepare("SELECT count(*) AS c FROM sync_outbox WHERE entity_type = 'services'").get() as { c: number }).c;

describe("limpieza del servicio fantasma API", () => {
  db.prepare("DELETE FROM services WHERE name = 'API'").run();
  const id = Number(
    db
      .prepare("INSERT INTO services (name, monthly_amount, due_day, category, icon) VALUES ('API', 0, 1, 'software', 'code')")
      .run().lastInsertRowid,
  );

  it("desactiva el servicio fantasma si está activo", () => {
    hideGhostApiService(db);
    assert.equal((db.prepare("SELECT active FROM services WHERE id = ?").get(id) as { active: number }).active, 0);
  });

  it("no encola nada en la sync cuando ya estaba desactivado", () => {
    const before = outboxCount();
    hideGhostApiService(db);
    hideGhostApiService(db);
    assert.equal(outboxCount(), before);
  });
});
