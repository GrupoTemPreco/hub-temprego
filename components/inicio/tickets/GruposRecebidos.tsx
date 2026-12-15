"use client";

import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { BotaoAssumir, useAssumirTicket } from "@/components/tickets/usuario/AssumirTicket";
import { ContadorNovidades } from "@/components/tickets/usuario/ContadorNovidades";
import { ListaTicketsUsuario } from "@/components/tickets/usuario/ListaTicketsUsuario";
import { useTicketsUsuario } from "@/components/tickets/usuario/TicketsUsuarioProvider";
import type { Ticket } from "@/lib/types/shell";

export function TituloGrupoTickets({ children }: { children: ReactNode }) {
  return (
    <h3 className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-texto/40">
      {children}
    </h3>
  );
}

/** Lista vazia de um grupo: texto curto, sem caixa ocupando altura. */
export function VazioGrupoTickets({ children }: { children: ReactNode }) {
  return <p className="py-2 text-center text-sm text-texto/45">{children}</p>;
}

/**
 * Recebidos dentro do card "Meus tickets". A lista agrupa abertos e resolvidos;
 * os do setor sem responsável continuam com o botão Assumir.
 */
export function GruposRecebidos({ onAbrir }: { onAbrir: (ticket: Ticket) => void }) {
  const { classificados, novidades, referencias } = useTicketsUsuario();
  const { assumindo, assumir } = useAssumirTicket();
  if (!referencias) return null;

  const { semResponsavelDoSetor, recebidos, participei } = classificados;
  const total = semResponsavelDoSetor.length + recebidos.length;
  const comNovidade = [...semResponsavelDoSetor, ...recebidos].filter((t) => novidades.has(t.id)).length;
  const deQuem = (t: Ticket) => `De ${referencias.nomes.usuario(t.autor_id)}`;

  return (
    <div className="space-y-3">
      <TituloGrupoTickets>
        Recebidos ({total}) <ContadorNovidades total={comNovidade} />
      </TituloGrupoTickets>
      {total === 0 && <VazioGrupoTickets>Nenhum ticket recebido.</VazioGrupoTickets>}
      {semResponsavelDoSetor.length > 0 && (
        <div>
          <p className="mb-1 text-xs text-texto/45">Do meu setor, sem responsável</p>
          <ListaTicketsUsuario
            tickets={semResponsavelDoSetor}
            outraParte={deQuem}
            novidades={novidades}
            onAbrir={onAbrir}
            acao={(t) => <BotaoAssumir ticket={t} assumindo={assumindo} onAssumir={assumir} />}
          />
        </div>
      )}
      {recebidos.length > 0 && (
        <ListaTicketsUsuario tickets={recebidos} outraParte={deQuem} novidades={novidades} onAbrir={onAbrir} />
      )}

      {participei.length > 0 && (
        <details className="group rounded-lg border border-borda">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-texto/50 hover:text-texto/80">
            <ChevronRight className="h-3.5 w-3.5 transition-transform group-open:rotate-90" />
            Em que participei ({participei.length})
          </summary>
          <div className="border-t border-borda p-2">
            <ListaTicketsUsuario
              tickets={participei}
              outraParte={(t) => `De ${referencias.nomes.usuario(t.autor_id)}`}
              novidades={novidades}
              onAbrir={onAbrir}
            />
          </div>
        </details>
      )}
    </div>
  );
}
