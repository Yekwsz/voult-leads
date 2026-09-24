import { NextResponse } from "next/server";
import { z } from "zod";
import { gerarAbordagem } from "@/lib/abordagem";
import { porQueDaMensagem } from "@/lib/analista";
import { IaSemChave } from "@/lib/escrever-mensagem";
import { verificarLimite } from "@/lib/limite-taxa";
import {
  diagnosticoParaEntrada,
  paraDiagnostico,
  paraNegocio,
} from "@/lib/mapear";
import type { LinhaDiagnostico, LinhaNegocio } from "@/lib/mapear";
import { exigirSessao } from "@/lib/proteger-rota";
import { clienteServidor } from "@/lib/supabase/servidor";

/// ══════════════════════════════════════════════════════════════
///  A IA NUNCA CHEGAVA A RODAR, E A CONTA EXPLICA
/// ══════════════════════════════════════════════════════════════
///
///  Ele mandou o print em 21/09/2026: a mensagem saía com o aviso "A IA
///  não respondeu a tempo. A mensagem usa o modelo." A conclusão fácil
///  seria que o prompt está ruim ou que a Groq está lenta. As duas
///  estariam erradas.
///
///  Esta rota não declarava `maxDuration`. Sem essa linha a Vercel usa o
///  padrão da conta, que no plano Hobby é de DEZ segundos. E
///  `escreverMensagem` espera a Groq por VINTE E CINCO.
///
///  Ou seja: a função era encerrada aos 10s, sempre antes de a IA ter
///  chance de terminar, e a tela caía no modelo fixo. Não era uma
///  mensagem genérica por escolha: a mensagem personalizada nunca foi
///  escrita em produção.
///
///  `/api/buscar` e `/api/diagnosticar` já declaravam 60. Só esta não
///  declarava, e é justamente a que depende de um serviço de fora.
export const maxDuration = 60;

/// Escreve a mensagem personalizada de um lead.
///
/// O navegador manda só o identificador do negócio. Nome, site e medições
/// saem do banco, e não do corpo da requisição: senão esta rota viraria um
/// jeito de usar a IA daqui para escrever qualquer coisa.

/// Uma mensagem por lead aberto. Sessenta por hora cobre uma manhã inteira
/// de prospecção e segura quem clicasse sem parar.
const MENSAGENS_POR_HORA = 60;

const Entrada = z.object({
  placeId: z.string().min(1).max(200),
  canal: z.enum(["whatsapp", "instagram", "email"]),
  remetente: z.string().trim().max(60).optional(),
  empresa: z.string().trim().max(60).optional(),
  observacao: z.string().trim().max(400).optional(),
});

/// ══════════════════════════════════════════════════════════════
///  A MENSAGEM QUE JÁ FOI ESCRITA
/// ══════════════════════════════════════════════════════════════
///
///  Até 23/09/2026, cada vez que ele abria um lead a IA escrevia uma
///  mensagem nova: o texto mudava, a cota da Groq (8.000 tokens por minuto)
///  ia embora, e três dossiês iguais ficavam gravados para o mesmo
///  negócio. Agora o modal pergunta primeiro se já existe uma, dos últimos
///  30 dias, e só pede outra quando ele clica em "Escrever outra versão".
///
///  Devolve duas: a mais recente, para mostrar, e a última ENVIADA, que é
///  a base da mensagem de retorno ("te mandei uma mensagem sobre...").
const Consulta = z.object({
  placeId: z.string().min(1).max(200),
  canal: z.enum(["whatsapp", "instagram", "email"]).optional(),
});

const DIAS_QUE_A_MENSAGEM_VALE = 30;

type LinhaDossie = {
  id: string;
  dossie: Parameters<typeof porQueDaMensagem>[0];
  mensagem: string | null;
  revisao: unknown;
  criado_em: string;
  canal: string | null;
  enviada_em: string | null;
  mensagem_enviada: string | null;
};

function paraResposta(linha: LinhaDossie | null) {
  if (!linha || !linha.mensagem) return null;
  return {
    id: linha.id,
    texto: linha.mensagem,
    dossie: linha.dossie,
    revisao: linha.revisao,
    porQue: porQueDaMensagem(linha.dossie),
    criadoEm: linha.criado_em,
    canal: linha.canal,
    enviadaEm: linha.enviada_em,
    mensagemEnviada: linha.mensagem_enviada,
  };
}

