"use client";

import { useState } from "react";
import { TAMANHOS_TEXTO } from "@/lib/tipos";
import type { Config, TamanhoTexto } from "@/lib/tipos";
import { MODELOS_PADRAO } from "@/lib/modelos-padrao";
import { CANAIS, CANAL_LABEL } from "@/lib/tipos";
import type { CanalId } from "@/lib/tipos";

type Props = {
  config: Config;
  onMudar: (c: Config) => void;
};

const VARIAVEIS = [
  "{nome_empresa}",
  "{nome_responsavel}",
  "{segmento}",
  "{cidade}",
  "{motivo}",
  "{tempo_carregamento}",
  "{remetente}",
];

const ROTULO_TAMANHO: Record<TamanhoTexto, string> = {
  normal: "Normal",
  grande: "Grande",
  maior: "Maior",
};

/// Interruptor com papel de `switch`: leitor de tela anuncia ligado ou
/// desligado sozinho, sem precisar de texto extra escondido.
function Interruptor({
  titulo,
  descricao,
  ligado,
  onMudar,
}: {
  titulo: string;
  descricao: string;
  ligado: boolean;
  onMudar: (v: boolean) => void;
}) {
  return (
    <button
      role="switch"
      aria-checked={ligado}
      onClick={() => onMudar(!ligado)}
      className="flex w-full items-start gap-4 rounded-btn border border-white/10 px-4 py-3 text-left transition hover:border-white/25"
    >
      <span
        aria-hidden="true"
        className={`mt-0.5 flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
          ligado ? "bg-accent-cta" : "bg-white/15"
        }`}
      >
        <span
          className={`h-4 w-4 rounded-full bg-white transition-transform ${
            ligado ? "translate-x-4" : "translate-x-0"
          }`}
        />
      </span>
      <span>
        <span className="block text-sm font-medium">{titulo}</span>
        <span className="mt-0.5 block text-xs text-ink-3">{descricao}</span>
      </span>
    </button>
  );
}

