"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { Config } from "@/lib/tipos";
import { formatarTelefone, normalizarTelefone } from "@/lib/whatsapp";

type Props = {
  config: Config;
  onMudar: (c: Config) => void;
};

type EstadoConexao = "nao_conectado" | "conectando" | "conectado" | "erro";

const PONTO: Record<EstadoConexao, string> = {
  nao_conectado: "bg-ink-3",
  conectando: "bg-warn animate-pulse-dot",
  conectado: "bg-ok",
  erro: "bg-accent-lit",
};

const ROTULO: Record<EstadoConexao, string> = {
  nao_conectado: "Não conectado",
  conectando: "Conectando",
  conectado: "Conectado",
  erro: "Erro na conexão",
};

function Cabecalho({
  titulo,
  estado,
}: {
  titulo: string;
  estado: EstadoConexao;
}) {
  return (
    <div className="flex items-center gap-3">
      <h2 className="text-base font-medium">{titulo}</h2>
      <span className="flex items-center gap-2 text-sm text-ink-3">
        <span className={`h-1.5 w-1.5 rounded-full ${PONTO[estado]}`} />
        {ROTULO[estado]}
      </span>
    </div>
  );
}

export function Canais({ config, onMudar }: Props) {
  const [numero, setNumero] = useState(config.whatsappProprio);
  const [instagramPronto, setInstagramPronto] = useState<boolean | null>(null);
  const [nomeConta, setNomeConta] = useState<string | null>(null);

  /// ══════════════════════════════════════════════════════════════
  ///  RASCUNHO DO CAMPO x VALOR SALVO
  /// ══════════════════════════════════════════════════════════════
  ///
  ///  `numero` é o que está sendo digitado; `config.whatsappProprio` é o
  ///  que está gravado. Quando o gravado muda por fora, o campo precisa
  ///  acompanhar.
  ///
  ///  Isso era um `useEffect` chamando `setNumero` no corpo, que é o
  ///  padrão que o próprio React desaconselha: cada mudança rendia dois
  ///  renders em cascata, com o campo exibindo o valor antigo no meio.
  ///  Comparar com o valor anterior durante o render resolve em uma
  ///  passada só, e é a receita da documentação para estado que depende
  ///  de prop.
  const [ultimoSalvo, setUltimoSalvo] = useState(config.whatsappProprio);
  if (ultimoSalvo !== config.whatsappProprio) {
    setUltimoSalvo(config.whatsappProprio);
    setNumero(config.whatsappProprio);
  }

  /// ══════════════════════════════════════════════════════════════
  ///  O MOTIVO VEM DA URL, ENTÃO NÃO É CONFIÁVEL
  /// ══════════════════════════════════════════════════════════════
  ///
  ///  `?instagram=erro&motivo=...` é preenchido pelo nosso callback com o
  ///  texto que a Meta devolveu, mas qualquer pessoa consegue montar essa
  ///  URL e mandar para ele. Sem limite, dava para escrever um parágrafo
  ///  inteiro dentro do painel, com telefone de "suporte" e tudo, e a
  ///  mensagem apareceria com a cara do produto.
  ///
  ///  O React escapa o texto, então não há execução de código: o risco é
  ///  o texto em si. Cortar em 160 caracteres preserva a mensagem real da
  ///  Meta, que é curta, e tira o espaço para escrever um golpe.
  ///
  ///  Ler pelo `useSearchParams`, e não dentro de um efeito, resolve
  ///  junto o segundo problema: o valor já está pronto no primeiro
  ///  render, sem o `setState` em cascata que havia aqui.
  const parametros = useSearchParams();
  const erroInstagram =
    parametros.get("instagram") === "erro"
      ? (parametros.get("motivo")?.slice(0, 160) ??
        "A autorização não foi concluída.")
      : null;

  useEffect(() => {
    // A conta conectada é a que o servidor consegue ler com o token guardado
    // no cookie httpOnly — não algo que a interface possa afirmar sozinha.
    fetch("/api/canais/instagram/status")
      .then((r) => r.json())
      .then(
        (d: {
          configurado: boolean;
          conta: { username: string; nome: string | null } | null;
        }) => {
          setInstagramPronto(Boolean(d.configurado));
          setNomeConta(d.conta?.nome ?? null);
          if (d.conta?.username !== (config.instagramUsername ?? undefined)) {
            onMudar({
              ...config,
              instagramUsername: d.conta?.username ?? null,
            });
          }
        },
      )
      .catch(() => setInstagramPronto(false));
    // Roda uma vez: sincronizar a cada mudança de config viraria laço.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const numeroValido = normalizarTelefone(numero) !== null;
  const estadoWhats: EstadoConexao = config.whatsappProprio
    ? "conectado"
    : "nao_conectado";
  const estadoInsta: EstadoConexao = erroInstagram
    ? "erro"
    : config.instagramUsername
      ? "conectado"
      : "nao_conectado";

  return (
    <section className="max-w-4xl space-y-10">
      <div>
        <h1 className="text-3xl font-light tracking-tight">Conectar canais</h1>
        <p className="mt-2 text-sm text-ink-2">
          Os canais que você usa para prospectar. Dá para usar só um ou os dois.
        </p>
      </div>

      {/* ── WhatsApp ───────────────────────────────────────────── */}
      <div className="painel p-7">
        <Cabecalho titulo="WhatsApp" estado={estadoWhats} />

        <div className="mt-5 rounded-btn border-l-2 border-white/15 bg-white/[0.03] px-4 py-3 text-sm leading-relaxed text-ink-2">
          Não existe login de WhatsApp pessoal para este caso, e você não
          precisa de um. O botão “Contatar” abre o{" "}
          <strong className="font-medium text-off">seu próprio</strong> WhatsApp
          com o texto pronto, pelo link oficial{" "}
          <code className="text-xs">wa.me</code>. Nada é enviado sem você.
          <br />
          <br />O que existe oficialmente é a WhatsApp Cloud API, que serve para{" "}
          <em>enviar automaticamente</em>: exige verificação da empresa na Meta,
          modelos aprovados antes e custo por conversa. Fica de fora por decisão
          de produto. Envio automático é o que derruba conta comercial por spam.
          <br />
          <br />
          Aqui você só registra o número que assina as suas mensagens.
        </div>

        <div className="mt-5 flex flex-wrap items-end gap-3">
          <div className="min-w-56 flex-1">
            <label className="text-label mb-2 block text-ink-3 uppercase">
              Seu número
            </label>
            <input
              value={numero}
              onChange={(e) => setNumero(e.target.value)}
              placeholder="51 99999-9999"
              className="campo w-full"
              inputMode="tel"
            />
          </div>
          <button
            onClick={() => onMudar({ ...config, whatsappProprio: numero })}
            disabled={!numeroValido}
            className="rounded-btn bg-accent-cta px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-accent-deep disabled:opacity-40"
          >
            {/* "Conectar" era mentira: este botão não fala com o WhatsApp,
                só guarda o número que assina as mensagens. Botão que promete
                o que não faz derruba a confiança na tela inteira. */}
            {config.whatsappProprio ? "Atualizar número" : "Salvar número"}
          </button>
          {config.whatsappProprio && (
            <button
              onClick={() => onMudar({ ...config, whatsappProprio: "" })}
              className="rounded-btn border border-white/15 px-5 py-3 text-sm text-ink-3 transition hover:border-white/25 hover:text-off"
            >
              Desconectar
            </button>
          )}
        </div>

        {numero && !numeroValido && (
          <p className="mt-2 text-sm text-warn">
            Número incompleto. Precisa de DDD e 8 ou 9 dígitos.
          </p>
        )}
        {config.whatsappProprio && (
          <p className="mt-3 text-sm text-ink-3">
            Assinando como{" "}
            <span className="tabular text-off">
              {formatarTelefone(config.whatsappProprio)}
            </span>
          </p>
        )}
      </div>

      {/* ── Instagram ──────────────────────────────────────────── */}
      <div className="painel p-7">
        <Cabecalho titulo="Instagram" estado={estadoInsta} />

        {config.instagramUsername ? (
          <div className="mt-5">
            <p className="text-sm">
              Conectado como{" "}
              <span className="font-medium text-off">
                @{config.instagramUsername}
              </span>
              {nomeConta && <span className="text-ink-3"> · {nomeConta}</span>}
            </p>
            <button
              onClick={async () => {
                await fetch("/api/canais/instagram/desconectar", {
                  method: "POST",
                }).catch(() => {});
                setNomeConta(null);
                onMudar({ ...config, instagramUsername: null });
              }}
              className="mt-4 rounded-btn border border-white/15 px-5 py-3 text-sm text-ink-3 transition hover:border-white/25 hover:text-off"
            >
              Desconectar
            </button>
          </div>
        ) : (
          <div className="mt-5">
            <div className="rounded-btn border-l-2 border-white/15 bg-white/[0.03] px-4 py-3 text-sm leading-relaxed text-ink-2">
              A conexão usa o login oficial da Meta para contas profissionais
              (business ou creator). Sua senha nunca passa por aqui: você
              autoriza no site do Instagram e volta.
              <br />
              <br />
              Vale saber o que essa conexão dá e o que não dá. Ela identifica a{" "}
              <strong className="font-medium text-off">sua</strong> conta. Ela{" "}
              <strong className="font-medium text-off">não</strong> permite
              procurar o perfil de outras empresas nem abrir um direct para quem
              nunca te escreveu. Nenhuma API do Instagram permite isso. O @ dos
              leads sai do site que eles mesmos publicaram.
            </div>

            {erroInstagram && (
              <p className="mt-4 border-l-2 border-accent bg-accent/8 px-4 py-3 text-sm">
                {erroInstagram}
              </p>
            )}

            {instagramPronto === false && (
              <p className="mt-4 border-l-2 border-warn bg-warn/8 px-4 py-3 text-sm text-warn">
                Falta configurar o aplicativo da Meta. Sem{" "}
                <code className="text-xs">INSTAGRAM_APP_ID</code>,{" "}
                <code className="text-xs">INSTAGRAM_APP_SECRET</code> e{" "}
                <code className="text-xs">INSTAGRAM_REDIRECT_URI</code> no
                ambiente, o botão abaixo não tem para onde mandar você.
              </p>
            )}

            <a
              href="/api/canais/instagram/iniciar"
              aria-disabled={!instagramPronto}
              onClick={(e) => {
                if (!instagramPronto) e.preventDefault();
              }}
              className={`mt-5 inline-block rounded-btn px-5 py-3 text-sm font-medium transition-colors ${
                instagramPronto
                  ? "bg-accent-cta text-white hover:bg-accent-deep"
                  : "cursor-not-allowed border border-white/10 text-ink-3"
              }`}
            >
              Conectar Instagram
            </a>
          </div>
        )}
      </div>
    </section>
  );
}
