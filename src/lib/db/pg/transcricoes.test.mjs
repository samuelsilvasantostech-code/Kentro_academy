// As transcrições que vão para o Doca: todas lidas, sem cortar, e todas de aulas que existem.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { transcriptsFromFolder } from "./copiar.ts";

test("lê db/transcricoes inteiro", async () => {
  const list = await transcriptsFromFolder(path.join(import.meta.dirname, "..", "..", "..", "..", "db", "transcricoes"));
  assert.ok(list.length >= 50);
  assert.ok(list.every((t) => /^[\w-]{6,}$/.test(t.lesson_id) && t.body.length > 0));
});

test("arquivo grande demais é recusado, não cortado", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "tr-"));
  await writeFile(path.join(dir, "abc123.txt"), "x".repeat(200_001));
  await assert.rejects(() => transcriptsFromFolder(dir), /passa de/);
});
