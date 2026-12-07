import test from "node:test";
import assert from "node:assert/strict";
import { erroDeArquivoVelho } from "../../src/lib/versaoNova.js";

test("reconhece o erro de arquivo antigo em cada navegador", () => {
  assert.ok(erroDeArquivoVelho("'text/html' is not a valid JavaScript MIME type."));
  assert.ok(erroDeArquivoVelho("Unable to preload CSS for /assets/Checkout-DgRUHfJw.css"));
  assert.ok(erroDeArquivoVelho("Failed to fetch dynamically imported module: https://x/assets/a.js"));
  assert.ok(!erroDeArquivoVelho("Cannot read properties of undefined"));
});
