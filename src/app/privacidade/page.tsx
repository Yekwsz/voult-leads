import type { Metadata } from "next";
import Link from "next/link";
import { VoultMark } from "@/components/VoultMark";

/// ══════════════════════════════════════════════════════════════
///  POLÍTICA DE PRIVACIDADE DO VOULT LEADS
/// ══════════════════════════════════════════════════════════════
///
///  Pública, sem login. Existe por dois motivos: quem cria conta tem
///  direito de saber o que acontece com os dados dela, e as empresas que
///  aparecem nas buscas também.
///
///  Tudo aqui foi conferido no código antes de escrever. Ficaram de fora
///  duas integrações que existem no código mas não estão ligadas em
///  produção, porque falta a chave no painel da Vercel: a conexão com o
///  Instagram e o Google Places. PENDENTE: quando alguma delas for ligada,
///  ela entra na seção de prestadores.
///
///  A política do site institucional é outra, em voult.net.br/privacidade,
///  e cobre o atendimento pelo WhatsApp.

export const metadata: Metadata = {
  title: "Política de Privacidade | VOULT Leads",
  description:
    "Como o VOULT Leads usa os dados de quem tem conta e das empresas que aparecem nas buscas.",
};

const ATUALIZADA_EM = "14 de setembro de 2026";

type Bloco = string | { lista: readonly string[] };

const SECOES: ReadonlyArray<{ titulo: string; blocos: readonly Bloco[] }> = [
  {
    titulo: "Quem somos",
    blocos: [
      "O VOULT Leads é uma ferramenta da VOULT, estúdio de tecnologia de Canoas, no Rio Grande do Sul. Ela ajuda a encontrar negócios locais, analisar o site de cada um e preparar a mensagem de contato.",
      "O responsável pelo tratamento dos dados descritos aqui é o Pietro, responsável pela VOULT. Qualquer assunto sobre dados pode ser tratado pelo WhatsApp +55 51 99507-6377.",
    ],
  },
  {
    titulo: "Dados de quem tem conta",
    blocos: [
      "Para criar a conta pedimos nome, e-mail, WhatsApp e senha. A senha é guardada de forma criptografada pelo serviço de login, e nem a VOULT consegue lê-la.",
      "Enquanto você usa a ferramenta, ficam salvos na sua conta as buscas que você fez, os leads que você guardou e o andamento de cada contato. Algumas preferências de tela ficam só no seu navegador.",
      "O login usa cookies de sessão, que servem apenas para manter você conectado. A ferramenta não usa cookies de publicidade nem ferramenta de análise de visitas.",
    ],
  },
  {
    titulo: "Dados das empresas que aparecem nas buscas",
    blocos: [
      "As buscas mostram informação que o próprio negócio publicou para ser encontrado: nome, telefone comercial, endereço, site, e-mail e perfil do Instagram divulgados no site dele.",
      "Essa informação vem de fontes públicas: a base aberta do OpenStreetMap, o serviço de mapas Geoapify e o site da própria empresa. A ferramenta também abre o site da empresa para medir problemas técnicos, como lentidão ou página quebrada.",
      "Nenhum contato é inventado ou deduzido. Quando uma empresa não publicou telefone ou e-mail, ela aparece sem telefone ou sem e-mail.",
    ],
  },
  {
    titulo: "Para que usamos",
    blocos: [
      {
        lista: [
          "Manter a sua conta e o seu acesso.",
          "Mostrar negócios que combinam com a sua busca, com o diagnóstico do site de cada um.",
          "Guardar os seus leads e o andamento dos seus contatos.",
          "Sugerir o texto da mensagem de abordagem.",
        ],
      },
      "A ferramenta não envia mensagem para ninguém. Todo contato com uma empresa é feito por você, pela sua conta de WhatsApp ou e-mail.",
    ],
  },
  {
    titulo: "Inteligência artificial",
    blocos: [
      "Usamos um serviço de inteligência artificial do Google para entender o ramo que você digitou na busca e para escrever uma observação sobre o site de cada empresa. Esse serviço recebe o termo da busca e informações públicas da empresa. Ele não recebe o seu nome, e-mail, WhatsApp nem senha.",
    ],
  },
  {
    titulo: "Base legal",
    blocos: [
      {
        lista: [
          "Dados de quem tem conta: execução do contrato de uso da ferramenta, previsto no artigo 7º, inciso V, da LGPD.",
          "Dados públicos das empresas: legítimo interesse, previsto no artigo 7º, inciso IX, e respeitando a finalidade para a qual eles foram publicados, conforme o artigo 7º, parágrafo 4º.",
        ],
      },
    ],
  },
  {
    titulo: "Com quem compartilhamos",
    blocos: [
      "A VOULT não vende, não aluga e não repassa dados para ninguém usar por conta própria. Os dados passam só pelos prestadores que fazem a ferramenta funcionar:",
      {
        lista: [
          "Supabase, que guarda as contas, o login e os leads salvos.",
          "Vercel, que hospeda a ferramenta.",
          "Google, no serviço de inteligência artificial.",
          "Geoapify e OpenStreetMap, que recebem o termo e a cidade da busca para devolver os negócios.",
        ],
      },
      "Alguns desses prestadores processam dados fora do Brasil. Os dados também podem ser informados a autoridades quando a lei exigir.",
    ],
  },
  {
    titulo: "Responsabilidade de quem usa",
    blocos: [
      "Quem usa o VOULT Leads para contatar empresas é responsável pela forma como faz esse contato. Isso inclui respeitar a LGPD e atender na hora quem pedir para não receber mais mensagens.",
    ],
  },
  {
    titulo: "Por quanto tempo guardamos",
    blocos: [
      "Os dados da conta e os leads salvos ficam guardados enquanto a conta existir. Quando você pede a exclusão da conta, eles são apagados, exceto o que a lei obrigar a manter.",
    ],
  },
  {
    titulo: "Os seus direitos",
    blocos: [
      "Pela LGPD, você pode pedir confirmação e acesso aos seus dados, correção, anonimização, bloqueio ou eliminação, portabilidade, informação sobre com quem eles foram compartilhados, e se opor a um tratamento feito por legítimo interesse.",
      "Se a sua empresa aparece nas buscas e você prefere que ela não apareça, também pode pedir a remoção.",
      "Para qualquer pedido, mande uma mensagem no WhatsApp +55 51 99507-6377. Você também pode reclamar à Autoridade Nacional de Proteção de Dados, a ANPD.",
    ],
  },
  {
    titulo: "Mudanças nesta política",
    blocos: [
      "Quando a forma de usar dados mudar, esta página muda junto, e a data de atualização no topo é trocada.",
    ],
  },
];

