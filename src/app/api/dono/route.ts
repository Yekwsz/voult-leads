import { NextResponse } from "next/server";
import { z } from "zod";
import { lerHtmlDoSite } from "@/lib/diagnostico";
import { verificarLimite } from "@/lib/limite-taxa";
import { exigirSessao } from "@/lib/proteger-rota";
import { acharDono, cidadeDoEndereco, mudancaDoDono } from "@/lib/receita";
import { clienteServidor } from "@/lib/supabase/servidor";

/// ══════════════════════════════════════════════════════════════
///  "ACHAR DONO" NO CARD
/// ══════════════════════════════════════════════════════════════
///
///  Um lead por clique: cada um custa uma busca na web e até quatro
///  consultas de CNPJ (BrasilAPI, com minhareceita.org de reserva), e
///  dentro da busca de 100 leads isso estouraria os 60 s da função.
///
///  De onde sai o CNPJ, em ordem: o que ele colou no card, o rodapé do site
///  da empresa e a busca na web (SERPER_API_KEY, ou BRAVE_SEARCH_API_KEY).
///
///  O navegador manda só o id do lead; nome, endereço e site saem do banco,
///  pela RLS, então ninguém consulta lead de outra conta nem faz o servidor
///  abrir um endereço qualquer.

export const maxDuration = 60;

const POR_HORA = 60;

const Entrada = z.object({
  id: z.string().uuid(),
  /// CNPJ que ele colou no card, quando a busca não achou.
  cnpj: z.string().max(30).optional(),
});

type Linha = {
  nome: string;
  nicho: string | null;
  endereco: string | null;
  telefone: string | null;
  whatsapp: string | null;
  link_atual: string | null;
  status: string;
  aberto_em: string | null;
};

export async function POST(request: Request) {
  const sessao = await exigirSessao();
  if (!sessao.ok) return sessao.resposta;

  const limite = verificarLimite(`dono:${sessao.usuarioId}`, POR_HORA, 3_600_000);
  if (!limite.permitido) {
    return NextResponse.json(
      { erro: `Limite atingido. Tente de novo em ${limite.esperarSegundos}s.` },
      { status: 429, headers: { "Retry-After": String(limite.esperarSegundos) } },
    );
  }

  const corpo = Entrada.safeParse(await request.json().catch(() => null));
  if (!corpo.success) {
    return NextResponse.json({ erro: "Lead não informado." }, { status: 400 });
  }

  const supabase = await clienteServidor();
  const { data } = await supabase
    .from("leads_premium")
    .select("nome, nicho, endereco, telefone, whatsapp, link_atual, status, aberto_em")
    .eq("id", corpo.data.id)
    .maybeSingle();
  const lead = data as Linha | null;
  if (!lead) {
    return NextResponse.json({ erro: "Lead não encontrado." }, { status: 404 });
  }

  const local = cidadeDoEndereco(lead.endereco);
  if (!local) {
    return NextResponse.json(
      { erro: "O endereço do lead não diz a cidade, e sem ela o CNPJ não é conferido." },
      { status: 422 },
    );
  }

  const site = lead.link_atual?.startsWith("http") ? lead.link_atual : null;
  const html = site ? await lerHtmlDoSite(site) : null;
  const resultado = await acharDono(
    {
      nome: lead.nome,
      endereco: lead.endereco ?? "",
      cidade: local.cidade,
      uf: local.uf,
      telefone: lead.whatsapp || lead.telefone,
      ramo: lead.nicho,
    },
    {
      htmlSite: html,
      cnpjInformado: corpo.data.cnpj,
      chaves: {
        serper: process.env.SERPER_API_KEY,
        brave: process.env.BRAVE_SEARCH_API_KEY,
      },
    },
  );

  const mudanca = mudancaDoDono(lead, resultado, new Date().toISOString());
  const { error } = await supabase
    .from("leads_premium")
    .update(mudanca)
    .eq("id", corpo.data.id);
  if (error) {
    console.warn("Dono não salvo:", error.message);
    return NextResponse.json(
      { erro: "Não consegui salvar o dono agora. Tente de novo." },
      { status: 503 },
    );
  }

  return NextResponse.json({ mudanca, achou: resultado.achou });
}
