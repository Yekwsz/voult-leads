import type { AlvoBusca, CanalId, Lead, RegistroHistorico } from "./tipos";

/// ══════════════════════════════════════════════════════════════
///  ONDE OS DADOS MORAM HOJE
/// ══════════════════════════════════════════════════════════════
///
///  No navegador, em localStorage. Isso é a fase de uso próprio.
///
///  O formato aqui é o MESMO das tabelas do `prisma/schema.prisma`, de
///  propósito: quando o projeto Supabase existir, cada função destas vira
///  uma chamada ao banco e nada mais no aplicativo precisa mudar.
///
///  Limitação real, que não dá para esconder: dados em localStorage ficam
///  presos a um navegador, somem se o usuário limpar o site, e não existem
///  para um segundo dispositivo. Não serve para vender assinatura.

const CHAVE_LEADS = "voult-leads:leads";
const CHAVE_HISTORICO = "voult-leads:historico";
const CHAVE_BUSCA = "voult-leads:busca";
const CHAVE_CONFIG = "voult-leads:config";

function ler<T>(chave: string, padrao: T): T {
  if (typeof window === "undefined") return padrao;
  try {
    const bruto = localStorage.getItem(chave);
    return bruto === null ? padrao : (JSON.parse(bruto) as T);
  } catch {
    return padrao;
  }
}

function gravar(chave: string, valor: unknown) {
  try {
    localStorage.setItem(chave, JSON.stringify(valor));
  } catch {
    // Cota estourada: a sessão continua, mas nada novo é persistido.
  }
}

// ── Leads ─────────────────────────────────────────────────────

export function carregarLeads(): Lead[] {
  const bruto = ler<unknown>(CHAVE_LEADS, []);
  return Array.isArray(bruto) ? (bruto as Lead[]) : [];
}

export function salvarLeads(leads: Lead[]) {
  gravar(CHAVE_LEADS, leads);
}

// ── Histórico ─────────────────────────────────────────────────

export function carregarHistorico(): RegistroHistorico[] {
  const bruto = ler<unknown>(CHAVE_HISTORICO, []);
  return Array.isArray(bruto) ? (bruto as RegistroHistorico[]) : [];
}

export function salvarHistorico(registros: RegistroHistorico[]) {
  gravar(CHAVE_HISTORICO, registros);
}

// ── Última busca ──────────────────────────────────────────────

export type Busca = {
  cidade: string;
  uf: string;
  nichos: string[];
  quantidade: number;
  alvo: AlvoBusca;
};

export const BUSCA_VAZIA: Busca = {
  cidade: "",
  uf: "",
  nichos: [],
  quantidade: 20,
  alvo: "qualquer",
};

export function carregarBusca(): Busca {
  const bruto = ler<Partial<Busca>>(CHAVE_BUSCA, {});
  return {
    cidade: typeof bruto.cidade === "string" ? bruto.cidade : "",
    uf: typeof bruto.uf === "string" ? bruto.uf : "",
    nichos: Array.isArray(bruto.nichos)
      ? bruto.nichos.filter((n) => typeof n === "string")
      : [],
    quantidade: typeof bruto.quantidade === "number" ? bruto.quantidade : 20,
    alvo: bruto.alvo ?? "qualquer",
  };
}

export function salvarBusca(busca: Busca) {
  gravar(CHAVE_BUSCA, busca);
}

// ── Configuração do usuário ───────────────────────────────────

export type Config = {
  /// Nome que assina as mensagens.
  remetente: string;
  /// Número do próprio usuário. Ver a nota em ConectarCanais: não existe
  /// OAuth de WhatsApp pessoal — o "conectar" aqui é cadastrar e validar.
  whatsappProprio: string;
  /// Preenchido pelo retorno do OAuth do Instagram, nunca digitado à mão.
  instagramUsername: string | null;
  canalPreferido: CanalId | "perguntar";
  /// Modelos editados pelo usuário, por id. Vazio usa o texto padrão.
  modelosCustomizados: Record<string, string>;

  // ── Acessibilidade ──────────────────────────────────────────
  //
  // Escolha explícita, não detecção automática. Uma ferramenta usada por
  // horas seguidas precisa de interruptor que a pessoa controle, e não de
  // um palpite do sistema sobre o que ela precisa.
  //
  // A cor da marca não é ajustável de propósito: contraste e tamanho
  // resolvem leitura, e deixar trocar o laranja desmancharia a identidade.
  tamanhoTexto: TamanhoTexto;
  contrasteAlto: boolean;
  /// Desliga as entradas animadas e a pastilha deslizante das abas.
  reduzirMovimento: boolean;
};

export const TAMANHOS_TEXTO = ["normal", "grande", "maior"] as const;
export type TamanhoTexto = (typeof TAMANHOS_TEXTO)[number];

export const CONFIG_VAZIA: Config = {
  remetente: "",
  whatsappProprio: "",
  instagramUsername: null,
  canalPreferido: "perguntar",
  modelosCustomizados: {},
  tamanhoTexto: "normal",
  contrasteAlto: false,
  reduzirMovimento: false,
};

export function carregarConfig(): Config {
  const bruto = ler<Partial<Config>>(CHAVE_CONFIG, {});
  return {
    remetente: typeof bruto.remetente === "string" ? bruto.remetente : "",
    whatsappProprio:
      typeof bruto.whatsappProprio === "string" ? bruto.whatsappProprio : "",
    instagramUsername:
      typeof bruto.instagramUsername === "string"
        ? bruto.instagramUsername
        : null,
    canalPreferido: bruto.canalPreferido ?? "perguntar",
    modelosCustomizados:
      bruto.modelosCustomizados && typeof bruto.modelosCustomizados === "object"
        ? bruto.modelosCustomizados
        : {},
    // Valor gravado por uma versão anterior pode não existir ou vir com
    // lixo. Sem esta checagem, um `data-texto` inválido no <html> deixaria
    // a pessoa presa num tamanho que nenhum botão desfaz.
    tamanhoTexto: TAMANHOS_TEXTO.includes(bruto.tamanhoTexto as TamanhoTexto)
      ? (bruto.tamanhoTexto as TamanhoTexto)
      : "normal",
    contrasteAlto: bruto.contrasteAlto === true,
    reduzirMovimento: bruto.reduzirMovimento === true,
  };
}

export function salvarConfig(config: Config) {
  gravar(CHAVE_CONFIG, config);
}
