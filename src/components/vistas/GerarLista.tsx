"use client";

import { useState } from "react";
import type { Busca } from "@/lib/tipos";
import { UFS } from "@/lib/estados";
import type { AlvoBusca } from "@/lib/tipos";

type Props = {
  busca: Busca;
  carregando: boolean;
  /// Quanto a busca já achou enquanto ainda está rodando. Null quando não
  /// há busca em curso.
  progresso: { achados: number; rodada: number; esgotou: boolean } | null;
  onMudar: (b: Busca) => void;
  onBuscar: (nichos: string[]) => void;
  onImportar: () => void;
};

/// ══════════════════════════════════════════════════════════════
///  QUEM PAGA MAIS POR UM SITE
/// ══════════════════════════════════════════════════════════════
///
///  A lista anterior era um apanhado de exemplos. Ele pediu sugestões que
///  valham a pena de verdade, e a escolha aqui segue três critérios, nesta
///  ordem:
///
///    ticket alto      um implante dentário paga o site inteiro; um corte
///                     de cabelo não. Onde o cliente final gasta muito, o
///                     dono aceita investir para conseguir esse cliente
///    vive de imagem   estética, arquitetura e odontologia vendem antes
///                     pelo que a pessoa vê. Site ruim custa cliente de
///                     forma visível, e isso encurta a conversa
///    concorrência     advocacia, imobiliária e clínica disputam a mesma
///                     busca no Google. Quem está atrás sente no caixa
///
///  Barbearia e pet shop saíram da sugestão por isso, e não por não
///  servirem: continuam achando lead, mas o ticket é baixo e a negociação
///  é mais dura. Quem quiser é só digitar.
const NICHOS_SUGERIDOS = [
  "clínica de estética",
  "clínica odontológica",
  "escritório de advocacia",
  "imobiliária",
  "arquitetura e design de interiores",
  "clínica veterinária",
  "studio de pilates",
  "clínica médica",
  "escritório de contabilidade",
  "cirurgia plástica",
  "psicologia e terapia",
  "nutricionista",
  "academia",
  "escola de idiomas",
  "construtora",
];

const ALVOS: { id: AlvoBusca; titulo: string; descricao: string }[] = [
  {
    id: "qualquer",
    titulo: "Qualquer canal",
    descricao: "Quem tiver WhatsApp ou Instagram",
  },
  {
    id: "whatsapp",
    titulo: "WhatsApp",
    descricao: "Só quem tem telefone que aceita WhatsApp",
  },
  {
    id: "instagram",
    titulo: "Instagram",
    descricao: "Só quem tem @ identificado no site",
  },
  {
    id: "ambos",
    titulo: "Os dois",
    descricao: "Quem tem WhatsApp e Instagram",
  },
];

