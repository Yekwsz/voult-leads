/// O nome pelo qual o lugar é chamado: a parte antes de " - ", " | " ou
/// " – ", quando essa parte não fica curta demais para identificar o lugar.
///
/// Mora num arquivo próprio porque é usado no servidor (a mensagem da IA)
/// e no navegador (a mensagem de retorno), e o arquivo da IA não deve ir
/// para o navegador com o prompt inteiro dentro.
export function nomeCurto(nome: string): string {
  // ".Venturini Advogados" e "👨‍⚕️ Dr Carlos": o cadastro às vezes traz
  // ponto ou emoji na frente, para aparecer primeiro numa lista.
  const semEnfeite = nome.replace(/^[^\p{L}\p{N}]+/u, "").trim() || nome.trim();
  const primeiro = semEnfeite.split(/\s+[-–—|]\s+/)[0]?.trim() ?? semEnfeite;
  return primeiro.length >= 3 ? primeiro : semEnfeite;
}
