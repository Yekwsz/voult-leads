"use client";

import { historicoParaCSV } from "@/lib/importacao";
import { CANAL_LABEL, STATUS_LABEL } from "@/lib/tipos";
import type { RegistroHistorico } from "@/lib/tipos";

function baixar(registros: RegistroHistorico[]) {
  const linhas = registros.map((r) => ({
    leadNome: r.leadNome,
    canal: r.canal,
    status: STATUS_LABEL[r.status],
    em: r.em,
  }));
  const blob = new Blob([historicoParaCSV(linhas)], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `voult-historico-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function Historico({ registros }: { registros: RegistroHistorico[] }) {
  return (
    <section>
      <div className="mb-6 flex flex-wrap items-center gap-4 border-b border-white/10 pb-4">
        <h1 className="text-3xl font-light tracking-tight">Histórico</h1>
        <span className="tabular text-sm text-ink-3">
          {registros.length} registros
        </span>
        <span className="flex-1" />
        {registros.length > 0 && (
          <button
            onClick={() => baixar(registros)}
            className="rounded-btn border border-white/10 px-3 py-1.5 text-sm text-ink-3 transition hover:border-white/25 hover:text-off"
          >
            Exportar CSV
          </button>
        )}
      </div>

      {registros.length === 0 ? (
        <p className="py-16 text-center text-sm text-ink-3">
          Nenhuma prospecção registrada ainda. O histórico é preenchido quando
          você abre o WhatsApp ou o Instagram de um lead.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] text-sm">
            <thead>
              <tr className="border-b border-white/10 text-left">
                <th className="text-label pb-3 font-normal text-ink-3 uppercase">
                  Lead
                </th>
                <th className="text-label pb-3 font-normal text-ink-3 uppercase">
                  Canal
                </th>
                <th className="text-label pb-3 font-normal text-ink-3 uppercase">
                  Status
                </th>
                <th className="text-label pb-3 font-normal text-ink-3 uppercase">
                  Data
                </th>
              </tr>
            </thead>
            <tbody>
              {registros.map((r) => (
                <tr key={r.id} className="border-b border-white/10">
                  <td className="py-3 pr-4">{r.leadNome}</td>
                  <td className="py-3 pr-4 text-ink-2">
                    {CANAL_LABEL[r.canal]}
                  </td>
                  <td className="py-3 pr-4 text-ink-2">
                    {STATUS_LABEL[r.status]}
                  </td>
                  <td className="tabular py-3 text-ink-3">
                    {new Date(r.em).toLocaleString("pt-BR", {
                      day: "2-digit",
                      month: "2-digit",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
