import { notFound } from "next/navigation";
import { Painel } from "@/components/Painel";
import { montarCanais } from "@/lib/canais";
import { negociosExemplo } from "@/lib/dados-exemplo";
import { paraBusca, paraConfig } from "@/lib/mapear";
import type { Lead, RegistroHistorico } from "@/lib/tipos";

/// Dinâmica de propósito: como página estática, o build gravava o "não
/// encontrado" com status 200. Assim a produção responde 404 de verdade.
export const dynamic = "force-dynamic";

/// Histórico fictício dos últimos dias, relativo a quando a prévia abre.
function historicoDePrevia(leads: Lead[]): RegistroHistorico[] {
  const status: RegistroHistorico["status"][] = ["contato_iniciado", "contato_iniciado", "respondeu", "em_negociacao", "contato_iniciado", "respondeu"];
  const agora = Date.now();
  return leads.slice(0, 6).map((l, i) => ({
    id: `previa-${i}`,
    placeId: l.negocio.placeId,
    leadNome: l.negocio.nome,
    canal: "whatsapp",
    status: status[i],
    em: new Date(agora - i * 86_400_000).toISOString(),
  }));
}

/// ══════════════════════════════════════════════════════════════
///  SÓ EM DESENVOLVIMENTO: o painel com dados fictícios, sem login
/// ══════════════════════════════════════════════════════════════
///
///  Serve para conferir o visual (prints de desktop e celular) sem a
///  senha de ninguém. Em produção a página não existe: `notFound()` antes
///  de qualquer coisa, e os dados vêm de dados-exemplo.ts, que já é
///  fictício e tem telefone inválido de propósito.
export default function Previa() {
  if (process.env.NODE_ENV !== "development") notFound();

  const negocios = [
    ...negociosExemplo("Clínica odontológica", "Canoas", "RS"),
    ...negociosExemplo("Estética", "Canoas", "RS"),
  ];
  const leads: Lead[] = negocios.map((negocio) => ({
    id: null,
    negocio,
    diagnostico: null,
    canais: montarCanais(negocio),
    anotacao: "",
  }));
  const historico = historicoDePrevia(leads);

  return (
    <Painel
      usuarioId="previa"
      email="previa@voult.local"
      nome="Pietro"
      inicial={{ leads, historico, config: paraConfig(null), busca: paraBusca(null), desempenho: [] }}
    />
  );
}
