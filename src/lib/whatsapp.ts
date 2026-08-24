/// Normaliza telefone brasileiro para o formato que o wa.me aceita: 55 + DDD + número.
/// Retorna null quando o que sobrou não pode ser um celular brasileiro.
export function normalizarTelefone(bruto: string | null): string | null {
  if (!bruto) return null;

  let digitos = bruto.replace(/\D/g, "");

  if (digitos.startsWith("55") && digitos.length >= 12) {
    digitos = digitos.slice(2);
  }
  if (digitos.length === 10 || digitos.length === 11) {
    return `55${digitos}`;
  }
  return null;
}

/// Celular brasileiro tem 9 dígitos após o DDD e começa com 9.
export function pareceCelular(bruto: string | null): boolean {
  const normalizado = normalizarTelefone(bruto);
  if (!normalizado) return false;
  const semPais = normalizado.slice(2);
  return semPais.length === 11 && semPais[2] === "9";
}

export function linkWhatsapp(
  telefone: string | null,
  mensagem: string,
): string | null {
  const numero = normalizarTelefone(telefone);
  if (!numero) return null;
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensagem)}`;
}

export function formatarTelefone(bruto: string | null): string {
  const normalizado = normalizarTelefone(bruto);
  if (!normalizado) return bruto ?? "—";
  const ddd = normalizado.slice(2, 4);
  const resto = normalizado.slice(4);
  const meio = resto.length === 9 ? resto.slice(0, 5) : resto.slice(0, 4);
  const fim = resto.length === 9 ? resto.slice(5) : resto.slice(4);
  return `(${ddd}) ${meio}-${fim}`;
}
