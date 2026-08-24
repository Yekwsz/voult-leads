"use client";

import { useState } from "react";
import type { Config } from "@/lib/armazenamento";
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

      <div className="glass glass-d rounded-card p-7">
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

      <div className="glass glass-d rounded-card p-7">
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

      <div className="glass glass-d rounded-card p-7">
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
          preenchido quando você anota o nome à mão — nem o Google nem o site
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
