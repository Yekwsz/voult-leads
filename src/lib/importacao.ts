import { MOTIVO_LABEL, detectarMotivo } from "./motivo";
import type { Lead, Negocio } from "./tipos";
import { normalizarTelefone } from "./whatsapp";

/// Aceita o que sai de planilha, do bloco de notas ou de uma lista levantada à mão.
/// Uma linha por negócio: Nome | Telefone | Site (site é opcional).
/// Separador pode ser `|`, tabulação ou vírgula.
export function parsearLista(
  texto: string,
  categoria: string,
  cidade: string,
  uf: string,
): Negocio[] {
  const linhas = texto
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  const negocios: Negocio[] = [];

  for (const [i, linha] of linhas.entries()) {
    const separador = linha.includes("|") ? "|" : linha.includes("\t") ? "\t" : ",";
    const colunas = linha.split(separador).map((c) => c.trim());

    const nome = colunas[0];
    if (!nome) continue;
    // Pula um provável cabeçalho de planilha.
    if (i === 0 && /^nome$/i.test(nome)) continue;

    const telefone = colunas[1] && normalizarTelefone(colunas[1]) ? colunas[1] : null;
    const site = colunas[2]?.replace(/^["']|["']$/g, "") || null;

    negocios.push({
      placeId: `manual-${slug(nome)}-${i}`,
      nome,
      endereco: `${cidade}, ${uf}`,
      cidade,
      uf,
      telefone,
      site,
      nota: null,
      totalAvaliacoes: null,
      categoria,
    });
  }

  return negocios;
}

function slug(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 40);
}

function celula(valor: string | number | null | undefined): string {
  const texto = valor === null || valor === undefined ? "" : String(valor);
  return `"${texto.replace(/"/g, '""')}"`;
}

export function paraCSV(leads: Lead[]): string {
  const cabecalho = [
    "Nome",
    "Categoria",
    "Cidade",
    "Telefone",
    "Site",
    "Problema",
    "Tempo (s)",
    "Nota",
    "Avaliacoes",
    "Status",
    "Endereco",
  ];

  const linhas = leads.map((lead) => {
    const motivo = detectarMotivo(lead.negocio, lead.diagnostico);
    const ms = lead.diagnostico?.tempoCarregamentoMs;
    return [
      celula(lead.negocio.nome),
      celula(lead.negocio.categoria),
      celula(lead.negocio.cidade),
      celula(lead.negocio.telefone),
      celula(lead.negocio.site),
      celula(MOTIVO_LABEL[motivo]),
      celula(ms != null ? (ms / 1000).toFixed(1) : ""),
      celula(lead.negocio.nota),
      celula(lead.negocio.totalAvaliacoes),
      celula(lead.status),
      celula(lead.negocio.endereco),
    ].join(",");
  });

  // BOM para o Excel abrir os acentos corretamente.
  return "﻿" + [cabecalho.map(celula).join(","), ...linhas].join("\r\n");
}
