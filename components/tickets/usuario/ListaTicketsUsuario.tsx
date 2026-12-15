"use client";

import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { useUsuarioAtual } from "@/components/hub/UsuarioAtualProvider";
import { TextoCortado } from "@/components/ui/Tooltip";
import { rotuloCategoria } from "@/lib/tickets";
import type { Ticket } from "@/lib/types/shell";
import {
  classeBarraPrioridade,
  complementoStatus,
  separarPorSituacao,
  textoPrazo,
  type TomPrazo,
} from "./listaTicketsApresentacao";
import { useSecoesTickets, type SecaoTickets } from "./useSecoesTickets";

const TOM_PRAZO: Record<TomPrazo, string> = {
  vencido: "font-medium text-rose-400",
  hoje: "font-medium text-amber-400",
  futuro: "text-texto/55",
  idade: "text-texto/45",
};

type Props = {
  tickets: Ticket[];
  /** Quem aparece na meta: "De Maria" nos recebidos, "Para o setor" nos meus. */
  outraParte: (ticket: Ticket) => string;
  novidades: Set<string>;
  onAbrir: (ticket: Ticket) => void;
  acao?: (ticket: Ticket) => ReactNode;
  vazio?: string;
  limite?: number;
};

function cortar(tickets: Ticket[], restante: { n: number }) {
  if (restante.n <= 0) return [];
  const parte = tickets.slice(0, restante.n);
  restante.n -= parte.length;
  return parte;
}

export function ListaTicketsUsuario({ tickets, outraParte, novidades, onAbrir, acao, vazio, limite }: Props) {
  const usuario = useUsuarioAtual();
  const secoes = useSecoesTickets(usuario.id);
  const restante = { n: limite ?? Number.POSITIVE_INFINITY };
  const grupos = separarPorSituacao(tickets);
  const abertos = cortar(grupos.abertos, restante);
  const resolvidos = cortar(grupos.resolvidos, restante);

  if (abertos.length + resolvidos.length === 0) {
    return vazio ? <p className="py-6 text-center text-sm text-texto-suave">{vazio}</p> : null;
  }

  return (
    <div className="space-y-3">
      {abertos.length > 0 && (
        <Secao id="abertos" titulo="Abertos" total={abertos.length} secoes={secoes}>
          <ul className="space-y-1.5">
            {abertos.map((t) => (
              <CardTicket key={t.id} ticket={t} outraParte={outraParte(t)} naoLido={novidades.has(t.id)} onAbrir={onAbrir} acao={acao?.(t)} />
            ))}
          </ul>
        </Secao>
      )}
      {resolvidos.length > 0 && (
        <Secao id="resolvidos" titulo="Resolvidos" total={resolvidos.length} secoes={secoes}>
          <ul className="space-y-1.5">
            {resolvidos.map((t) => (
              <CardTicket
                key={t.id}
                ticket={t}
                outraParte={outraParte(t)}
                naoLido={novidades.has(t.id)}
                onAbrir={onAbrir}
                acao={acao?.(t)}
                apagado
              />
            ))}
          </ul>
        </Secao>
      )}
    </div>
  );
}

function Secao({
  id,
  titulo,
  total,
  secoes,
  children,
}: {
  id: SecaoTickets;
  titulo: string;
  total: number;
  secoes: ReturnType<typeof useSecoesTickets>;
  children: ReactNode;
}) {
  const recolhida = secoes.recolhida(id);
  return (
    <section>
      <button
        type="button"
        aria-expanded={!recolhida}
        onClick={() => secoes.alternar(id)}
        className="mb-1.5 flex w-full items-center gap-1 text-left text-xs font-semibold text-texto/70 hover:text-texto"
      >
        <ChevronRight className={`h-3.5 w-3.5 shrink-0 transition-transform ${recolhida ? "" : "rotate-90"}`} />
        {titulo} ({total})
      </button>
      {!recolhida && children}
    </section>
  );
}

function CardTicket({
  ticket,
  outraParte,
  naoLido,
  onAbrir,
  acao,
  apagado = false,
}: {
  ticket: Ticket;
  outraParte: string;
  naoLido: boolean;
  onAbrir: (ticket: Ticket) => void;
  acao?: ReactNode;
  apagado?: boolean;
}) {
  const prazo = textoPrazo(ticket);
  const status = complementoStatus(ticket.status);
  const meta = [status, outraParte, rotuloCategoria(ticket.categoria)].filter(Boolean).join(" · ");

  return (
    <li className={apagado ? "opacity-55" : undefined}>
      <div className="flex overflow-hidden rounded-lg border border-borda bg-fundo/40">
        <span className={`w-1 shrink-0 ${classeBarraPrioridade(ticket.prioridade)}`} aria-hidden />
        <button type="button" onClick={() => onAbrir(ticket)} className="min-w-0 flex-1 px-2.5 py-2 text-left hover:bg-superficie-hover">
          <span className="flex min-w-0 items-center gap-1.5">
            {naoLido && (
              <span className="h-2 w-2 shrink-0 rounded-full bg-cyan-400" title="Novidade" aria-label="Novidade" />
            )}
            <span className="shrink-0 text-xs tabular-nums text-texto/40">#{ticket.numero}</span>
            <TextoCortado className="min-w-0 flex-1 truncate text-sm text-texto">{ticket.titulo}</TextoCortado>
          </span>
          <span className="mt-0.5 flex min-w-0 items-baseline gap-1 text-[11px] leading-4 text-texto/45">
            <span className="min-w-0 truncate">{meta}</span>
            <span className="shrink-0 text-texto/30" aria-hidden>
              ·
            </span>
            <span className={`shrink-0 ${TOM_PRAZO[prazo.tom]}`}>{prazo.texto}</span>
          </span>
        </button>
        {acao && <div className="flex shrink-0 items-center pr-2">{acao}</div>}
      </div>
    </li>
  );
}
