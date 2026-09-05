import type { Metadata } from "next";
import { Inter_Tight } from "next/font/google";
import "./globals.css";

/// Mesma fonte do site da VOULT (voult/src/lib/fonts.ts).
const displayFont = Inter_Tight({
  subsets: ["latin"],
  weight: ["300", "400", "500", "700"],
  display: "swap",
  variable: "--font-display",
});

export const metadata: Metadata = {
  title: "VOULT Leads",
  description: "Encontrar, diagnosticar e abordar negócios locais.",
  // ═══════════════════════════════════════════════════════════
  //  ESTA FERRAMENTA NÃO É PARA SER ACHADA NO GOOGLE
  // ═══════════════════════════════════════════════════════════
  //
  //  A partir do momento em que sobe para `leads.voult.net.br`, a tela
  //  de login fica pública, e sem isto o Google indexa. Duas razões para
  //  não deixar: ninguém procura por ela, e uma ferramenta de
  //  prospecção indexada é convite para curiosidade de concorrente e
  //  para tentativa de cadastro de quem não deveria.
  //
  //  A conta em si continua protegida por login; isto só evita que a
  //  porta apareça no mapa.
  robots: { index: false, follow: false },
  // O ícone da aba não é declarado aqui de propósito: `icon.svg` e
  // `apple-icon.png` moram em `src/app/` e o Next os liga sozinho, com
  // a impressão digital no nome do arquivo, que resolve o cache do
  // navegador. Declarar à mão aqui atrapalharia isso.
  //
  // Os dois são cópia do site (voult/public/), e não desenho novo: o
  // ícone tem que ser o MESMO nos dois lugares. Até agora a aba mostrava
  // o logotipo do Next.js, que veio com o projeto e nunca foi trocado.
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${displayFont.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
