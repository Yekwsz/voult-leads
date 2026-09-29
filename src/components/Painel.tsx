"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { clienteNavegador } from "@/lib/supabase/navegador";
import { CardLead } from "./CardLead";
import { Fundo } from "./Fundo";
import { SobreposicaoCarregando } from "./Carregando";
import { ModalContato } from "./ModalContato";
import { ModalConversa } from "./ModalConversa";
import { emConversa } from "@/lib/conversa";
import { ModalImportar } from "./ModalImportar";
import { VoultMark } from "./VoultMark";
import { Canais } from "./vistas/Canais";
import { Configuracoes } from "./vistas/Configuracoes";
import { GerarLista } from "./vistas/GerarLista";
import { Historico } from "./vistas/Historico";
import { LeadsPremium } from "./vistas/LeadsPremium";
import { Resumo } from "./vistas/Resumo";
import {
  gravarLeadsImportados,
  migrarDoNavegador,
  registrarProspeccao,
  registrarRetorno,
  salvarBusca,
  salvarCanal,
  salvarConfig,
  sincronizarCanais,
} from "@/lib/armazenamento";
import type { EstadoInicial } from "@/lib/armazenamento-servidor";
import {
  AVISO_WHATSAPP_SEM_RESPOSTA,
  DIAS_PARA_RETORNAR,
  JANELA_LIMITE_WHATSAPP_DIAS,
  diasDesdeContato,
  montarCanais,
  ordenarPorPotencial,
  precisaRetorno,
  retornoPeloEmail,
  semRespostaNoWhatsapp,
} from "@/lib/canais";
import { siteQuebrado } from "@/lib/gancho";
import { paraCSV } from "@/lib/importacao";
import { segmentoEmPortugues } from "@/lib/segmentos";
import { DUR, EASE_GLASS } from "@/lib/utils";
import type {
  Busca,
  CanalId,
  Config,
  Diagnostico,
  Lead,
  Negocio,
  OrigemTelefone,
  RegistroHistorico,
  StatusCanal,
} from "@/lib/tipos";
import { melhorTelefone } from "@/lib/whatsapp";

const VISTAS = [
  "dashboard",
  "gerar",
  "leads",
  "premium",
  "historico",
  "canais",
  "config",
] as const;
type Vista = (typeof VISTAS)[number];

const VISTA_LABEL: Record<Vista, string> = {
  dashboard: "Dashboard",
  gerar: "Gerar lista",
  leads: "Leads",
  premium: "Leads Premium",
  historico: "Histórico",
  canais: "Canais",
  config: "Configurações",
};