function Conteudo({ bloco }: { bloco: Bloco }) {
  if (typeof bloco === "string") {
    return <p className="text-sm leading-relaxed text-ink-2 md:text-body">{bloco}</p>;
  }
  return (
    <ul className="space-y-3">
      {bloco.lista.map((item) => (
        <li
          key={item}
          className="relative pl-5 text-sm leading-relaxed text-ink-2 before:absolute before:left-0 before:top-[0.75em] before:h-px before:w-2.5 before:bg-accent md:text-body"
        >
          {item}
        </li>
      ))}
    </ul>
  );
}

/// Sem o `<Fundo />` animado das outras telas: é documento para ler, e
/// precisa abrir inteiro mesmo para quem só baixa o HTML, como o robô do
/// Google que confere a política antes de aprovar um app.
export default function Privacidade() {
  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-16 md:py-24">
      <Link href="/" aria-label="VOULT Leads, início" className="inline-block">
        <VoultMark className="h-9 text-ink-3" />
      </Link>

      <p className="text-label mt-10 text-ink-3 uppercase">VOULT Leads</p>
      <h1 className="mt-3 text-3xl font-medium text-off md:text-4xl">Política de Privacidade</h1>
      <p className="mt-4 text-sm leading-relaxed text-ink-2 md:text-body">
        Esta página explica quais dados o VOULT Leads usa, de onde eles vêm, para que servem, com
        quem são compartilhados e como pedir acesso, correção ou exclusão. Ela segue a Lei Geral de
        Proteção de Dados, a Lei nº 13.709/2018.
      </p>
      <p className="mt-3 text-xs text-ink-3">Última atualização: {ATUALIZADA_EM}</p>

      <div className="mt-14 space-y-12">
        {SECOES.map((secao, i) => (
          <section key={secao.titulo}>
            <h2 className="text-lg font-medium text-off md:text-xl">
              {i + 1}. {secao.titulo}
            </h2>
            <div className="mt-4 space-y-4">
              {secao.blocos.map((bloco, j) => (
                <Conteudo key={j} bloco={bloco} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}
