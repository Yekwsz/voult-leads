// Achar dono em lote: todo lead "novo" de `leads_premium` que ainda não foi
// procurado ganha o dono e o telefone do cadastro do CNPJ, e o celular do
// dono vira o WhatsApp dele. É o mesmo caminho do botão "Achar dono" do
// card (src/lib/receita.ts), rodado depois de cada leva de leads novos.
//
// Uso:
//   node scripts/achar-donos.mjs            grava (até 60 leads)
//   node scripts/achar-donos.mjs --ver      só mostra, não grava nada
//   node scripts/achar-donos.mjs --limite 20
//
// Banco: DATABASE_URL do Downloads/.env. Busca: SERPER_API_KEY (variável
// de ambiente ou do usuário no Windows). Nenhuma das duas é impressa.
import { spawnSync, execSync } from "node:child_process";
import { readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const raiz = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2);
const soVer = args.includes("--ver");
const limite = Number(args[args.indexOf("--limite") + 1]) || 60;

// src/lib é TypeScript: compila como o `npm test`, numa pasta própria.
const saida = join(raiz, ".dono-build");
rmSync(saida, { recursive: true, force: true });
const tsc = spawnSync(
  process.execPath,
  [join(raiz, "node_modules", "typescript", "bin", "tsc"), "-p", join(raiz, "tsconfig.teste.json"), "--outDir", saida],
  { stdio: "inherit" },
);
if (tsc.status !== 0) process.exit(1);
(function acertar(pasta) {
  for (const nome of readdirSync(pasta)) {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) { acertar(caminho); continue; }
    if (!nome.endsWith(".js")) continue;
    writeFileSync(caminho, readFileSync(caminho, "utf8").replace(
      /(from\s+["'])(\.{1,2}\/[^"']+?)(["'])/g,
      (m, a, alvo, b) => (alvo.endsWith(".js") ? m : `${a}${alvo}.js${b}`),
    ));
  }
})(saida);
writeFileSync(join(saida, "package.json"), JSON.stringify({ type: "module" }));
const r = await import(pathToFileURL(join(saida, "receita.js")).href);
const { lerHtmlDoSite } = await import(pathToFileURL(join(saida, "diagnostico.js")).href);

const doUsuario = (n) => {
  if (process.env[n]) return process.env[n];
  try {
    return execSync(`powershell.exe -NoProfile -Command "[Environment]::GetEnvironmentVariable('${n}','User')"`).toString().trim();
  } catch { return ""; }
};
const chaves = { serper: doUsuario("SERPER_API_KEY") || undefined, brave: doUsuario("BRAVE_SEARCH_API_KEY") || undefined };
if (!chaves.serper && !chaves.brave) console.log("Aviso: sem SERPER_API_KEY nem BRAVE_SEARCH_API_KEY, o CNPJ só sai do site.");

const require = createRequire(join(raiz, "package.json"));
const postgres = require("postgres");
const env = readFileSync("C:/Users/user/Downloads/.env", "utf8");
const url = env.match(/^DATABASE_URL=(.*)$/m)?.[1]?.trim().replace(/^["']|["']$/g, "");
const sql = postgres(url, { ssl: "require", max: 1, prepare: false });

// No modo --ver as colunas novas não são lidas: funciona antes da migração.
const leads = soVer
  ? await sql`select id, nome, nicho, endereco, telefone, whatsapp, link_atual, status, aberto_em
      from leads_premium where status = 'novo' and aberto_em is null
      order by criado_em desc limit ${limite}`
  : await sql`select id, nome, nicho, endereco, telefone, whatsapp, link_atual, status, aberto_em
      from leads_premium where status = 'novo' and aberto_em is null and dono_buscado_em is null
      order by criado_em desc limit ${limite}`;

const conta = { leads: leads.length, comCnpj: 0, comDono: 0, telefoneDireto: 0, jaEraDoDono: 0, semCidade: 0 };
for (const l of leads) {
  const local = r.cidadeDoEndereco(l.endereco);
  if (!local) { conta.semCidade++; continue; }
  const site = l.link_atual?.startsWith("http") ? l.link_atual : null;
  const html = site ? await lerHtmlDoSite(site) : null;
  const res = await r.acharDono(
    { nome: l.nome, endereco: l.endereco ?? "", cidade: local.cidade, uf: local.uf, telefone: l.whatsapp || l.telefone, ramo: l.nicho },
    { htmlSite: html, chaves },
  );
  const m = r.mudancaDoDono(l, res, new Date().toISOString());
  if (res.achou) conta.comCnpj++;
  if (m.dono_nome) conta.comDono++;
  if (m.whatsapp) conta.telefoneDireto++;
  const atual = r.normalizarTelefoneBr(l.whatsapp || l.telefone);
  const tel = m.whatsapp
    ? " | celular do dono vira o WhatsApp"
    : !m.dono_telefone
      ? ""
      : r.normalizarTelefoneBr(m.dono_telefone) === atual
        ? " | o WhatsApp atual já é o do cadastro"
        : " | telefone do cadastro é fixo";
  if (m.dono_telefone && r.normalizarTelefoneBr(m.dono_telefone) === atual) conta.jaEraDoDono++;
  console.log(
    `${r.nomeEssencial(l.nome).slice(0, 34).padEnd(35)} ${res.achou ? `${res.fonte} ${res.pontos} ${res.razaoSocial}` : res.motivo}` +
      (m.dono_nome ? ` | ${m.dono_nome} (${m.dono_qualificacao})` : "") + tel +
      (m.dono_chance ? ` | chance ${m.dono_chance}` : ""),
  );
  if (!soVer) await sql`update leads_premium set ${sql(m)} where id = ${l.id}`;
}
await sql.end();
rmSync(saida, { recursive: true, force: true });
console.log(JSON.stringify(conta), soVer ? "(nada gravado)" : "(gravado)");