export function GerarLista({
  busca,
  carregando,
  progresso,
  onMudar,
  onBuscar,
  onImportar,
}: Props) {
  const [digitado, setDigitado] = useState("");

  function adicionar(texto: string) {
    const limpo = texto.trim().replace(/,$/, "");
    if (
      limpo.length < 2 ||
      busca.nichos.includes(limpo) ||
      busca.nichos.length >= 12
    )
      return;
    onMudar({ ...busca, nichos: [...busca.nichos, limpo] });
    setDigitado("");
  }

  /// Quem digita "pet shop" e clica em Buscar espera que busque. Exigir
  /// Enter antes era a diferença entre a ferramenta funcionar e parecer
  /// quebrada — o texto pendente entra na busca como qualquer outro nicho.
  const nichosEfetivos =
    digitado.trim().length >= 2 && !busca.nichos.includes(digitado.trim())
      ? [...busca.nichos, digitado.trim()]
      : busca.nichos;

  // ═══════════════════════════════════════════════════════════
  //  CIDADE VAZIA DEIXOU DE SER CAMPO ESQUECIDO
  // ═══════════════════════════════════════════════════════════
  //
  //  Ela agora significa "o estado inteiro", e o estado em branco
  //  significa "o Brasil". Cobrar os dois como antes tornaria as duas
  //  buscas impossíveis de pedir.
  //
  //  O que continua obrigatório é o nicho, porque sem ele a busca não
  //  sabe o que procurar em lugar nenhum.
  const faltando = [nichosEfetivos.length === 0 && "um nicho"].filter(
    Boolean,
  ) as string[];

  /// O que a busca vai varrer, dito em português, para ele conferir
  /// antes de apertar o botão. Busca nacional é cara e demorada, e
  /// disparar uma sem querer é o tipo de coisa que se descobre tarde.
  const alcance = !busca.uf
    ? "o Brasil inteiro, revezando entre os 27 estados"
    : busca.cidade.trim()
      ? `${busca.cidade.trim()}, ${busca.uf}, e as cidades da região se faltar`
      : `todo o estado ${busca.uf}, das maiores cidades para as menores`;

  function buscarAgora() {
    if (faltando.length > 0) return;
    if (nichosEfetivos.length !== busca.nichos.length) {
      onMudar({ ...busca, nichos: nichosEfetivos });
    }
    setDigitado("");
    onBuscar(nichosEfetivos);
  }

  return (
    <section className="max-w-4xl">
      <h1 className="text-3xl font-light tracking-tight">Gerar lista</h1>
      <p className="mt-2 text-sm text-ink-2">
        O sistema busca os negócios da região, abre o site de cada um para medir
        o que está quebrado, e lê dali o Instagram que o próprio negócio
        publicou.
      </p>

      <div className="mt-8 space-y-6">
        <div>
          <label className="text-label mb-2 block text-ink-3 uppercase">
            Nicho ou segmento
          </label>
          <input
            value={digitado}
            onChange={(e) => setDigitado(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === ",") {
                e.preventDefault();
                adicionar(digitado);
              }
            }}
            placeholder="Ex: clínicas de estética (Enter para somar outro)"
            className="campo w-full"
          />

          {busca.nichos.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {busca.nichos.map((n) => (
                <button
                  key={n}
                  onClick={() =>
                    onMudar({
                      ...busca,
                      nichos: busca.nichos.filter((x) => x !== n),
                    })
                  }
                  className="rounded-btn border border-accent bg-accent/12 px-3 py-1.5 text-sm transition hover:bg-accent/22"
                >
                  {n} ✕
                </button>
              ))}
            </div>
          )}

          <div className="mt-3 flex flex-wrap gap-2">
            {NICHOS_SUGERIDOS.filter((n) => !busca.nichos.includes(n)).map(
              (n) => (
                <button
                  key={n}
                  onClick={() => adicionar(n)}
                  className="rounded-btn border border-white/10 px-3 py-1.5 text-sm text-ink-3 transition hover:border-white/25 hover:text-off"
                >
                  + {n}
                </button>
              ),
            )}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-[1fr_120px_140px]">
          <div>
            <label className="text-label mb-2 block text-ink-3 uppercase">
              Cidade
            </label>
            <input
              value={busca.cidade}
              onChange={(e) => onMudar({ ...busca, cidade: e.target.value })}
              // O vazio agora é uma escolha, então o campo precisa dizer
              // o que acontece quando fica assim. "Canoas" de antes
              // sugeria que era obrigatório preencher.
              placeholder={busca.uf ? "Qualquer cidade" : "Qualquer cidade"}
              className="campo w-full"
              // Estado em branco quer dizer país inteiro, e aí cidade não
              // faz sentido: seria uma cidade dentro de 27 estados.
              disabled={!busca.uf}
            />
          </div>
          <div>
            <label className="text-label mb-2 block text-ink-3 uppercase">
              Estado
            </label>
            <select
              value={busca.uf}
              onChange={(e) =>
                onMudar({
                  ...busca,
                  uf: e.target.value,
                  // Trocar para "qualquer estado" limpa a cidade junto:
                  // deixar "Canoas" escrito numa busca nacional seria
                  // mentir sobre o que vai acontecer.
                  cidade: e.target.value ? busca.cidade : "",
                })
              }
              className="campo w-full"
            >
              <option value="">Qualquer</option>
              {UFS.map((u) => (
                <option key={u.sigla} value={u.sigla}>
                  {u.sigla}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-label mb-2 block text-ink-3 uppercase">
              Quantidade
            </label>
            <input
              type="number"
              min={1}
              max={500}
              value={busca.quantidade}
              onChange={(e) =>
                onMudar({
                  ...busca,
                  quantidade: Math.min(500, Math.max(1, +e.target.value || 1)),
                })
              }
              className="campo tabular w-full"
            />
          </div>
        </div>

        <div>
          <label className="text-label mb-3 block text-ink-3 uppercase">
            Canal que você pretende usar
          </label>
          <div className="grid gap-2 sm:grid-cols-2">
            {ALVOS.map((a) => (
              <button
                key={a.id}
                onClick={() => onMudar({ ...busca, alvo: a.id })}
                className={`rounded-card border px-4 py-3 text-left transition ${
                  busca.alvo === a.id
                    ? "border-accent bg-accent/12"
                    : "border-white/10 hover:border-white/25"
                }`}
              >
                <span className="block text-sm font-medium">{a.titulo}</span>
                <span className="mt-0.5 block text-xs text-ink-3">
                  {a.descricao}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="border-t border-white/10 pt-6">
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={buscarAgora}
              disabled={carregando || faltando.length > 0}
              className="rounded-btn bg-accent-cta px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-accent-deep disabled:cursor-not-allowed disabled:opacity-40"
            >
              {carregando ? "Buscando…" : "Buscar leads"}
            </button>
            <button
              onClick={onImportar}
              className="rounded-btn border border-white/15 px-6 py-3 text-sm text-ink-2 transition hover:border-white/25 hover:text-off"
            >
              Importar lista pronta
            </button>

            {/* Dizer o que falta vale mais que um botão apagado sem motivo. */}
            {faltando.length > 0 && (
              <span className="text-sm text-ink-3">
                Falta {faltando.join(" e ")}.
              </span>
            )}

            {/* Onde a busca vai passar, dito antes de ela começar. Uma
                busca nacional demora e consome cota, e descobrir isso
                depois de apertar o botão é tarde. */}
            {faltando.length === 0 && !carregando && (
              <span className="text-sm text-ink-3">Vou varrer {alcance}.</span>
            )}
          </div>

          {/* Aviso curto, porque quem mostra o andamento agora é a
              sobreposicao no meio da tela. Este texto continua para quem
              desligou a sobreposicao nas Configuracoes. */}
          {carregando && (
            <p className="mt-4 text-sm text-ink-3">
              {progresso && progresso.achados > 0
                ? `${progresso.achados} ${progresso.achados === 1 ? "empresa encontrada" : "empresas encontradas"}, procurando mais...`
                : "Procurando os negócios..."}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
