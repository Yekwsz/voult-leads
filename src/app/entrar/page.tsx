"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Fundo } from "@/components/Fundo";
import { VoultMark } from "@/components/VoultMark";
import { clienteNavegador } from "@/lib/supabase/navegador";
import { EASE_GLASS } from "@/lib/utils";
import { normalizarTelefone } from "@/lib/whatsapp";

type Modo = "entrar" | "cadastrar";

export default function Entrar() {
  const router = useRouter();
  const [modo, setModo] = useState<Modo>("entrar");
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [senha, setSenha] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const cadastrando = modo === "cadastrar";

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setAviso(null);

    if (cadastrando && normalizarTelefone(whatsapp) === null) {
      setErro("Confira o WhatsApp: precisa de DDD e 8 ou 9 dígitos.");
      return;
    }

    setCarregando(true);
    const supabase = clienteNavegador();

    try {
      if (cadastrando) {
        const { error } = await supabase.auth.signUp({
          email,
          password: senha,
          options: {
            // O gatilho `criar_perfil` no banco copia isto para a tabela
            // `perfis` no instante em que a conta nasce.
            data: { nome, whatsapp: normalizarTelefone(whatsapp) },
            emailRedirectTo: `${window.location.origin}/auth/confirmar`,
          },
        });
        if (error) throw error;
        setAviso(
          "Conta criada. Confira o seu e-mail e clique no link de confirmação para entrar.",
        );
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password: senha,
        });
        if (error) throw error;
        router.push("/");
        router.refresh();
      }
    } catch (e) {
      setErro(
        traduzir(
          e instanceof Error ? e.message : "Não foi possível continuar.",
        ),
      );
    } finally {
      setCarregando(false);
    }
  }

  async function entrarComGoogle() {
    setErro(null);
    const supabase = clienteNavegador();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/confirmar` },
    });
    if (error) setErro(traduzir(error.message));
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center px-5 py-16">
      <Fundo />

      <motion.div
        initial={{ opacity: 0, y: 24, filter: "blur(8px)" }}
        animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
        transition={{ duration: 0.9, ease: EASE_GLASS }}
        className="glass glass-d glass-fringe w-full max-w-md rounded-panel p-8 sm:p-10"
      >
        <div className="flex items-center gap-3">
          <VoultMark className="h-6 text-accent" title="VOULT" />
          <span className="wordmark text-[0.875rem] leading-none">Voult</span>
          <span className="wordmark text-[0.875rem] leading-none text-accent">
            Leads
          </span>
        </div>

        <h1 className="mt-8 text-3xl font-light tracking-tight">
          {cadastrando ? "Criar conta" : "Entrar"}
        </h1>
        <p className="mt-2 text-sm text-ink-2">
          {cadastrando
            ? "Sua lista de leads e o histórico ficam salvos na sua conta."
            : "Bem-vindo de volta."}
        </p>

        <form onSubmit={enviar} className="mt-8 space-y-4">
          {cadastrando && (
            <div>
              <label
                htmlFor="nome"
                className="text-label mb-2 block text-ink-3 uppercase"
              >
                Nome
              </label>
              <input
                id="nome"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                required
                autoComplete="name"
                className="campo w-full"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="email"
              className="text-label mb-2 block text-ink-3 uppercase"
            >
              E-mail
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
              className="campo w-full"
            />
          </div>

          {cadastrando && (
            <div>
              <label
                htmlFor="whatsapp"
                className="text-label mb-2 block text-ink-3 uppercase"
              >
                WhatsApp
              </label>
              <input
                id="whatsapp"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                required
                inputMode="tel"
                placeholder="51 99999-9999"
                autoComplete="tel"
                className="campo w-full"
              />
              <p className="mt-1.5 text-xs text-ink-3">
                É o número que assina as suas mensagens de prospecção.
              </p>
            </div>
          )}

          <div>
            <label
              htmlFor="senha"
              className="text-label mb-2 block text-ink-3 uppercase"
            >
              Senha
            </label>
            <input
              id="senha"
              type="password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              required
              minLength={8}
              autoComplete={cadastrando ? "new-password" : "current-password"}
              className="campo w-full"
            />
            {cadastrando && (
              <p className="mt-1.5 text-xs text-ink-3">
                Mínimo de 8 caracteres.
              </p>
            )}
          </div>

          {erro && (
            <p className="border-l-2 border-accent bg-accent/8 px-4 py-3 text-sm">
              {erro}
            </p>
          )}
          {aviso && (
            <p className="border-l-2 border-ok bg-ok/8 px-4 py-3 text-sm text-ink-2">
              {aviso}
            </p>
          )}

          <button
            type="submit"
            disabled={carregando}
            className="w-full rounded-btn bg-accent-cta px-6 py-3.5 text-[0.9375rem] font-medium text-white transition-colors duration-[280ms] hover:bg-accent-deep disabled:opacity-50"
          >
            {carregando ? "Aguarde…" : cadastrando ? "Criar conta" : "Entrar"}
          </button>
        </form>

        <div className="my-6 flex items-center gap-4">
          <span className="h-px flex-1 bg-white/10" />
          <span className="text-xs text-ink-3">ou</span>
          <span className="h-px flex-1 bg-white/10" />
        </div>

        <button
          onClick={entrarComGoogle}
          className="w-full rounded-btn border border-white/15 px-6 py-3.5 text-[0.9375rem] text-off/90 transition hover:border-white/25 hover:text-off"
        >
          Continuar com o Google
        </button>

        <p className="mt-8 text-center text-sm text-ink-3">
          {cadastrando ? "Já tem conta?" : "Ainda não tem conta?"}{" "}
          <button
            onClick={() => {
              setModo(cadastrando ? "entrar" : "cadastrar");
              setErro(null);
              setAviso(null);
            }}
            /* Medido em 2026-09-01 num viewport de 375px: este botão tinha
               66x20 px. O mínimo da WCAG 2.5.8 é 24x24, e no dedo 20px de
               altura erra muito. O `py-2 -my-2` cresce a área clicável sem
               empurrar o texto ao redor, porque a margem negativa devolve o
               espaço que o padding tomou.

               `text-accent-lit` no lugar de `text-accent`: sobre grafite o
               accent dá 4,47:1 e o mínimo para texto pequeno é 4,5. O lit
               dá 6,38:1, e é o mesmo laranja que os cards já usam. */
            className="-my-2 inline-block py-2 text-accent-lit underline underline-offset-2 transition hover:text-accent"
          >
            {cadastrando ? "Entrar" : "Criar conta"}
          </button>
        </p>

        <p className="mt-6 text-center text-xs text-ink-3">
          <a
            href="/privacidade"
            className="-my-2 inline-block py-2 underline underline-offset-2 transition hover:text-ink-2"
          >
            Política de Privacidade
          </a>
        </p>
      </motion.div>
    </div>
  );
}

/// As mensagens do Supabase vêm em inglês e algumas são enigmáticas.
/// Um erro que a pessoa não entende é um erro que ela não consegue corrigir.
function traduzir(mensagem: string): string {
  const m = mensagem.toLowerCase();
  if (m.includes("invalid login credentials"))
    return "E-mail ou senha incorretos.";
  if (m.includes("is invalid") && m.includes("email")) {
    return "E-mail inválido. Confira se está escrito certo.";
  }
  if (m.includes("signups not allowed") || m.includes("signup is disabled")) {
    return "Cadastro desativado no painel do Supabase.";
  }
  if (m.includes("email not confirmed")) {
    return "Confirme o e-mail antes de entrar. O link está na sua caixa de entrada.";
  }
  if (m.includes("user already registered")) {
    return "Já existe conta com este e-mail. Entre em vez de criar.";
  }
  if (m.includes("password should be at least")) {
    return "A senha precisa de pelo menos 8 caracteres.";
  }
  if (m.includes("provider is not enabled")) {
    return "O login com Google ainda não foi ativado no painel do Supabase.";
  }
  if (m.includes("rate limit") || m.includes("too many")) {
    return "Muitas tentativas seguidas. Espere um minuto e tente de novo.";
  }
  return mensagem;
}
