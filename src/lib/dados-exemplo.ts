import type { Negocio } from "./tipos";

/// Dados FICTÍCIOS, usados só enquanto GOOGLE_PLACES_API_KEY não está configurada.
/// Telefones são propositalmente inválidos para nunca abrir conversa com alguém real.
export function negociosExemplo(categoria: string, cidade: string, uf: string): Negocio[] {
  const modelos = [
    { sufixo: "Centro", site: null, nota: 4.8, avaliacoes: 132 },
    { sufixo: "Bairro Marechal", site: null, nota: 4.6, avaliacoes: 87 },
    { sufixo: "Nossa Senhora das Graças", site: "https://exemplo-sem-https.invalid", nota: 4.9, avaliacoes: 210 },
    { sufixo: "Igara", site: null, nota: 4.4, avaliacoes: 45 },
    { sufixo: "Mathias Velho", site: "https://example.com", nota: 4.2, avaliacoes: 61 },
    { sufixo: "Rio Branco", site: null, nota: 5.0, avaliacoes: 18 },
    { sufixo: "Guajuviras", site: null, nota: 4.7, avaliacoes: 96 },
    { sufixo: "Niterói", site: "https://exemplo-fora-do-ar.invalid", nota: 4.1, avaliacoes: 33 },
  ];

  const chaveNicho = categoria.toLowerCase().replace(/\s+/g, "-");

  return modelos.map((m, i) => ({
    placeId: `exemplo-${chaveNicho}-${i}`,
    nome: `${categoria} ${m.sufixo} (EXEMPLO)`,
    endereco: `Rua Fictícia, ${100 + i * 37} — ${m.sufixo}, ${cidade}`,
    cidade,
    uf,
    telefone: `51 99999-000${i}`,
    site: m.site,
    nota: m.nota,
    totalAvaliacoes: m.avaliacoes,
    categoria,
  }));
}
