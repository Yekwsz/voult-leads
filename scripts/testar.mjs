// Roda os testes de `testes/` sem dependência nova.
//
// O projeto não tinha teste nenhum, e as regras que mais importam (o que é
// lead, o que a mensagem pode afirmar, o nome da empresa escrito certo)
// são funções puras em `src/lib`. Este script compila `src/lib` com o
// TypeScript que o projeto já usa, acerta as extensões dos imports para o
// Node e chama o runner nativo (`node --test`).
//
// Uso: npm test
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, rmSync, writeFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = fileURLToPath(new URL("..", import.meta.url));
const saida = join(raiz, ".teste-build");

rmSync(saida, { recursive: true, force: true });

const tsc = spawnSync(
  process.execPath,
  [join(raiz, "node_modules", "typescript", "bin", "tsc"), "-p", join(raiz, "tsconfig.teste.json")],
  { stdio: "inherit" },
);
if (tsc.status !== 0) process.exit(tsc.status ?? 1);

// "./analista" vira "./analista.js": o Node não adivinha extensão.
function acertarImports(pasta) {
  for (const nome of readdirSync(pasta)) {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) {
      acertarImports(caminho);
      continue;
    }
    if (!nome.endsWith(".js")) continue;
    const texto = readFileSync(caminho, "utf8").replace(
      /(from\s+["'])(\.{1,2}\/[^"']+?)(["'])/g,
      (m, a, alvo, b) => (alvo.endsWith(".js") ? m : `${a}${alvo}.js${b}`),
    );
    writeFileSync(caminho, texto);
  }
}
acertarImports(saida);
writeFileSync(join(saida, "package.json"), JSON.stringify({ type: "module" }));

// O runner não aceita pasta como argumento: os arquivos vão um a um.
const arquivos = readdirSync(join(raiz, "testes"))
  .filter((nome) => nome.endsWith(".test.mjs"))
  .map((nome) => join(raiz, "testes", nome));

const testes = spawnSync(process.execPath, ["--test", ...arquivos], {
  stdio: "inherit",
});
process.exit(testes.status ?? 1);