export function Configuracoes({ config, onMudar }: Props) {
  const [canalAberto, setCanalAberto] = useState<CanalId>("whatsapp");
  const modelos = MODELOS_PADRAO.filter((m) => m.canal === canalAberto);

  function editarModelo(id: string, corpo: string) {
    onMudar({
      ...config,
      modelosCustomizados: { ...config.modelosCustomizados, [id]: corpo },
    });
  }

  function restaurarModelo(id: string) {
    const resto = { ...config.modelosCustomizados };
    delete resto[id];
    onMudar({ ...config, modelosCustomizados: resto });
  }

  return (
    <section className="max-w-4xl space-y-10">
      <div>
        <h1 className="text-3xl font-light tracking-tight">Configurações</h1>
      </div>

      <div className="painel p-7">
        <h2 className="text-base font-medium">Quem assina</h2>
        <p className="mt-1 text-sm text-ink-3">
          Substitui <code className="text-xs">{"{remetente}"}</code> em toda
          mensagem.
        </p>
        <input
          value={config.remetente}
          onChange={(e) => onMudar({ ...config, remetente: e.target.value })}
          placeholder="Seu nome"
          className="campo mt-4 w-full sm:max-w-sm"
        />
      </div>

      {/* ═══════════════════════════════════════════════════════
          O QUE VOCÊ FAZ
          ═══════════════════════════════════════════════════════

          Até 2026-09-02 as mensagens diziam "da VOULT" e "trabalho com
          sites" escritas no código: a ferramenta só servia a uma pessoa.
          Gestor de tráfego, designer e social media prospectam a mesma
          empresa local, usam a mesma lista e precisam de outra frase.

          Nada aqui é obrigatório. Em branco, a mensagem usa um texto que
          serve a qualquer profissão: melhor genérico do que errado, e
          exigir cadastro completo antes do primeiro uso é o jeito mais
          rápido de alguém fechar a aba. */}
      <div className="painel p-7">
        <h2 className="text-base font-medium">O que você faz</h2>
        <p className="mt-1 text-sm text-ink-3">
          Isto entra nas mensagens e faz a abordagem falar do seu serviço, e
          não de um serviço qualquer. Pode deixar em branco: o texto padrão
          funciona para qualquer área.
        </p>

        <div className="mt-5 space-y-4">
          <div>
            <label className="text-label mb-2 block text-ink-3 uppercase">
              Empresa
            </label>
            <input
              value={config.empresa}
              onChange={(e) => onMudar({ ...config, empresa: e.target.value })}
              placeholder="VOULT"
              className="campo w-full sm:max-w-sm"
            />
            <p className="mt-1.5 text-xs text-ink-3">
              Substitui <code>{"{minha_empresa}"}</code>. Vazio, assina só com
              o seu nome.
            </p>
          </div>

          <div>
            <label className="text-label mb-2 block text-ink-3 uppercase">
              Sua área
            </label>
            <input
              value={config.profissao}
              onChange={(e) =>
                onMudar({ ...config, profissao: e.target.value })
              }
              placeholder="criação de sites, gestão de tráfego, design..."
              className="campo w-full sm:max-w-lg"
            />
            <p className="mt-1.5 text-xs text-ink-3">
              Substitui <code>{"{minha_profissao}"}</code>. Uma linha, do jeito
              que você diria ao cliente.
            </p>
          </div>

          <div>
            <label className="text-label mb-2 block text-ink-3 uppercase">
              O que você entrega
            </label>
            <textarea
              value={config.servico}
              onChange={(e) => onMudar({ ...config, servico: e.target.value })}
              rows={3}
              placeholder="Ex: crio sites rápidos que aparecem no Google e trazem cliente pelo WhatsApp"
              className="campo w-full resize-y sm:max-w-lg"
            />
            <p className="mt-1.5 text-xs text-ink-3">
              Substitui <code>{"{meu_servico}"}</code>. Uma frase curta, na sua
              voz, sobre o resultado que você dá.
            </p>
          </div>
        </div>
      </div>

      <div className="painel p-7">
        <h2 className="text-base font-medium">Canal preferencial</h2>
        <p className="mt-1 text-sm text-ink-3">
          Quando um lead tem os dois canais, qual abrir primeiro.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {(["whatsapp", "instagram", "perguntar"] as const).map((opcao) => (
            <button
              key={opcao}
              onClick={() => onMudar({ ...config, canalPreferido: opcao })}
              className={`rounded-btn border px-4 py-2 text-sm transition ${
                config.canalPreferido === opcao
                  ? "border-accent bg-accent/12"
                  : "border-white/10 text-ink-3 hover:border-white/25 hover:text-off"
              }`}
            >
              {opcao === "perguntar" ? "Perguntar sempre" : CANAL_LABEL[opcao]}
            </button>
          ))}
        </div>
      </div>

      <div className="painel p-7">
        <h2 className="text-base font-medium">Acessibilidade</h2>
        <p className="mt-1 text-sm text-ink-3">
          Vale para todas as telas e fica salvo neste navegador.
        </p>

        <div className="mt-6">
          <span className="text-label mb-3 block text-ink-3 uppercase">
            Tamanho do texto
          </span>
          <div className="flex flex-wrap gap-2">
            {TAMANHOS_TEXTO.map((t) => (
              <button
                key={t}
                onClick={() => onMudar({ ...config, tamanhoTexto: t })}
                aria-pressed={config.tamanhoTexto === t}
                className={`rounded-btn border px-4 py-2 text-sm transition ${
                  config.tamanhoTexto === t
                    ? "border-accent bg-accent/12"
                    : "border-white/10 text-ink-3 hover:border-white/25 hover:text-off"
                }`}
              >
                {ROTULO_TAMANHO[t]}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-7 space-y-4">
          <Interruptor
            titulo="Contraste alto"
            descricao="Clareia o texto secundário e engrossa as bordas."
            ligado={config.contrasteAlto}
            onMudar={(v) => onMudar({ ...config, contrasteAlto: v })}
          />
          <Interruptor
            titulo="Reduzir movimento"
            descricao="Desliga as entradas animadas e a pastilha que desliza entre as abas."
            ligado={config.reduzirMovimento}
            onMudar={(v) => onMudar({ ...config, reduzirMovimento: v })}
          />
          {/* Separado de "reduzir movimento" de propósito: uma coisa é não
              suportar movimento, outra é não gostar de tela cheia na
              frente enquanto se trabalha. */}
          <Interruptor
            titulo="Tela de carregamento durante a busca"
            descricao="Mostra a marca no meio da tela enquanto a busca roda, com o painel desfocado atrás. Desligada, a busca acontece em silêncio e a lista fica visível o tempo todo."
            ligado={config.mostrarCarregamento}
            onMudar={(v) => onMudar({ ...config, mostrarCarregamento: v })}
          />
        </div>
      </div>

      <div className="painel p-7">
        <h2 className="text-base font-medium">Mensagens por canal</h2>
        <p className="mt-1 text-sm text-ink-3">
          Cada modelo é sugerido conforme o problema encontrado no lead. Editar
          aqui muda o texto que aparece já preenchido na hora de contatar.
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          {CANAIS.map((c) => (
            <button
              key={c}
              onClick={() => setCanalAberto(c)}
              className={`rounded-btn px-4 py-2 text-sm transition ${
                canalAberto === c
                  ? "bg-white/10 text-off"
                  : "text-ink-3 hover:text-off"
              }`}
            >
              {CANAL_LABEL[c]}
            </button>
          ))}
        </div>

        <p className="mt-5 text-xs leading-relaxed text-ink-3">
          Variáveis: {VARIAVEIS.join(" · ")}
          <br />
          <code className="text-xs">{"{nome_responsavel}"}</code> só é
          preenchido quando você anota o nome à mão. Nem o Google nem o site
          trazem isso de forma confiável, e chutar o nome de uma pessoa na
          primeira mensagem queima o contato.
        </p>

        <div className="mt-6 space-y-6">
          {modelos.map((m) => {
            const customizado = config.modelosCustomizados[m.id];
            return (
              <div key={m.id}>
                <div className="mb-2 flex items-center gap-3">
                  <span className="text-label text-ink-3 uppercase">
                    {m.titulo}
                  </span>
                  {customizado !== undefined && (
                    <button
                      onClick={() => restaurarModelo(m.id)}
                      className="text-xs text-ink-3 underline transition hover:text-off"
                    >
                      restaurar padrão
                    </button>
                  )}
                </div>
                <textarea
                  value={customizado ?? m.corpo}
                  onChange={(e) => editarModelo(m.id, e.target.value)}
                  rows={7}
                  className="campo w-full resize-y leading-relaxed"
                />
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
