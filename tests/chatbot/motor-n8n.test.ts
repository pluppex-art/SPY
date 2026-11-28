import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import vm from "node:vm";

test("motor gerado para o n8n funciona no ambiente isolado (sem Object.defineProperty)", () => {
  const pasta = mkdtempSync(join(tmpdir(), "motor-"));
  try {
    const arquivo = join(pasta, "motor.js");
    execFileSync(process.execPath, ["scripts/build-chatbot-engine.mjs", arquivo], { stdio: "ignore" });
    const codigo = readFileSync(arquivo, "utf8");
    const contexto = vm.createContext({});
    vm.runInContext("Object.defineProperty = () => {}; Object.defineProperties = () => {};", contexto);
    const r = vm.runInContext(`${codigo}
      const fluxo = { start: "a", nodes: { a: { id: "a", type: "menu", conversa: true, variable: "x", text: "Usa?", options: [{ id: "s", label: "Sim", next: "f" }, { id: "n", label: "Não", next: "f" }] }, f: { id: "f", type: "end", text: "ok {{x}}" } } };
      const um = ChatbotEngine.runChatbot({ flow: fluxo, session: null, text: "oi", phone: "1", now: 1 });
      const dois = ChatbotEngine.runChatbot({ flow: fluxo, session: um.session, text: "uso sim", phone: "1", now: 2 });
      JSON.stringify([ChatbotEngine.mergeSettings({}).restart_keywords.length > 0, ChatbotEngine.normalizeText(" Olá! "), um.actions[0].text, dois.actions[0].text]);`, contexto) as string;
    assert.deepEqual(JSON.parse(r), [true, "ola", "Usa?", "ok Sim"]);
  } finally { rmSync(pasta, { recursive: true, force: true }); }
});
