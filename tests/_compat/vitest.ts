// Camada mínima para rodar testes escritos no estilo vitest (describe/it/expect) com o executor nativo do Node (node:test),
// o mesmo usado nos outros testes do projeto. Cobre só os verificadores que esses testes usam.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

export { describe, it };

export function expect(recebido: any) {
  return {
    toBe: (esperado: any) => assert.strictEqual(recebido, esperado),
    toEqual: (esperado: any) => assert.deepStrictEqual(recebido, esperado),
    toBeNull: () => assert.strictEqual(recebido, null),
    toHaveLength: (n: number) => assert.strictEqual(recebido?.length, n),
    toContain: (item: any) => assert.ok(recebido?.includes?.(item), `esperava conter ${JSON.stringify(item)}`),
    toMatchObject: (parcial: Record<string, any>) => {
      for (const [k, v] of Object.entries(parcial)) assert.deepStrictEqual(recebido?.[k], v);
    },
  };
}
