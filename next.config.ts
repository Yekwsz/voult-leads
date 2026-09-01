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
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: seguranca }];
  },
};

export default nextConfig;
