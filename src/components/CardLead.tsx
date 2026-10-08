"use client";

import { AtSign, MessageCircle, Phone, Star } from "lucide-react";
import { canaisDisponiveis } from "@/lib/canais";
import { ganchoDoLead } from "@/lib/gancho";
import { segmentoEmPortugues } from "@/lib/segmentos";
import {
  CANAL_LABEL,
  ORIGEM_TELEFONE_LABEL,
  STATUS_LABEL,
  telefoneConfirmado,
} from "@/lib/tipos";
import type { CanalId, Lead, StatusCanal } from "@/lib/tipos";
import {
  classificarTelefone,
  formatarTelefone,
  ufDoTelefone,
} from "@/lib/whatsapp";

type Props = {
  lead: Lead;
  onProspectar: (canal: CanalId) => void;
  /// Abriu o WhatsApp e o número não tinha nome, foto nem descrição.
  onNumeroVazio?: () => void;
  /// Marcar a resposta direto no card, sem abrir o retorno. Em 24/09/2026
  /// havia umas 10 respostas reais e nenhuma marcada no app.
  onMarcarStatus?: (canal: CanalId, status: StatusCanal) => void;
};

export function CardLead({ lead, onProspectar, onNumeroVazio, onMarcarStatus }: Props) {
  const gancho = ganchoDoLead(lead.negocio, lead.diagnostico);
  const canais = canaisDisponiveis(lead);
  const tempo = lead.diagnostico?.tempoCarregamentoMs;

  // O telefone do negócio quando ele é fixo. Não existe canal para ele, por
  // isso vem de `negocio` e não de `canais`.
  const fixo =
    classificarTelefone(lead.negocio.telefone) === "fixo"
      ? lead.negocio.telefone
      : null;

  return (
    // `.painel` no lugar de <GlassCard>: uma busca traz até 60 cards, e
    // 60 backdrop-filter na mesma tela derrubam o quadro. Ver o comentário
    // sobre `.painel` em globals.css.
    <article className="painel flex flex-col p-5">
      <div className="flex-1">
        {/* Cabeçalho com avatar de iniciais (redesenho de 08/10/2026): o nome
            vira o centro do card e o resto entra como etiqueta. */}
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-white/[0.12] to-white/[0.03] text-xs font-semibold text-accent-lit ring-1 ring-white/10">
            {lead.negocio.nome.replace(/(.*?)/g, "").trim().split(/s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("")}
          </span>
          <div className="min-w-0">
            <h3 className="line-clamp-2 text-[0.9375rem] leading-snug font-medium">
              {lead.negocio.nome}
            </h3>
            <p className="mt-0.5 truncate text-[0.8125rem] text-ink-3">
              {segmentoEmPortugues(lead.negocio.categoria)} · {lead.negocio.cidade}
              {lead.negocio.uf && `, ${lead.negocio.uf}`}
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-1.5 text-xs">
          <span className={`rounded-full px-2.5 py-1 ${gancho.forte ? "bg-accent-lit/15 text-accent-lit" : "bg-white/[0.05] text-ink-2"}`}>
            {gancho.texto}
          </span>
          {/* O tempo só diz alguma coisa quando o site abriu: "0,1s" num
              site que não existe parecia site rápido. */}
          {tempo != null && lead.diagnostico?.alcancavel && (
            <span className="tabular rounded-full bg-white/[0.05] px-2.5 py-1 text-ink-2">
              {(tempo / 1000).toFixed(1).replace(".", ",")} s
            </span>
          )}
          {lead.negocio.nota != null && (
            <span className="tabular flex items-center gap-1 rounded-full bg-white/[0.05] px-2.5 py-1 text-ink-2">
              <Star className="h-3 w-3 fill-[#F2B544] text-[#F2B544]" />
              {lead.negocio.nota} <span className="text-ink-3">({lead.negocio.totalAvaliacoes})</span>
            </span>
          )}
        </div>

        {/* Só os canais que este lead realmente tem. Nada de linha vazia
            dizendo "Instagram: —", que convida a inventar o @ depois. */}
        <dl className="mt-4 space-y-2 rounded-2xl border border-white/[0.06] bg-black/20 px-3.5 py-3 text-sm">
          {lead.canais.whatsapp && (
            <div className="flex flex-wrap items-center gap-2">
              <dt className="text-ink-3"><MessageCircle className="h-4 w-4" strokeWidth={1.8} aria-label="WhatsApp" /></dt>
              <dd className="tabular">
                {formatarTelefone(lead.canais.whatsapp.numero)}
              </dd>
              {/* O último aviso antes de a mensagem sair. Empresa local com
                  DDD de outro estado quase sempre é cadastro errado na
                  fonte, e quem descobre isso depois de enviar já enviou. */}
              {ufDoTelefone(lead.canais.whatsapp.numero) !==
                lead.negocio.uf && (
                <dd className="border border-warn/40 bg-warn/10 px-1.5 py-0.5 text-xs text-warn">
                  DDD de {ufDoTelefone(lead.canais.whatsapp.numero)}, e a
                  empresa está em {lead.negocio.uf}. Confira antes de enviar.
                </dd>
              )}
            </div>
          )}
          {/* De onde o número saiu. O que a empresa publicou como WhatsApp
              atende; o que alguém cadastrou no mapa pode ser de uma pessoa,
              antigo, ou de outra coisa, e é esse que chega sem foto e sem
              nome. */}
          {lead.canais.whatsapp && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              <span
                className={
                  telefoneConfirmado(lead.negocio.telefoneOrigem)
                    ? "text-ok"
                    : lead.negocio.telefoneOrigem === "site"
                      ? "text-ink-2"
                      : "text-warn"
                }
              >
                {lead.negocio.telefoneOrigem
                  ? ORIGEM_TELEFONE_LABEL[lead.negocio.telefoneOrigem]
                  : "Origem do número não registrada"}
              </span>
              {onNumeroVazio &&
                lead.canais.whatsapp.status !== "numero_vazio" &&
                lead.canais.whatsapp.status !== "respondeu" &&
                lead.canais.whatsapp.status !== "em_negociacao" &&
                lead.canais.whatsapp.status !== "fechou" && (
                  <button
                    onClick={onNumeroVazio}
                    className="-my-1 py-1 text-ink-3 underline underline-offset-2 transition hover:text-off"
                  >
                    Número sem perfil
                  </button>
                )}
            </div>
          )}
          {/* Telefone fixo aparece, e aparece dizendo o que é. Ele deixou de
              virar botão de WhatsApp em 2026-08-31, porque o wa.me abria
              num número onde não existe conta. Sumir da tela seria pior:
              é um telefone real, e dá para ligar. */}
          {fixo && (
            <div className="flex flex-wrap items-center gap-2">
              <dt className="text-ink-3"><Phone className="h-4 w-4" strokeWidth={1.8} aria-label="Telefone fixo" /></dt>
              <dd className="tabular">{formatarTelefone(fixo)}</dd>
              <dd className="text-xs text-ink-3">
                Fixo não tem WhatsApp. Serve para ligar.
              </dd>
            </div>
          )}
          {lead.canais.instagram && (
            <div className="flex items-center gap-2">
              <dt className="text-ink-3"><AtSign className="h-4 w-4" strokeWidth={1.8} aria-label="Instagram" /></dt>
              <dd>@{lead.canais.instagram.username}</dd>
            </div>
          )}
          {canais.length === 0 && !fixo && (
            <p className="text-ink-3">
              Sem telefone válido nem Instagram encontrado.
            </p>
          )}
        </dl>
      </div>

      {canais.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {canais.map((canal) => {
            const estado = lead.canais[canal]!;
            const tratado = estado.status !== "nao_contatado";
            // Quem já recebeu retorno mostra quantos, para ele saber onde
            // parou sem abrir a ficha.
            const retornos = estado.retornos ?? 0;
            const rotulo =
              estado.status === "contato_iniciado" && retornos > 0
                ? `${retornos} ${retornos === 1 ? "retorno enviado" : "retornos enviados"}`
                : STATUS_LABEL[estado.status];

            return (
              <button
                key={canal}
                onClick={() => onProspectar(canal)}
                className={
                  tratado
                    ? "botao-vidro rounded-full px-4 py-2 text-sm text-ink-2"
                    : "botao-acao rounded-full px-4 py-2 text-sm font-medium"
                }
                title={tratado ? rotulo : undefined}
              >
                {CANAL_LABEL[canal]}
                {tratado && ` · ${rotulo}`}
              </button>
            );
          })}
        </div>
      )}

      {/* Quem está esperando resposta ganha a pergunta no próprio card. */}
      {onMarcarStatus &&
        canais.some((canal) => lead.canais[canal]?.status === "contato_iniciado") && (
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-ink-3">
            <span>Respondeu?</span>
            {canais
              .filter((canal) => lead.canais[canal]?.status === "contato_iniciado")
              .map((canal) => (
                <span key={canal} className="flex items-center gap-1.5">
                  <button
                    onClick={() => onMarcarStatus(canal, "respondeu")}
                    className="rounded-full bg-ok-vivo/15 px-3 py-1 text-[#3DBE7A] transition hover:bg-ok-vivo/25"
                  >
                    {CANAL_LABEL[canal]}: respondeu
                  </button>
                  <button
                    onClick={() => onMarcarStatus(canal, "perdeu")}
                    className="rounded-btn px-2 py-1 text-ink-3 underline underline-offset-2 transition hover:text-off"
                  >
                    não quis
                  </button>
                </span>
              ))}
          </div>
        )}
    </article>
  );
}
