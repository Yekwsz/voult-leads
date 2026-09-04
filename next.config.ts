import type { NextConfig } from "next";

/// ══════════════════════════════════════════════════════════════
///  CABEÇALHOS QUE O NAVEGADOR OBEDECE
/// ══════════════════════════════════════════════════════════════
///
///  Até 2026-09-01 este arquivo estava vazio, e a consequência mais
///  concreta era o clickjacking: sem `X-Frame-Options`, qualquer página
///  pode carregar o painel dentro de um iframe invisível, pôr um botão
///  falso por cima e colher o clique de quem já está logado aqui. O alvo
///  óbvio seria o botão de contatar, que abre conversa em nome dele.
///
///  Também não havia `Referrer-Policy`. Sem ela, ao abrir o site de um
///  lead a partir de um card, a URL completa do painel vai junto no
///  cabeçalho Referer, e quem hospeda o site do lead vê de onde veio a
///  visita.
///
///  Nada disto exige mudança de código: são instruções ao navegador, e
///  ele obedece.
const seguranca = [
  // Impede que o painel seja carregado dentro de iframe de terceiro.
  { key: "X-Frame-Options", value: "DENY" },
  // Mesma coisa, na versão moderna, que os navegadores atuais preferem.
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  // Sem isto o navegador tenta adivinhar o tipo do arquivo e pode
  // executar como script algo que foi servido como texto.
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Ao sair para o site do lead, manda só a origem, nunca o caminho.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Esta ferramenta não usa câmera, microfone nem localização. Dizer
  // isso fecha a porta para qualquer script que tente pedir.
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
  // ═══════════════════════════════════════════════════════════
  //  HTTPS OBRIGATÓRIO, INCLUSIVE NA PRIMEIRA VISITA
  // ═══════════════════════════════════════════════════════════
  //
  //  Sem isto, quem digita "voult.net.br" no navegador faz a primeira
  //  requisição em HTTP puro antes de ser redirecionado. Nessa ida sem
  //  proteção, quem estiver no caminho, num wi-fi de café por exemplo,
  //  lê o cookie de sessão dele e entra na conta.
  //
  //  Um ano de validade, incluindo subdomínios. Não entra `preload` de
  //  propósito: a lista dos navegadores é difícil de desfazer, e isso é
  //  decisão para quando o domínio estiver estável.
  {
    key: "Strict-Transport-Security",
    value: "max-age=31536000; includeSubDomains",
  },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: seguranca }];
  },
};

export default nextConfig;
