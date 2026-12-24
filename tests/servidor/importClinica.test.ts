import { test } from "node:test";
import assert from "node:assert/strict";
import { acharPaciente, dataValida, lerHora, prepararAgenda, prepararHistorico, chaveDaConsulta } from "../../src/lib/importClinicaRegras.ts";

const P = [
  { id: "1", nome: "Ana Souza", cpf: "11111111111", telefone: "5511999998888" },
  { id: "2", nome: "João Lima", cpf: null, telefone: "(11) 98888-7777" },
  { id: "3", nome: "João Lima", cpf: "33333333333", telefone: "(21) 97777-6666" },
  { id: "4", nome: "Pedro Souza", cpf: null, telefone: "11999998888" },
];
const id = (v: any) => (acharPaciente(v, P) as any).paciente?.id ?? null;
const linha = (values: any, extras: any[] = []) => ({ line: 1, values, extras });

test("liga ao paciente certo e, na dúvida, não liga a ninguém", () => {
  assert.equal(id({ cpf: "111.111.111-11", paciente: "outro nome" }), "1");
  assert.equal(id({ paciente: "Ana", telefone: "11 99999-8888" }), "1"); // mesmo telefone do Pedro: o nome desempata
  assert.equal(id({ telefone: "11999998888" }), null);
  assert.equal(id({ paciente: "João Lima" }), null); // dois homônimos
  assert.equal(id({ paciente: "joao lima", telefone: "21977776666" }), "3");
  assert.equal(id({ paciente: "Ana Souza", cpf: "99999999999" }), null); // outro CPF é outra pessoa
  assert.equal(id({ paciente: "Maria" }), null);
});

test("datas e horas", () => {
  assert.equal(dataValida("31/02/2025"), "");
  assert.equal(dataValida("5/3/2025 14:00"), "2025-03-05");
  assert.deepEqual(["14:30", "9h", "14h05", "05/03/2025 08:15", "2025-03-05T10:00", "0.5", "25:00", "abc", "05/03/2025"].map(lerHora),
    ["14:30", "09:00", "14:05", "08:15", "10:00", "12:00", "", "", ""]);
});

test("histórico: recusa o que é duvidoso, pula repetido e guarda colunas extras", () => {
  const l = linha({ paciente: "Ana Souza", data: "10/03/2025", historico: "ok" }, [{ header: "Peso", value: "60" }]);
  const r = prepararHistorico([l, l, linha({ paciente: "João Lima", data: "10/03/2025", historico: "x" }), linha({ paciente: "Ana Souza", historico: "x" }), linha({ paciente: "Ana Souza", data: "10/03/2025" })], P, new Set());
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].values.__registro.paciente_id, "1");
  assert.equal(r.rows[0].values.__registro.observacoes, "Peso: 60");
  assert.equal(r.rejected.length, 3);
  assert.match(r.notes[0], /^1 registro/);
});

test("agenda: passado vira finalizado, cancelada fica de fora, repetida é pulada", () => {
  const futura = { paciente: "Ana Souza", data: "15/02/2027", hora: "14:30", profissional: "Dra. Paula", status: "Confirmado" };
  const r = prepararAgenda([linha(futura), linha({ paciente: "Zé", data: "15/02/2020 09:00" }), linha({ ...futura, hora: "15:00", status: "Cancelado" })], P, new Set(), "2026-12-24");
  assert.deepEqual(r.rows.map((x) => [x.values.__registro.status, x.values.__registro.time, x.values.__registro.patient_id]), [["Confirmado", "14:30", "1"], ["Finalizado", "09:00", null]]);
  assert.equal(r.rejected.length, 1);
  const deNovo = prepararAgenda([linha(futura)], P, new Set([chaveDaConsulta(r.rows[0].values.__registro)]), "2026-12-24");
  assert.equal(deNovo.rows.length, 0);
});
