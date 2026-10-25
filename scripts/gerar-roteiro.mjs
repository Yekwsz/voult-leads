// Gera src/lib/roteiro-ligacao-texto.ts a partir de docs/roteiro-ligacao.md.
// O markdown é a fonte; o .ts só o embute no build, sem dependência nova.
// Uso: npm run roteiro   (o teste avisa se os dois saírem de sincronia)
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const raiz = fileURLToPath(new URL("..", import.meta.url));
const md = readFileSync(`${raiz}docs/roteiro-ligacao.md`, "utf8");
writeFileSync(
  `${raiz}src/lib/roteiro-ligacao-texto.ts`,
  `// GERADO por scripts/gerar-roteiro.mjs a partir de docs/roteiro-ligacao.md. Não edite à mão.\nexport const ROTEIRO_LIGACAO_MD = ${JSON.stringify(md)};\n`,
);