export async function GET(request: Request) {
  const sessao = await exigirSessao();
  if (!sessao.ok) return sessao.resposta;

  const url = new URL(request.url);
  const consulta = Consulta.safeParse({
    placeId: url.searchParams.get("placeId"),
    canal: url.searchParams.get("canal") ?? undefined,
  });
  if (!consulta.success) {
    return NextResponse.json({ erro: "Lead não informado." }, { status: 400 });
  }
  const { placeId, canal } = consulta.data;

  const supabase = await clienteServidor();
  const { data: negocio } = await supabase
    .from("negocios")
    .select("id")
    .eq("place_id", placeId)
    .maybeSingle();
  if (!negocio) return NextResponse.json({ ultimo: null, enviado: null });

  const desde = new Date(
    Date.now() - DIAS_QUE_A_MENSAGEM_VALE * 86_400_000,
  ).toISOString();
  const campos =
    "id, dossie, mensagem, revisao, criado_em, canal, enviada_em, mensagem_enviada";

  // A Row Level Security já limita às linhas deste usuário. O canal entra
  // quando veio, e os dossiês antigos, sem canal gravado, também servem.
  const base = () => {
    const q = supabase
      .from("dossies")
      .select(campos)
      .eq("negocio_id", (negocio as { id: string }).id)
      .order("criado_em", { ascending: false })
      .limit(1);
    return canal ? q.or(`canal.eq.${canal},canal.is.null`) : q;
  };

  const [ultimo, enviado] = await Promise.all([
    base().gte("criado_em", desde).maybeSingle(),
    base().not("enviada_em", "is", null).maybeSingle(),
  ]);

  return NextResponse.json({
    ultimo: paraResposta((ultimo.data as LinhaDossie | null) ?? null),
    enviado: paraResposta((enviado.data as LinhaDossie | null) ?? null),
  });
}

export async function POST(request: Request) {
  const sessao = await exigirSessao();
  if (!sessao.ok) return sessao.resposta;

  const limite = verificarLimite(
    `mensagem:${sessao.usuarioId}`,
    MENSAGENS_POR_HORA,
    3_600_000,
  );
  if (!limite.permitido) {
    return NextResponse.json(
      { erro: `Limite de mensagens atingido. Tente de novo em ${limite.esperarSegundos}s.` },
      { status: 429, headers: { "Retry-After": String(limite.esperarSegundos) } },
    );
  }

  const corpo = Entrada.safeParse(await request.json().catch(() => null));
  if (!corpo.success) {
    return NextResponse.json({ erro: "Lead não informado." }, { status: 400 });
  }
  const { placeId, canal, remetente, empresa, observacao } = corpo.data;

  const supabase = await clienteServidor();
  const { data: linha, error } = await supabase
    .from("negocios")
    .select(
      "id, place_id, fonte, nome, endereco, cidade, uf, telefone, telefone_origem, site, instagram, email, nota, total_avaliacoes, categoria",
    )
    .eq("place_id", placeId)
    .maybeSingle();

  if (error || !linha) {
    return NextResponse.json(
      { erro: "Este lead ainda não está salvo, então a mensagem usa o modelo." },
      { status: 404 },
    );
  }

  const negocio = paraNegocio(linha as LinhaNegocio);

  const { data: diag } = await supabase
    .from("diagnosticos_recentes")
    .select(
      `negocio_id, alcancavel, tempo_carregamento_ms, tem_viewport,
       tem_whatsapp, tem_title, tem_meta_description, tem_https, erro,
       rodado_em`,
    )
    .eq("negocio_id", (linha as { id: string }).id)
    .maybeSingle();

  const diagnostico = diag
    ? paraDiagnostico(diag as unknown as LinhaDiagnostico, placeId)
    : null;

  try {
    const r = await gerarAbordagem(
      negocio,
      diagnostico,
      canal,
      { nome: remetente || "Pietro", empresa: empresa || "VOULT" },
      observacao || null,
    );
    // O site foi reaberto para esta mensagem: o resultado novo substitui o
    // velho também no card e na próxima vez. O registro só acrescenta um
    // diagnóstico e só preenche contato que veio com valor, então não
    // apaga nada. Se falhar, a mensagem segue.
    if (r.diagnosticoNovo) {
      const d = r.diagnosticoNovo;
      const { error: erroDiag } = await supabase.rpc("registrar_diagnosticos", {
        entradas: [
          diagnosticoParaEntrada(
            d.diagnostico,
            d.instagram,
            d.email,
            d.telefone,
            d.telefoneOrigem,
          ),
        ],
      });
      if (erroDiag) console.warn("Diagnóstico novo não salvo:", erroDiag.message);
    }
    if (!r.texto) {
      return NextResponse.json(
        { erro: "A IA não conseguiu escrever agora. A mensagem usa o modelo." },
        { status: 502 },
      );
    }
    // O histórico é um extra: se não salvar, a mensagem segue.
    const { data: gravado, error: erroDossie } = await supabase
      .from("dossies")
      .insert({
        negocio_id: (linha as { id: string }).id,
        oportunidade: r.dossie.oportunidade.id,
        prioridade: r.dossie.prioridade,
        dossie: r.dossie,
        mensagem: r.texto,
        revisao: r.revisao,
        canal,
      })
      .select("id")
      .single();
    if (erroDossie) console.warn("Dossiê não salvo:", erroDossie.message);
    return NextResponse.json({
      id: (gravado as { id: string } | null)?.id ?? null,
      texto: r.texto,
      dossie: r.dossie,
      revisao: r.revisao,
      porQue: porQueDaMensagem(r.dossie),
    });
  } catch (e) {
    if (e instanceof IaSemChave) {
      return NextResponse.json(
        { erro: "A IA de mensagens ainda não foi configurada. A mensagem usa o modelo." },
        { status: 503 },
      );
    }
    console.warn("Falha ao escrever a mensagem:", e);
    return NextResponse.json(
      { erro: "A IA não respondeu a tempo. A mensagem usa o modelo." },
      { status: 504 },
    );
  }
}
