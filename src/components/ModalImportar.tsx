"use client";

import { useEffect, useState } from "react";
import { UFS } from "@/lib/estados";
import { parsearLista } from "@/lib/importacao";
import type { Negocio } from "@/lib/tipos";

type Props = {
  cidadePadrao: string;
  ufPadrao: string;
  onFechar: () => void;
  onImportar: (negocios: Negocio[]) => void;
};

const EXEMPLO = `Barbearia do Zé | 51 99999-1234
Clínica Sorriso | 51 98888-5678 | clinicasorriso.com.br | @clinicasorriso
Pet Shop Amigo Fiel | | | @petamigofiel`;

export function ModalImportar({
  cidadePadrao,
  ufPadrao,
  onFechar,
  onImportar,
}: Props) {
  const [texto, setTexto] = useState("");
  const [categoria, setCategoria] = useState("");
  const [cidade, setCidade] = useState(cidadePadrao);
  const [uf, setUf] = useState(ufPadrao);

  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => e.key === "Escape" && onFechar();
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [onFechar]);

  /// Cidade e estado entram na mensagem de abordagem, então não podem ficar vazios.
  const pronto =
    texto.trim().length > 0 && cidade.trim().length > 1 && uf.length === 2;
  const previa = pronto
    ? parsearLista(
        texto,
        categoria.trim() || "negócio local",
        cidade.trim(),
        uf,
      )
    : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-6"
      onClick={onFechar}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-line bg-graphite-2 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-4 border-b border-line px-6 py-5">
          <div>
            <h2 className="text-lg font-medium">Importar lista</h2>
            <p className="mt-1 text-sm text-ink-3">
              Uma linha por negócio: nome, telefone, site e @ do Instagram.
            </p>
          </div>
          <button
            onClick={onFechar}
            className="shrink-0 rounded-lg px-3 py-1.5 text-sm text-ink-3 transition hover:bg-graphite-3 hover:text-off"
          >
            Fechar
          </button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          <div className="grid gap-3 sm:grid-cols-[1fr_1fr_110px]">
            <input
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
              placeholder="Nicho desta lista"
              className="campo"
            />
            <input
              value={cidade}
              onChange={(e) => setCidade(e.target.value)}
              placeholder="Cidade"
              className="campo"
            />
            <select
              value={uf}
              onChange={(e) => setUf(e.target.value)}
              className="campo"
            >
              <option value="">Estado</option>
              {UFS.map((u) => (
                <option key={u.sigla} value={u.sigla}>
                  {u.sigla}
                </option>
              ))}
            </select>
          </div>

          <textarea
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            rows={10}
            placeholder={EXEMPLO}
            className="campo w-full resize-y leading-relaxed"
          />

          <p className="text-xs leading-relaxed text-ink-3">
            Ordem das colunas: nome, telefone, site, @. Só o nome é obrigatório
            — deixe a coluna vazia quando não tiver o dado. Separadores aceitos:
            barra vertical, tabulação (colar de planilha) ou vírgula. Quem tiver
            site é testado automaticamente depois de importar, e o Instagram
            publicado no site entra sozinho.
          </p>

          {previa.length > 0 ? (
            <p className="text-sm text-ink-2">
              {previa.length} negócios reconhecidos ·{" "}
              {previa.filter((n) => !n.telefone).length} sem telefone válido
            </p>
          ) : (
            texto.trim().length > 0 &&
            !pronto && (
              <p className="text-sm text-warn">
                Preencha a cidade e o estado antes de importar.
              </p>
            )
          )}
        </div>

        <footer className="border-t border-line px-6 py-4">
          <button
            onClick={() => onImportar(previa)}
            disabled={previa.length === 0}
            className="w-full rounded-xl bg-accent-cta px-5 py-3.5 text-sm font-medium text-white transition-colors duration-[280ms] hover:bg-accent-deep disabled:opacity-40"
          >
            Importar {previa.length > 0 ? `${previa.length} leads` : ""}
          </button>
        </footer>
      </div>
    </div>
  );
}