function baixarCSV(leads: Lead[]) {
  const blob = new Blob([paraCSV(leads)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `voult-leads-${new Date().toISOString().slice(0, 10)}.csv`;
  // O link precisa estar no documento: o Firefox ignora `click()` em
  // elemento solto, e o download simplesmente não acontece.
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revogar na mesma volta do laço de eventos cancela o download que
  // acabou de começar em parte dos navegadores. Um passo depois, o
  // download já segurou os dados e a memória pode ser liberada.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

type PainelProps = {
  usuarioId: string;
  email: string;
  nome: string;
  /// Vem do servidor, já pronto: leads desta conta, histórico e
  /// preferências. Ver src/lib/armazenamento-servidor.ts.
  inicial: EstadoInicial;
};

export function Painel({ usuarioId, email, nome, inicial }: PainelProps) {
  const router = useRouter();
  const [vista, setVista] = useState<Vista>("dashboard");
  const [leads, setLeads] = useState<Lead[]>(inicial.leads);
  const [historico, setHistorico] = useState<RegistroHistorico[]>(
    inicial.historico,
  );
  const [busca, setBusca] = useState<Busca>(inicial.busca);
  const [config, setConfig] = useState<Config>(inicial.config);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  /// Recado que não é erro: a busca deu certo, e ele precisa saber de algo
  /// sobre o resultado. Hoje serve para dizer que o nicho foi ampliado.
  const [aviso, setAviso] = useState<string | null>(null);
  /// Ele fechou a sobreposicao DESTA busca. Volta a aparecer na proxima,
  /// porque fechar e escolha do momento, nao preferencia: a preferencia
  /// permanente mora em config.mostrarCarregamento.
  const [escondeuCarregamento, setEscondeuCarregamento] = useState(false);
  /// Quanto a busca já achou, enquanto ela ainda está rodando. Uma busca
  /// que cobre a cidade inteira leva rodadas, e sem isto a tela fica muda
  /// por um minuto, que é quando ele acha que travou e clica de novo.
  const [progresso, setProgresso] = useState<{
    achados: number;
    rodada: number;
    esgotou: boolean;
  } | null>(null);
  const [origem, setOrigem] = useState<"places" | "osm" | "exemplo" | null>(
    null,
  );
  const [importando, setImportando] = useState(false);
  const [prospectando, setProspectando] = useState<{
    lead: Lead;
    canal: CanalId;
  } | null>(null);
  /// Quantos sites ainda estão sendo abertos em segundo plano.
  const [analisando, setAnalisando] = useState(0);
  const [soSemSite, setSoSemSite] = useState(false);
  /// A fila de retorno: quem foi abordado, não respondeu, e já faz dias.
  const [soParaRetornar, setSoParaRetornar] = useState(false);
  /// Só os leads com o site quebrado (ver `siteQuebrado` em gancho.ts).
  const [soSiteQuebrado, setSoSiteQuebrado] = useState(false);
  /// Só quem espera retorno no WhatsApp e tem e-mail nunca usado (ver
  /// `retornoPeloEmail` em canais.ts).
  const [soRetornoPorEmail, setSoRetornoPorEmail] = useState(false);
  /// Os filtros da LISTA, que são dele e não da busca. Começam abertos:
  /// abrir a aba e ver tudo que se tem é o comportamento esperado, e
  /// esconder por padrão foi justamente o que fez os 250 leads sumirem.
  const [filtroCanal, setFiltroCanal] = useState<CanalId | "todos">("todos");
  const [filtroCidade, setFiltroCidade] = useState("todas");
  const [filtroSegmento, setFiltroSegmento] = useState("todos");
  const [filtroTexto, setFiltroTexto] = useState("");
  /// Ligado por padrão, a pedido dele: quem já foi marcado como contatado
  /// sai da lista de trabalho, para não correr risco de abordar a mesma
  /// pessoa duas vezes. Quem foi abordado SEM marcar continua aparecendo,
  /// que é o comportamento que ele descreveu. O botão desliga quando quiser
  /// rever, e o histórico guarda tudo de qualquer jeito.
  const [escondeTratados, setEscondeTratados] = useState(true);
  /// Os leads que o ICP de hoje descartaria (rede, instituição) ficam
  /// escondidos por padrão. Ver `foraDoPerfil` em tipos.ts.
  const [mostrarForaDoPerfil, setMostrarForaDoPerfil] = useState(false);
  /// Quantos leads vieram do navegador na primeira carga depois da troca.
  const [trazidos, setTrazidos] = useState(0);

  /// Uma vez por navegador: sobe o trabalho que estava preso no
  /// localStorage. Ver `migrarDoNavegador` para o que vem e o que não vem.
  useEffect(() => {
    let vivo = true;
    migrarDoNavegador(usuarioId)
      .then((migrados) => {
        if (!vivo || migrados.length === 0) return;
        setTrazidos(migrados.length);
        acrescentar(migrados);
      })
      .catch((e) => console.warn("Não consegui trazer o que estava aqui:", e));
    return () => {
      vivo = false;
    };
    // Roda uma vez por conta: a chave em localStorage impede repetição.
    // `acrescentar` não entra nas dependências de propósito: ela é
    // recriada a cada render, e incluí-la faria a migração rodar de novo
    // a cada mudança de estado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usuarioId]);

  /// As preferências de acessibilidade viram atributos no <html>, e o CSS
  /// em globals.css responde a eles. Fica no elemento raiz porque o tamanho
  /// do texto precisa valer também para os modais, que o React monta fora
  /// da árvore do painel.
  useEffect(() => {
    const raiz = document.documentElement;
    raiz.dataset.texto = config.tamanhoTexto;
    raiz.dataset.contraste = config.contrasteAlto ? "alto" : "normal";
    raiz.dataset.movimento = config.reduzirMovimento ? "reduzido" : "completo";
  }, [config.tamanhoTexto, config.contrasteAlto, config.reduzirMovimento]);

  /// Só a lista na tela. O banco não é atualizado aqui: cada mudança tem
  /// a gravação dela, no ponto exato onde acontece. Reescrever a lista
  /// inteira a cada clique era o jeito do localStorage.
  function guardarLeads(novos: Lead[]) {
    setLeads(novos);
  }

  async function sair() {
    await clienteNavegador().auth.signOut();
    // `refresh` para o servidor reavaliar a sessão: sem ele o Next serve a
    // página do cache e a pessoa continua vendo o painel depois de sair.
    router.push("/entrar");
    router.refresh();
  }

  function atualizarBusca(nova: Busca) {
    setBusca(nova);
    salvarBusca(usuarioId, nova);
  }

  function atualizarConfig(nova: Config) {
    setConfig(nova);
    salvarConfig(usuarioId, nova);
  }

  /// Acumula em vez de substituir: cada busca soma à lista. Leads que já
  /// existem preservam o status dos canais — refazer a busca não apaga o
  /// trabalho de quem já foi abordado.
  ///
  /// A lista base vem do `setLeads` funcional, e não da variável `leads`
  /// deste render. Esta função é chamada de dentro de promessas: a
  /// migração do localStorage na montagem, a busca e a importação. Cada
  /// uma enxerga a `leads` congelada no instante em que a promessa nasceu,
  /// então duas terminando perto uma da outra faziam a segunda gravar por
  /// cima da primeira, e os leads sumiam da tela sem erro nenhum.
  ///
  /// ═══ O CONTATO REPETIDO NA LISTA ═══
  ///
  /// Ele viu o mesmo negócio duas vezes, e a causa é a ordem em que os
  /// dados chegam. A identidade de um lead é o telefone dele; quando não
  /// há telefone, é nome mais cidade. Só que o telefone às vezes aparece
  /// DEPOIS, quando o site é aberto: na primeira rodada o negócio entrou
  /// como `lugar-recife-salaox`, na segunda voltou como `tel-5581...`, e
  /// para esta função eram dois leads diferentes.
  ///
  /// Por isso a chave usada aqui é o telefone quando ele existe, e o
  /// placeId só como último recurso. Assim o negócio que ganhou telefone
  /// encontra a versão antiga de si mesmo e a substitui, em vez de sentar
  /// ao lado dela.
  function chaveDoLead(lead: Lead): string {
    const numero = lead.canais.whatsapp?.numero;
    return numero ? `tel-${numero}` : lead.negocio.placeId;
  }

  function acrescentar(novos: Lead[]) {
    setLeads((atuais) => {
      const porId = new Map(atuais.map((l) => [chaveDoLead(l), l]));
      // Também pelo placeId, para achar a versão que ainda não tinha
      // telefone quando a nova chega já com um.
      const porPlace = new Map(atuais.map((l) => [l.negocio.placeId, l]));

      for (const lead of novos) {
        const anterior =
          porId.get(chaveDoLead(lead)) ?? porPlace.get(lead.negocio.placeId);
        if (anterior) {
          // Some com a linha antiga: ela pode estar guardada sob outra
          // chave, e sem isto as duas ficariam na lista.
          porId.delete(chaveDoLead(anterior));
          porId.delete(anterior.negocio.placeId);
        }
        porId.set(
          chaveDoLead(lead),
          anterior
            ? {
                ...lead,
                canais: montarCanais(lead.negocio, anterior.canais),
                anotacao: anterior.anotacao,
                id: lead.id ?? anterior.id,
              }
            : lead,
        );
      }
      return [...porId.values()];
    });
  }

  function marcarCanal(placeId: string, canal: CanalId, status: StatusCanal) {
    const lead = leads.find((l) => l.negocio.placeId === placeId);
    const estado = lead?.canais[canal];
    if (!lead || !estado) return;

    // A data é a do PRIMEIRO contato e não é reescrita: a pergunta que
    // importa é quando você falou com a pessoa, não quando mexeu na ficha.
    const contatadoEm =
      status === "nao_contatado"
        ? null
        : (estado.contatadoEm ?? new Date().toISOString());

    guardarLeads(
      leads.map((l) =>
        l.negocio.placeId === placeId
          ? {
              ...l,
              canais: {
                ...l.canais,
                [canal]: { ...estado, status, contatadoEm },
              },
            }
          : l,
      ),
    );

    // A tela já mudou; a gravação vai atrás e só aparece se falhar. Fazer
    // a pessoa esperar o banco para ver o próprio clique é o tipo de
    // atraso que ninguém aceita numa ferramenta de uso contínuo.
    void gravarCanal(lead, canal, status, contatadoEm);
  }

  /// Mais um retorno para quem não respondeu. O status continua "contato
  /// iniciado"; o que muda é a contagem e a data do último toque, que é de
  /// onde a fila de retorno conta os dias.
  function marcarRetorno(placeId: string, canal: CanalId, numero: 1 | 2) {
    const lead = leads.find((l) => l.negocio.placeId === placeId);
    const estado = lead?.canais[canal];
    if (!lead || !estado) return;

    const quando = new Date().toISOString();
    guardarLeads(
      leads.map((l) =>
        l.negocio.placeId === placeId
          ? {
              ...l,
              canais: {
                ...l.canais,
                [canal]: { ...estado, retornos: numero, ultimoRetornoEm: quando },
              },
            }
          : l,
      ),
    );

    if (!lead.id) return;
    void registrarRetorno(lead.id, canal, numero, quando).catch((e) => {
      console.warn("Falha ao gravar o retorno:", e);
      setErro(
        "O retorno apareceu na tela mas não foi salvo. Recarregue a página para ver o que está gravado.",
      );
    });
  }

  async function gravarCanal(
    lead: Lead,
    canal: CanalId,
    status: StatusCanal,
    contatadoEm: string | null,
  ) {
    if (!lead.id) {
      setErro(
        "Este lead ainda não está salvo na sua conta. Refaça a busca para gravá-lo.",
      );
      return;
    }

    try {
      await salvarCanal(lead.id, canal, status, contatadoEm);
      if (status === "nao_contatado") return;

      const registro = await registrarProspeccao(usuarioId, {
        leadId: lead.id,
        leadNome: lead.negocio.nome,
        canal,
        status,
      });
      if (registro) {
        setHistorico((atual) => [
          { ...registro, placeId: lead.negocio.placeId },
          ...atual,
        ]);
      }
    } catch (e) {
      console.warn("Falha ao gravar o canal:", e);
      setErro(
        "A mudança apareceu na tela mas não foi salva. Recarregue a página para ver o que está gravado.",
      );
    }
  }

  /// Os nichos vêm da tela, não do estado guardado: quem digitou e clicou
  /// direto em Buscar tem o texto pendente incluído por GerarLista.
  async function buscar(nichos: string[]) {
    if (nichos.length === 0 || !busca.cidade.trim() || !busca.uf) {
      setErro("Escolha ao menos um nicho, a cidade e o estado.");
      return;
    }
    setCarregando(true);
    setErro(null);
    setAviso(null);
    setEscondeuCarregamento(false);
    setProgresso({ achados: 0, rodada: 0, esgotou: false });

    // ═══════════════════════════════════════════════════════════
    //  A BUSCA CONTINUA ATÉ A META, EM VÁRIAS CHAMADAS
    // ═══════════════════════════════════════════════════════════
    //
    //  O servidor corta qualquer requisição em 60 segundos, e uma busca
    //  que precisa cobrir a cidade inteira não cabe nisso. Então a rota
    //  trabalha por 40 segundos, devolve o que achou e um bilhete de onde
    //  parou, e este laço chama de novo.
    //
    //  O ganho não é só técnico: a lista aparece na primeira rodada e vai
    //  crescendo, em vez de a tela ficar parada até o fim.
    //
    //  Três freios, cada um com seu motivo: a meta alcançada, o mapa
    //  esgotado, e um teto de rodadas para que uma cidade enorme não
    //  deixe isto rodando para sempre.
    // Vinte e cinco, e não oito. A fila de cidades de um estado tem até
    // vinte nomes, e cada cidade costuma levar mais de uma rodada: com o
    // teto antigo a busca parava na terceira cidade, o que na prática é
    // parar cedo. Os freios de verdade continuam sendo a meta alcançada e
    // o mapa esgotado; este é só a rede de segurança para não rodar sem
    // fim se os outros dois falharem.
    const MAX_RODADAS = 25;
    let continuacao: unknown = undefined;

    // ═══════════════════════════════════════════════════════════
    //  A CONTAGEM ESTAVA SOMANDO O MESMO LEAD VÁRIAS VEZES
    // ═══════════════════════════════════════════════════════════
    //
    //  Era `total += dados.leads.length` a cada rodada. Só que a rota
    //  devolve, junto com o que achou de novo, o que veio do cache da
    //  cidade, e a lista na tela deduplica isso enquanto a soma não
    //  deduplicava nada.
    //
    //  Dois estragos, e os dois aparecem na tela dele:
    //
    //    o número mente     "100 empresas encontradas" com 78 na lista
    //    a busca para cedo  o freio `total >= quantidade` disparava com a
    //                       meta não cumprida, e a busca encerrava
    //                       achando que tinha terminado
    //
    //  Pedir 100 e receber 78 com a ferramenta dizendo 100 é o tipo de
    //  erro que faz duvidar do resto. Agora a conta é de leads distintos,
    //  pelas mesmas chaves que a lista usa.
    const chavesDaBusca = new Set<string>();
    const placesDaBusca = new Set<string>();
    let total = 0;

    /// A mesma dupla de chaves de `acrescentar`: o telefone quando existe,
    /// o placeId como segunda via, porque um negócio que ganha telefone no
    /// meio da busca troca de chave e não pode ser contado duas vezes.
    function contarDistintos(novos: Lead[]): void {
      for (const lead of novos) {
        const chave = chaveDoLead(lead);
        const repetido =
          chavesDaBusca.has(chave) || placesDaBusca.has(lead.negocio.placeId);
        chavesDaBusca.add(chave);
        placesDaBusca.add(lead.negocio.placeId);
        if (!repetido) total += 1;
      }
    }
    let recusas = 0;
    let esgotou = false;
    /// A busca subiu para o degrau que ignora o nicho. Ele precisa saber:
    /// parte da lista não vai ser do ramo que ele pediu.
    let ampliou = false;
    const cidadesVarridas = new Set<string>();

    try {
      for (let rodada = 1; rodada <= MAX_RODADAS; rodada++) {
        const resposta = await fetch("/api/buscar", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            categorias: nichos,
            cidade: busca.cidade,
            // A tela guarda "qualquer estado" como string vazia, porque
            // é o valor natural de um `select` sem escolha. A rota
            // espera o curinga, que é explícito e não se confunde com
            // campo esquecido. A tradução mora aqui, numa linha, em vez
            // de os dois lados terem que concordar sobre o que é vazio.
            uf: busca.uf || "*",
            quantidade: busca.quantidade,
            // O alvo entra na meta, e não só no filtro da lista: quem
            // pede 100 com WhatsApp faz a busca varrer até achar 100 com
            // WhatsApp.
            alvo: busca.alvo,
            continuacao,
          }),
        });
        const dados = await resposta.json();
        if (!resposta.ok) throw new Error(dados.erro ?? "Falha na busca");

        acrescentar(dados.leads);
        contarDistintos(dados.leads as Lead[]);
        recusas += dados.diagnosticoDaBusca?.recusas ?? 0;
        esgotou = Boolean(dados.esgotou);
        if (dados.escopoUsado === "aberto") ampliou = true;
        if (dados.cidadeVarrida) cidadesVarridas.add(dados.cidadeVarrida);
        setOrigem(dados.origem);
        // Troca de vista já na primeira rodada, para ele ver a lista
        // crescer em vez de esperar de olho numa tela parada.
        if (rodada === 1) setVista("leads");
        setProgresso({
          achados: total,
          rodada,
          esgotou: Boolean(dados.esgotou),
        });

        // Não espera: a lista já está na tela, o diagnóstico chega depois.
        void diagnosticarEmSegundoPlano(dados.leads as Lead[]);

        continuacao = dados.continuacao ?? undefined;
        if (!continuacao || dados.esgotou) break;
        if (total >= busca.quantidade) break;
      }

      // ═══════════════════════════════════════════════════════
      //  DIZER POR QUE VIERAM MENOS DO QUE ELE PEDIU
      // ═══════════════════════════════════════════════════════
      //
      //  São três motivos diferentes, e confundi-los é o que fazia a
      //  ferramenta parecer quebrada quando estava certa. Medido em
      //  Recife: a cidade inteira tem 12 salões com caminho de contato.
      //  Isso não é falha, é a resposta.
      if (total === 0 && recusas > 0) {
        setErro(
          "O servidor do OpenStreetMap está recusando consultas agora. Ele é mantido por doação e limita quem consulta muito. Espere um minuto e busque de novo.",
        );
      } else if (total === 0) {
        setErro(
          "Não achei nenhuma empresa desse nicho por aí. O OpenStreetMap tem cobertura irregular no Brasil: tente um nicho mais amplo, uma cidade maior, ou mude o canal para qualquer um.",
        );
      } else if (total < busca.quantidade && esgotou) {
        const onde =
          cidadesVarridas.size > 1
            ? `${cidadesVarridas.size} cidades da região`
            : "a cidade inteira";
        setErro(
          `Varri ${onde} e cheguei a ${total} ${total === 1 ? "lead pronto" : "leads prontos"}, não ${busca.quantidade}. É tudo que existe mapeado por aí com telefone que dá para abordar. Para achar mais: acrescente nichos, ou escolha uma cidade maior.`,
        );
      } else if (ampliou) {
        setAviso(
          `O nicho pedido acabou antes de ${busca.quantidade}, então ampliei para todo o comércio da região, como combinado. Parte da lista é de outros ramos, e todos têm telefone para abordar.`,
        );
      }
    } catch (e) {
      // O que já entrou na lista fica: uma rodada que falha no meio não
      // apaga as anteriores, que já estão gravadas na conta.
      setErro(e instanceof Error ? e.message : "Falha na busca");
    } finally {
      setCarregando(false);
    }
  }

  /// ══════════════════════════════════════════════════════════════
  ///  DIAGNÓSTICO EM SEGUNDO PLANO
  /// ══════════════════════════════════════════════════════════════
  ///
  ///  A busca devolve os leads na hora, sem abrir site nenhum. Aqui os
  ///  sites são abertos em lotes pequenos, e cada lote que volta já
  ///  atualiza os cards correspondentes.
  ///
  ///  Lotes de 8 e não todos de uma vez: a rota tem teto de 60 por
  ///  chamada e 60 segundos de execução. Lote pequeno também faz o
  ///  primeiro resultado aparecer em segundos em vez de no fim.
  async function diagnosticarEmSegundoPlano(leadsParaAnalisar: Lead[]) {
    const comSite = leadsParaAnalisar.filter((l) => l.negocio.site);
    if (comSite.length === 0) return;

    setAnalisando(comSite.length);

    const TAMANHO_LOTE = 8;
    for (let i = 0; i < comSite.length; i += TAMANHO_LOTE) {
      const lote = comSite.slice(i, i + TAMANHO_LOTE);
      try {
        const resposta = await fetch("/api/diagnosticar", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            negocios: lote.map((l) => ({
              placeId: l.negocio.placeId,
              site: l.negocio.site,
            })),
          }),
        });
        const dados = await resposta.json();
        if (!resposta.ok) throw new Error(dados.erro ?? "Falha no diagnóstico");

        type Item = {
          diagnostico: Diagnostico;
          instagram: string | null;
          email: string | null;
          telefone: string | null;
          telefoneOrigem: OrigemTelefone | null;
        };
        const porId = new Map<string, Item>(
          (dados.itens as Item[]).map((it) => [it.diagnostico.placeId, it]),
        );

        /// Junta ao lead o que o diagnóstico descobriu abrindo o site: o @ e
        /// o e-mail publicados lá. Nenhum dos dois existia quando a busca
        /// devolveu o lead.
        const comAchados = (l: Lead) => {
          const item = porId.get(l.negocio.placeId);
          if (!item) return l;
          const negocio = {
            ...l.negocio,
            instagram: item.instagram ?? l.negocio.instagram,
            email: item.email ?? l.negocio.email,
            // Ganha o número de origem mais forte. O link de WhatsApp que a
            // empresa pôs no site substitui o número que alguém pôs no mapa,
            // e um fixo nunca substitui um celular.
            ...melhorTelefone(l.negocio, {
              telefone: item.telefone,
              telefoneOrigem: item.telefoneOrigem,
            }),
          };
          return {
            ...l,
            negocio,
            diagnostico: item.diagnostico,
            canais: montarCanais(negocio, l.canais),
          };
        };

        // Canal descoberto agora não existe no banco, porque o lead foi
        // gravado antes de o site ser aberto. Sem esta chamada, o botão
        // apareceria na tela e o "contatado" dele não teria onde ser salvo.
        const ganharamCanal = lote
          .filter((l) => {
            const item = porId.get(l.negocio.placeId);
            if (!item) return false;
            return (
              (!l.negocio.instagram && item.instagram) ||
              (!l.negocio.email && item.email) ||
              (!l.negocio.telefone && item.telefone) ||
              (item.telefone &&
                item.telefone !== l.negocio.telefone &&
                melhorTelefone(l.negocio, {
                  telefone: item.telefone,
                  telefoneOrigem: item.telefoneOrigem,
                }).telefone === item.telefone)
            );
          })
          .map(comAchados);

        if (ganharamCanal.length > 0) {
          void sincronizarCanais(ganharamCanal).catch((e) =>
            console.warn("Falha ao gravar o canal descoberto:", e),
          );
        }

        // O diagnóstico, o @ e o e-mail já foram gravados pela própria rota,
        // no cache global. Aqui é só a tela acompanhando.
        setLeads((atuais) => atuais.map(comAchados));
      } catch (e) {
        // Um lote que falha não interrompe os seguintes: o lead fica sem
        // diagnóstico, mas continua contatável pelo telefone que já veio.
        console.warn("Lote de diagnóstico falhou:", e);
      } finally {
        setAnalisando((n) => Math.max(0, n - lote.length));
      }
    }
  }

  async function importar(negocios: Negocio[]) {
    setImportando(false);
    const novos: Lead[] = negocios.map((negocio) => ({
      id: null,
      negocio,
      diagnostico: null,
      canais: montarCanais(negocio),
      anotacao: "",
    }));

    try {
      const gravados = await gravarLeadsImportados(usuarioId, novos);
      acrescentar(gravados);
      setVista("leads");
      void diagnosticarEmSegundoPlano(gravados);
    } catch (e) {
      console.warn("Falha ao importar:", e);
      setErro("Não consegui salvar a lista importada.");
    }
  }

  /// ══════════════════════════════════════════════════════════════
  ///  O CANAL DA BUSCA NÃO É FILTRO ETERNO DA LISTA
  /// ══════════════════════════════════════════════════════════════
  ///
  ///  Ele viu "56 de 306" e perguntou onde estavam os outros 250. Estavam
  ///  na conta dele, escondidos: a lista filtrava por `busca.alvo`, que é
  ///  o canal escolhido na ÚLTIMA busca. Quem buscou uma vez com WhatsApp
  ///  perdia de vista, para sempre, todo lead que só tinha Instagram.
  ///
  ///  Confundir os dois é o erro: o canal decide o que a BUSCA vai atrás,
  ///  não o que a lista guardada mostra. Depois de salvo, o lead é dele.
  ///
  ///  Os filtros agora são explícitos, ficam na tela e começam abertos.
  const cidadesNaLista = useMemo(
    () =>
      [...new Set(leads.map((l) => l.negocio.cidade).filter(Boolean))].sort(
        (a, b) => a.localeCompare(b, "pt-BR"),
      ),
    [leads],
  );

  const segmentosNaLista = useMemo(
    () =>
      [...new Set(leads.map((l) => l.negocio.categoria).filter(Boolean))].sort(
        (a, b) =>
          segmentoEmPortugues(a).localeCompare(segmentoEmPortugues(b), "pt-BR"),
      ),
    [leads],
  );

  const visiveis = useMemo(() => {
    const procurado = filtroTexto.trim().toLowerCase();

    const filtrados = leads.filter((lead) => {
      if (!mostrarForaDoPerfil && lead.foraDoPerfil) return false;
      if (filtroCanal !== "todos" && !lead.canais[filtroCanal]) return false;
      if (filtroCidade !== "todas" && lead.negocio.cidade !== filtroCidade) {
        return false;
      }
      if (
        filtroSegmento !== "todos" &&
        lead.negocio.categoria !== filtroSegmento
      ) {
        return false;
      }
      if (procurado && !lead.negocio.nome.toLowerCase().includes(procurado)) {
        return false;
      }
      if (soSemSite && lead.negocio.site) return false;
      if (soParaRetornar && !precisaRetorno(lead)) return false;
      if (soRetornoPorEmail && !retornoPeloEmail(lead)) return false;
      if (soSiteQuebrado && !siteQuebrado(lead.negocio, lead.diagnostico)) {
        return false;
      }
      // ═══════════════════════════════════════════════════════
      //  OS DOIS BOTÕES SE CANCELAVAM
      // ═══════════════════════════════════════════════════════
      //
      //  "Esconder tratados" nasce LIGADO e esconde todo mundo que já foi
      //  contatado. A fila de retorno é feita só de gente contatada.
      //  Somados sem cuidado, clicar em "Para retornar" devolveria uma
      //  lista vazia, e ele concluiria que a função não funciona.
      //
      //  Quando a fila de retorno está ligada, ela manda: é justamente
      //  esse o pedido.
      if (escondeTratados && !soParaRetornar && !soRetornoPorEmail) {
        const algum = Object.values(lead.canais).some(
          (c) => c.status !== "nao_contatado",
        );
        if (algum) return false;
      }
      return true;
    });

    // ═══════════════════════════════════════════════════════════
    //  A FILA DE RETORNO TEM OUTRA ORDEM
    // ═══════════════════════════════════════════════════════════
    //
    //  `pontuar` ordena por quem vale mais abordar, e desconta 10 de quem
    //  já foi tratado. Numa lista feita SÓ de tratados, esse desconto é
    //  igual para todos e a ordem vira quase aleatória.
    //
    //  O que importa aqui é outra coisa: quem está esperando há mais
    //  tempo vai primeiro. É a ordem em que um vendedor de verdade
    //  trabalharia a fila.
    if (soParaRetornar || soRetornoPorEmail) {
      // Em 24/09/2026 eram 187 retornos, e os 10 com o site quebrado (o
      // retorno mais forte que existe) ficavam perdidos no meio. Eles vêm
      // primeiro; dentro de cada grupo, quem espera há mais tempo.
      return [...filtrados].sort(
        (a, b) =>
          Number(siteQuebrado(b.negocio, b.diagnostico)) -
            Number(siteQuebrado(a.negocio, a.diagnostico)) ||
          diasDesdeContato(b) - diasDesdeContato(a),
      );
    }

    // Quem não tem site e dá para chamar no WhatsApp sobe. Ver `pontuar`
    // para o critério: sem ordem, o melhor contato do dia fica na posição
    // sessenta e nunca é visto.
    return ordenarPorPotencial(filtrados);
  }, [
    leads,
    filtroCanal,
    filtroCidade,
    filtroSegmento,
    filtroTexto,
    soSemSite,
    soParaRetornar,
    soRetornoPorEmail,
    soSiteQuebrado,
    escondeTratados,
    mostrarForaDoPerfil,
  ]);

  /// ═══════════════════════════════════════════════════════════
  ///  PARA HOJE
  /// ═══════════════════════════════════════════════════════════
  ///
  ///  Pedido dele em 24/09/2026: o VOULT Leads 100% independente, sem
  ///  arquivo preparado à mão dizendo por quem começar. Os dois montes que
  ///  mais rendem ficam no topo da lista, contados e clicáveis: quem espera
  ///  retorno, e quem tem o site quebrado e ainda não recebeu nada.
  const retornosQuebrados = useMemo(
    () =>
      leads.filter(
        (l) =>
          !l.foraDoPerfil &&
          precisaRetorno(l) &&
          siteQuebrado(l.negocio, l.diagnostico),
      ).length,
    [leads],
  );
  const quebradosSemMensagem = useMemo(
    () =>
      leads.filter(
        (l) =>
          !l.foraDoPerfil &&
          siteQuebrado(l.negocio, l.diagnostico) &&
          Object.values(l.canais).every((c) => c.status === "nao_contatado"),
      ).length,
    [leads],
  );

  /// Quantos estão esperando retorno hoje. Fica no botão, porque um botão
  /// que diz "Para retornar (18)" é um pedido de trabalho; um que só diz
  /// "Para retornar" é mais um filtro que ninguém clica. Rede e instituição
  /// não contam: retorno para quem nunca ia comprar é tempo jogado fora.
  const aguardandoRetorno = useMemo(
    () => leads.filter((l) => !l.foraDoPerfil && precisaRetorno(l)).length,
    [leads],
  );
  /// Dos que esperam retorno, quantos podem receber por e-mail. Trocar de
  /// canal alivia o limite do WhatsApp; ver `retornoPeloEmail`.
  const retornosPorEmail = useMemo(
    () => leads.filter((l) => !l.foraDoPerfil && retornoPeloEmail(l)).length,
    [leads],
  );
  /// Quanto do limite mensal do WhatsApp já foi gasto com quem não
  /// respondeu. Conta todo mundo: para o WhatsApp não existe "fora do
  /// perfil". Ver `semRespostaNoWhatsapp`.
  const whatsSemResposta = useMemo(() => semRespostaNoWhatsapp(leads), [leads]);
  const whatsNoAviso = whatsSemResposta.mensagens >= AVISO_WHATSAPP_SEM_RESPOSTA;
  const quantosForaDoPerfil = useMemo(
    () => leads.filter((l) => l.foraDoPerfil).length,
    [leads],
  );

  return (
    <div className="relative min-h-full">
      <Fundo />

      <header className="glass glass-d sticky top-0 z-40 border-x-0 border-t-0">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-8 gap-y-3 px-5 py-3.5 sm:px-8">
          <span className="flex items-center gap-3">
            <VoultMark className="h-[1.375rem] text-accent" title="VOULT" />
            <span className="wordmark text-[0.875rem] leading-none">Voult</span>
            {/* "Leads" na mesma tipografia do wordmark, em laranja: lê como
                parte da marca, não como legenda solta ao lado dela. */}
            <span className="wordmark text-[0.875rem] leading-none text-accent">
              Leads
            </span>
          </span>

          <nav className="-mx-1 flex flex-1 flex-wrap items-center gap-0.5">
            {VISTAS.map((v) => (
              <button
                key={v}
                onClick={() => setVista(v)}
                className="relative rounded-btn px-3 py-1.5 text-sm transition-colors duration-200"
              >
                {/* A pastilha desliza entre as abas em vez de piscar em
                    cada uma: o olho acompanha o movimento e entende que é
                    o mesmo lugar mudando de conteúdo. */}
                {vista === v &&
                  (config.reduzirMovimento ? (
                    // Sem `layoutId` a pastilha aparece direto na aba nova,
                    // em vez de correr até ela.
                    <span className="absolute inset-0 rounded-btn bg-white/[0.09]" />
                  ) : (
                    <motion.span
                      layoutId="aba-ativa"
                      className="absolute inset-0 rounded-btn bg-white/[0.09]"
                      transition={{
                        type: "spring",
                        stiffness: 380,
                        damping: 32,
                      }}
                    />
                  ))}
                <span
                  className={`relative ${vista === v ? "text-off" : "text-ink-3"}`}
                >
                  {VISTA_LABEL[v]}
                </span>
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-4">
            {leads.length > 0 && (
              <span className="tabular hidden text-xs text-ink-3 lg:block">
                {leads.length} leads
              </span>
            )}
            <span className="hidden max-w-[14rem] truncate text-xs text-ink-3 sm:block">
              {nome || email}
            </span>
            <button
              onClick={sair}
              className="rounded-btn border border-white/10 px-3 py-1.5 text-xs text-ink-3 transition hover:border-white/25 hover:text-off"
            >
              Sair
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl px-5 py-12 sm:px-8">
        {erro && (
          <div className="mb-6 border-l-2 border-accent bg-accent/8 px-4 py-3 text-sm">
            {erro}
          </div>
        )}

        {aviso && (
          <div className="mb-6 border-l-2 border-ok bg-ok/8 px-4 py-3 text-sm text-ink-2">
            {aviso}
          </div>
        )}

        {trazidos > 0 && (
          <div className="mb-6 border-l-2 border-ok bg-ok/8 px-4 py-3 text-sm text-ink-2">
            Trouxemos <strong className="text-off">{trazidos}</strong>{" "}
            {trazidos === 1 ? "lead já abordado" : "leads já abordados"} que
            estavam guardados neste navegador, com o histórico deles. Agora a
            lista é da sua conta e acompanha você em qualquer aparelho. Os leads
            que ainda não tinham contato não vieram: a busca foi corrigida e
            refazê-la leva segundos.
          </div>
        )}

        {origem === "osm" && vista === "leads" && (
          <div className="mb-6 border-l-2 border-ok bg-ok/8 px-4 py-3 text-sm text-ink-2">
            Empresas reais do{" "}
            <strong className="text-off">OpenStreetMap</strong> e da{" "}
            <strong className="text-off">Geoapify</strong>, ambas de graça e sem
            cartão. A cobertura é bem menor que a do Google Places: muitos
            negócios não estão mapeados e a maioria não tem telefone cadastrado.
          </div>
        )}

        {origem === "exemplo" && vista === "leads" && (
          <div className="mb-6 border-l-2 border-warn bg-warn/8 px-4 py-3 text-sm text-warn">
            Dados de demonstração: inventados, com telefones inválidos. Nem o
            Google nem o OpenStreetMap devolveram resultado para esta busca.
            Não ficam salvos na sua conta e somem ao recarregar a página.
          </div>
        )}

        {/* A troca de `key` faz o React remontar: a vista nova entra com
            fade e sobe 8px.

            Aqui havia um <AnimatePresence mode="wait"> para a vista antiga
            sair antes de a nova entrar. Ele SEGURAVA a antiga e nunca
            montava a próxima — clicar numa aba parecia não fazer nada, e a
            tela só trocava quando outra coisa forçava re-render (abrir um
            modal, por exemplo). Não reintroduzir sem testar a troca de aba
            clicando de verdade. */}
        <motion.div
          key={vista}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            // O CSS zera animação, mas o framer-motion escreve transform
            // inline, que vence folha de estilo. Sem cortar aqui também, a
            // vista continuaria subindo 8px a cada troca de aba.
            duration: config.reduzirMovimento ? 0 : DUR.state,
            ease: EASE_GLASS,
          }}
        >
          {vista === "dashboard" && (
            <section className="pb-8">
              <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_360px]">
                <div>
                  <span className="glass glass-d inline-flex items-center gap-3 rounded-full px-5 py-2.5 text-[0.8125rem] text-off/75">
                    <span className="relative flex h-1.5 w-1.5">
                      <span className="animate-pulse-dot absolute inline-flex h-full w-full rounded-full bg-accent-lit" />
                      <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-accent-lit" />
                    </span>
                    {leads.length > 0
                      ? `${leads.length} negócios na sua lista`
                      : "Nenhum lead ainda"}
                  </span>

                  <h1 className="h-section mt-7 font-light tracking-tight">
                    Encontrar, filtrar,
                    <br />
                    contatar<span className="text-accent">.</span>
                  </h1>

                  <p className="mt-6 max-w-lg text-body text-ink-2">
                    Escolha o nicho e a região. O sistema abre o site de cada
                    negócio, mede o que está quebrado, e monta a mensagem no
                    canal que aquele negócio realmente tem.
                  </p>

                  <div className="mt-9 flex flex-wrap gap-3">
                    <button
                      onClick={() => setVista("gerar")}
                      className="group relative overflow-hidden rounded-btn bg-accent-cta px-7 py-3.5 text-[0.9375rem] font-medium text-white transition-colors duration-[280ms] hover:bg-accent-deep"
                    >
                      <span className="sheen-sweep" />
                      <span className="relative">Gerar lista</span>
                    </button>
                    <button
                      onClick={() => setImportando(true)}
                      className="glass glass-d rounded-btn px-7 py-3.5 text-[0.9375rem] text-off/90 transition hover:text-off"
                    >
                      Importar lista
                    </button>
                  </div>
                </div>

                {/* Painel de vidro com a marca: é o que o site usa no topo,
                    e é o que faz a coluna direita deixar de ser vazio. */}
                <motion.div
                  initial={{ opacity: 0, y: 40, filter: "blur(10px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  transition={{ duration: 1.2, delay: 0.25, ease: EASE_GLASS }}
                  className="glass glass-d glass-fringe relative mx-auto hidden aspect-square w-full max-w-[360px] rounded-panel lg:block"
                >
                  <div className="absolute inset-0 grid place-items-center">
                    <VoultMark className="h-[42%] text-accent" />
                  </div>
                  <span className="wordmark absolute bottom-9 left-1/2 -translate-x-1/2 text-[0.6875rem] text-off/50">
                    Voult
                  </span>
                </motion.div>
              </div>

              <div className="mt-16">
                <Resumo
                  leads={leads}
                  historico={historico}
                  desempenho={inicial.desempenho}
                />
              </div>

              <div className="mt-8 grid gap-4 sm:grid-cols-2">
                {(
                  [
                    [
                      "WhatsApp",
                      config.whatsappProprio,
                      config.whatsappProprio
                        ? "Número configurado"
                        : "Não configurado",
                    ],
                    [
                      "Instagram",
                      config.instagramUsername,
                      config.instagramUsername
                        ? `@${config.instagramUsername}`
                        : "Não conectado",
                    ],
                  ] as const
                ).map(([nome, ligado, detalhe]) => (
                  <button
                    key={nome}
                    onClick={() => setVista("canais")}
                    className="painel px-6 py-5 text-left"
                  >
                    <span className="text-label text-ink-3 uppercase">
                      Canal
                    </span>
                    <span className="mt-2 flex items-center gap-2.5">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${ligado ? "bg-ok" : "bg-ink-3"}`}
                      />
                      <span className="text-[0.9375rem] font-medium">
                        {nome}
                      </span>
                    </span>
                    <span className="mt-1.5 block text-sm text-ink-3">
                      {detalhe}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {vista === "gerar" && (
            <GerarLista
              busca={busca}
              carregando={carregando}
              progresso={progresso}
              onMudar={atualizarBusca}
              onBuscar={buscar}
              onImportar={() => setImportando(true)}
            />
          )}

          {vista === "leads" && (
            <section>
              <div className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-white/10 pb-4">
                <h1 className="text-3xl font-light tracking-tight">Leads</h1>
                <span className="tabular text-sm text-ink-3">
                  {visiveis.length} de {leads.length}
                </span>
                <span className="text-sm text-ink-3">
                  {analisando > 0 && (
                    <span className="flex items-center gap-2 text-accent-lit">
                      <span className="animate-pulse-dot h-1.5 w-1.5 rounded-full bg-accent-lit" />
                      analisando {analisando}{" "}
                      {analisando === 1 ? "site" : "sites"}
                    </span>
                  )}
                </span>
                <span className="flex-1" />
                <button
                  onClick={() => setSoSemSite((v) => !v)}
                  className={`rounded-btn border px-3 py-1.5 text-sm transition ${
                    soSemSite
                      ? "border-accent bg-accent/12"
                      : "border-white/10 text-ink-3 hover:text-off"
                  }`}
                >
                  Só sem site
                </button>
                {/* Só aparece quando há alguém esperando. Botão que vive
                    marcando zero vira paisagem e para de ser lido. */}
                {aguardandoRetorno > 0 && (
                  <button
                    onClick={() => {
                      setSoParaRetornar((v) => !v);
                      setSoRetornoPorEmail(false);
                    }}
                    className={`rounded-btn border px-3 py-1.5 text-sm transition ${
                      soParaRetornar
                        ? "border-accent bg-accent/12"
                        : "border-white/10 text-ink-3 hover:text-off"
                    }`}
                    title={`Contatados há ${DIAS_PARA_RETORNAR} dias ou mais que ainda não responderam. Os mais antigos primeiro.`}
                  >
                    Para retornar ({aguardandoRetorno})
                  </button>
                )}
                <button
                  onClick={() => setEscondeTratados((v) => !v)}
                  className={`rounded-btn border px-3 py-1.5 text-sm transition ${
                    escondeTratados
                      ? "border-accent bg-accent/12"
                      : "border-white/10 text-ink-3 hover:text-off"
                  }`}
                >
                  Esconder tratados
                </button>
                {quantosForaDoPerfil > 0 && (
                  <button
                    onClick={() => setMostrarForaDoPerfil((v) => !v)}
                    className={`rounded-btn border px-3 py-1.5 text-sm transition ${
                      mostrarForaDoPerfil
                        ? "border-accent bg-accent/12"
                        : "border-white/10 text-ink-3 hover:text-off"
                    }`}
                    title="Leads que entraram antes dos filtros e que hoje seriam descartados: rede, franquia, instituição. Nada foi apagado."
                  >
                    {mostrarForaDoPerfil ? "Esconder" : "Mostrar"} fora do perfil ({quantosForaDoPerfil})
                  </button>
                )}
                {leads.length > 0 && (
                  <button
                    onClick={() => baixarCSV(visiveis)}
                    className="rounded-btn border border-white/10 px-3 py-1.5 text-sm text-ink-3 transition hover:border-white/25 hover:text-off"
                    title="Exporta o que está na tela, com os filtros aplicados"
                  >
                    Exportar CSV
                  </button>
                )}
              </div>

              {/* Para hoje: ver o comentário de `quebradosSemMensagem`. A
                  linha do WhatsApp aparece mesmo sem retorno esperando:
                  ver `semRespostaNoWhatsapp`. */}
              {(aguardandoRetorno > 0 ||
                quebradosSemMensagem > 0 ||
                whatsSemResposta.mensagens > 0) && (
                <div className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-btn border border-accent/30 bg-accent/5 px-4 py-3 text-sm">
                  {(aguardandoRetorno > 0 || quebradosSemMensagem > 0) && (
                    <span className="text-ink-2">Para hoje:</span>
                  )}
                  {retornosQuebrados > 0 && (
                    <>
                      <button
                        onClick={() => {
                          setSoParaRetornar(true);
                          setSoSiteQuebrado(true);
                          setSoRetornoPorEmail(false);
                        }}
                        className="font-medium text-accent-lit underline underline-offset-2 transition hover:text-off"
                      >
                        {retornosQuebrados}{" "}
                        {retornosQuebrados === 1
                          ? "retorno com o site quebrado"
                          : "retornos com o site quebrado"}
                      </button>
                      <span className="text-ink-3">·</span>
                    </>
                  )}
                  {aguardandoRetorno > 0 && (
                    <button
                      onClick={() => {
                        setSoParaRetornar(true);
                        setSoSiteQuebrado(false);
                        setSoRetornoPorEmail(false);
                      }}
                      className="text-accent-lit underline underline-offset-2 transition hover:text-off"
                    >
                      {aguardandoRetorno}{" "}
                      {aguardandoRetorno === 1 ? "retorno esperando" : "retornos esperando"}
                    </button>
                  )}
                  {retornosPorEmail > 0 && (
                    <>
                      <span className="text-ink-3">·</span>
                      <button
                        onClick={() => {
                          setSoRetornoPorEmail(true);
                          setSoParaRetornar(false);
                          setSoSiteQuebrado(false);
                        }}
                        className="text-accent-lit underline underline-offset-2 transition hover:text-off"
                        title="Esperam retorno no WhatsApp e têm um e-mail que nunca recebeu nada. Trocar de canal chega em quem ignorou o WhatsApp, e o e-mail não pesa no limite dele. No card, use o botão de e-mail."
                      >
                        {retornosPorEmail}{" "}
                        {retornosPorEmail === 1 ? "pode ir por e-mail" : "podem ir por e-mail"}
                      </button>
                    </>
                  )}
                  {aguardandoRetorno > 0 && quebradosSemMensagem > 0 && (
                    <span className="text-ink-3">·</span>
                  )}
                  {quebradosSemMensagem > 0 && (
                    <button
                      onClick={() => {
                        setSoSiteQuebrado(true);
                        setSoParaRetornar(false);
                        setSoRetornoPorEmail(false);
                        setEscondeTratados(true);
                      }}
                      className="text-accent-lit underline underline-offset-2 transition hover:text-off"
                    >
                      {quebradosSemMensagem} com o site quebrado, ainda sem
                      mensagem
                    </button>
                  )}
                  {(soParaRetornar || soSiteQuebrado || soRetornoPorEmail) && (
                    <button
                      onClick={() => {
                        setSoParaRetornar(false);
                        setSoSiteQuebrado(false);
                        setSoRetornoPorEmail(false);
                      }}
                      className="ml-auto text-xs text-ink-3 transition hover:text-off"
                    >
                      Ver todos
                    </button>
                  )}
                  {whatsSemResposta.mensagens > 0 && (
                    <p
                      className={`w-full text-xs ${whatsNoAviso ? "text-warn" : "text-ink-3"}`}
                      title="Desde outubro de 2025 o WhatsApp limita por mês as mensagens para quem não responde. O número não é público; perto dele, o WhatsApp mostra um contador no topo da conversa. Quem respondeu sai desta conta quando é marcado aqui."
                    >
                      WhatsApp, últimos {JANELA_LIMITE_WHATSAPP_DIAS} dias:{" "}
                      {whatsSemResposta.conversas}{" "}
                      {whatsSemResposta.conversas === 1 ? "conversa" : "conversas"} sem
                      resposta, com {whatsSemResposta.mensagens}{" "}
                      {whatsSemResposta.mensagens === 1 ? "mensagem" : "mensagens"}.
                      {whatsNoAviso &&
                        " O WhatsApp limita isso por mês. Confira se ele mostra um contador ao abrir conversa com número novo, marque quem respondeu e mande por e-mail os retornos que puder."}
                    </p>
                  )}
                </div>
              )}

              {/* ═══════════════════════════════════════════════════════
                  OS FILTROS DA LISTA
                  ═══════════════════════════════════════════════════════

                  Cidade e segmento saem do que ELE tem, não de uma lista
                  fixa: quem nunca buscou em Pelotas não precisa ver
                  Pelotas na caixa. */}
              {leads.length > 0 && (
                <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <input
                    value={filtroTexto}
                    onChange={(e) => setFiltroTexto(e.target.value)}
                    placeholder="Procurar pelo nome"
                    className="campo w-full"
                  />
                  <select
                    value={filtroCidade}
                    onChange={(e) => setFiltroCidade(e.target.value)}
                    className="campo w-full"
                  >
                    <option value="todas">
                      Todas as cidades ({cidadesNaLista.length})
                    </option>
                    {cidadesNaLista.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <select
                    value={filtroSegmento}
                    onChange={(e) => setFiltroSegmento(e.target.value)}
                    className="campo w-full"
                  >
                    <option value="todos">
                      Todos os segmentos ({segmentosNaLista.length})
                    </option>
                    {segmentosNaLista.map((s) => (
                      <option key={s} value={s}>
                        {segmentoEmPortugues(s)}
                      </option>
                    ))}
                  </select>
                  <select
                    value={filtroCanal}
                    onChange={(e) =>
                      setFiltroCanal(e.target.value as CanalId | "todos")
                    }
                    className="campo w-full"
                  >
                    <option value="todos">Qualquer canal</option>
                    <option value="whatsapp">Só com WhatsApp</option>
                    <option value="instagram">Só com Instagram</option>
                    <option value="email">Só com e-mail</option>
                  </select>
                </div>
              )}

              {visiveis.length === 0 ? (
                <p className="py-16 text-center text-sm text-ink-3">
                  {leads.length === 0
                    ? "Nenhum lead ainda. Gere uma lista ou importe a sua."
                    : "Nenhum lead com os filtros atuais."}
                </p>
              ) : (
                <>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {visiveis.map((lead) => (
                      <CardLead
                        key={lead.negocio.placeId}
                        lead={lead}
                        onProspectar={(canal) =>
                          setProspectando({ lead, canal })
                        }
                        onNumeroVazio={() =>
                          marcarCanal(
                            lead.negocio.placeId,
                            "whatsapp",
                            "numero_vazio",
                          )
                        }
                        onMarcarStatus={(canal, status) =>
                          marcarCanal(lead.negocio.placeId, canal, status)
                        }
                      />
                    ))}
                  </div>

                  {/* A licença ODbL do OpenStreetMap exige crédito visível. */}
                  {origem === "osm" && (
                    <p className="mt-8 text-xs text-ink-3">
                      Dados ©{" "}
                      <a
                        href="https://www.openstreetmap.org/copyright"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline transition hover:text-off"
                      >
                        colaboradores do OpenStreetMap
                      </a>
                      , sob licença ODbL.
                    </p>
                  )}
                </>
              )}
            </section>
          )}

          {vista === "premium" && <LeadsPremium />}
          {vista === "historico" && <Historico registros={historico} />}

          {vista === "canais" && (
            <Canais config={config} onMudar={atualizarConfig} />
          )}

          {vista === "config" && (
            <Configuracoes config={config} onMudar={atualizarConfig} />
          )}
        </motion.div>
      </main>

      {importando && (
        <ModalImportar
          cidadePadrao={busca.cidade}
          ufPadrao={busca.uf}
          onFechar={() => setImportando(false)}
          onImportar={importar}
        />
      )}

      {/* ═══════════════════════════════════════════════════════
          A ESPERA, NO MEIO DA TELA
          ═══════════════════════════════════════════════════════

          Três condições, e cada uma tem um dono diferente: a busca está
          rodando (o sistema), ele não fechou esta (o momento), e a conta
          quer ver isto (a preferência, nas Configurações).

          Fica fora do <main> de propósito: é sobreposição, cobre o painel
          inteiro e desfoca o que está atrás. */}
      {carregando && !escondeuCarregamento && config.mostrarCarregamento && (
        <SobreposicaoCarregando
          titulo={
            progresso && progresso.achados > 0
              ? `${progresso.achados} ${progresso.achados === 1 ? "empresa encontrada" : "empresas encontradas"}`
              : "Procurando os negócios"
          }
          detalhe={
            progresso && progresso.rodada > 1
              ? `Rodada ${progresso.rodada}, continuando de onde parou, até chegar em ${busca.quantidade}.`
              : "A IA amplia o nicho para os vizinhos e o mapa é varrido inteiro. Depois o site de cada empresa é aberto para achar o WhatsApp."
          }
          onFechar={() => setEscondeuCarregamento(true)}
        />
      )}

      {/* Quem já respondeu abre a conversa até o fechamento, e não uma
          mensagem de primeiro contato de novo (25/09/2026). */}
      {prospectando && emConversa(prospectando.lead.canais[prospectando.canal]?.status) && (
        <ModalConversa
          lead={prospectando.lead}
          canal={prospectando.canal}
          remetente={config.remetente}
          empresa={config.empresa}
          onFechar={() => setProspectando(null)}
          onMarcarStatus={(canal, status) => {
            marcarCanal(prospectando.lead.negocio.placeId, canal, status);
            setProspectando(null);
          }}
        />
      )}

      {prospectando && !emConversa(prospectando.lead.canais[prospectando.canal]?.status) && (
        <ModalContato
          lead={prospectando.lead}
          canal={prospectando.canal}
          remetente={config.remetente}
          empresa={config.empresa}
          profissao={config.profissao}
          servico={config.servico}
          onFechar={() => setProspectando(null)}
          onContatado={(canal) => {
            marcarCanal(
              prospectando.lead.negocio.placeId,
              canal,
              "contato_iniciado",
            );
            setProspectando(null);
          }}
          onRetornoEnviado={(canal, numero) => {
            marcarRetorno(prospectando.lead.negocio.placeId, canal, numero);
            setProspectando(null);
          }}
          onMarcarStatus={(canal, status) => {
            marcarCanal(prospectando.lead.negocio.placeId, canal, status);
            setProspectando(null);
          }}
        />
      )}
    </div>
  );
}
