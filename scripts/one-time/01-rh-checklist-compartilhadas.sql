-- =====================================================================
-- RH monitoramento: listas compartilhadas (dono OU membro)
-- one-time — rodar no SQL Editor do Supabase
--
-- Não altera envio/transferência (checklist_envios_lista).
-- Só inclui checklist_grupo_membros no universo de acesso.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Resumo: pendências etc. também nas listas em que a pessoa é membro
-- ---------------------------------------------------------------------
create or replace function shell.rh_checklist_resumo(p_dias integer default 30)
returns table (
  usuario_id                 uuid,
  nome                       text,
  email                      text,
  setores                    text[],
  ultimo_acesso_em           timestamptz,
  ultimo_acesso_checklist_em timestamptz,
  ultima_atividade_em        timestamptz,
  pendentes                  integer,
  criticos                   integer,
  vencidos                   integer,
  concluidas                 integer,
  concluidas_com_prazo       integer,
  concluidas_no_prazo        integer,
  tempo_medio_horas          numeric,
  recebidas_pendentes        integer,
  recusadas                  integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_desde timestamptz := pg_catalog.now() - pg_catalog.make_interval(days => coalesce(p_dias, 30));
  v_hoje  date := (pg_catalog.timezone('America/Sao_Paulo', pg_catalog.now()))::date;
begin
  if not shell.pode_monitorar_rh() then
    raise exception 'Acesso restrito';
  end if;

  return query
  with pessoas as (
    select u.id, u.nome, u.email, u.ultimo_acesso_em, u.ultimo_acesso_checklist_em
    from shell.usuarios u
    where u.status = 'aprovado'
      and coalesce(u.acesso_checklist, false)
      and not coalesce(u.is_admin, false)
  ),
  -- Dono da lista OU membro do compartilhamento (não confundir com envio/transferência)
  acesso as (
    select g.id as grupo_id, g.dono_id as usuario_id, g.arquivado
    from shell.checklist_grupos g
    union
    select m.grupo_id, m.usuario_id, g.arquivado
    from shell.checklist_grupo_membros m
    join shell.checklist_grupos g on g.id = m.grupo_id
  ),
  itens as (
    select
      a.usuario_id,
      a.arquivado,
      i.id,
      i.diaria,
      i.status,
      i.urgencia,
      i.prazo,
      i.criado_em,
      i.atualizado_em,
      i.concluido_em,
      oc.d as ocorrencia,
      case
        when i.diaria then coalesce(fe.feita, false)
        else i.status = 'feito'
      end as feita_agora,
      coalesce(origem.em, i.criado_em) as inicio_em
    from acesso a
    join shell.checklist_itens i on i.grupo_id = a.grupo_id
    left join lateral (
      select shell.checklist_ocorrencia_atual(i.criado_em, i.dias_semana::smallint[]) as d
    ) oc on i.diaria
    left join lateral (
      select true as feita
      from shell.checklist_tarefa_conclusoes c
      where c.tarefa_id = i.id and c.data = oc.d
    ) fe on i.diaria and oc.d is not null
    left join lateral (
      select e.respondido_em as em
      from shell.checklist_envios e
      where e.status = 'aceito'
        and e.para_usuario_id = a.usuario_id
        and (e.copia_item_id = i.id or e.item_id = i.id)
      order by (e.copia_item_id = i.id) desc, e.respondido_em
      limit 1
    ) origem on true
  ),
  atuais as (
    select
      t.usuario_id,
      (not t.arquivado) and (
        case
          when t.diaria then t.ocorrencia is not null and not t.feita_agora
          else t.status <> 'feito'
        end
      ) as pendente,
      case
        when t.diaria then t.ocorrencia is not null and not t.feita_agora and t.ocorrencia < v_hoje
        else t.status <> 'feito' and t.prazo is not null and t.prazo < v_hoje
      end and not t.arquivado as vencida,
      t.urgencia
    from itens t
  ),
  pontuais as (
    select
      t.usuario_id,
      count(*) filter (
        where not t.diaria and t.status = 'feito' and t.concluido_em >= v_desde
      )::integer as concluidas,
      count(*) filter (
        where not t.diaria
          and t.status = 'feito'
          and t.concluido_em >= v_desde
          and t.prazo is not null
      )::integer as com_prazo,
      count(*) filter (
        where not t.diaria
          and t.status = 'feito'
          and t.concluido_em >= v_desde
          and t.prazo is not null
          and (pg_catalog.timezone('America/Sao_Paulo', t.concluido_em))::date <= t.prazo
      )::integer as no_prazo,
      avg(
        extract(epoch from (t.concluido_em - t.inicio_em)) / 3600.0
      ) filter (
        where not t.diaria
          and t.status = 'feito'
          and t.concluido_em >= v_desde
          and t.inicio_em is not null
          and t.concluido_em is not null
      ) as tempo_medio
    from itens t
    group by t.usuario_id
  ),
  recorrentes as (
    select
      a.usuario_id,
      count(*)::integer as concluidas
    from acesso a
    join shell.checklist_itens i on i.grupo_id = a.grupo_id
    join shell.checklist_tarefa_conclusoes c on c.tarefa_id = i.id
    where i.diaria
      and coalesce(c.concluida_em, pg_catalog.timezone('America/Sao_Paulo', c.data::timestamp)) >= v_desde
    group by a.usuario_id
  )
  select
    p.id,
    p.nome,
    p.email,
    coalesce((
      select pg_catalog.array_agg(s.nome order by s.nome)
      from shell.usuario_setores us
      join shell.setores s on s.id = us.setor_id
      where us.usuario_id = p.id
    ), '{}'::text[]),
    p.ultimo_acesso_em,
    p.ultimo_acesso_checklist_em,
    greatest(
      (select max(t.atualizado_em) from itens t where t.usuario_id = p.id),
      (
        select max(c.concluida_em)
        from acesso a
        join shell.checklist_itens i on i.grupo_id = a.grupo_id
        join shell.checklist_tarefa_conclusoes c on c.tarefa_id = i.id
        where a.usuario_id = p.id
      )
    ),
    coalesce((select count(*)::integer from atuais a where a.usuario_id = p.id and a.pendente), 0),
    coalesce((select count(*)::integer from atuais a where a.usuario_id = p.id and a.pendente and a.urgencia = 4), 0),
    coalesce((select count(*)::integer from atuais a where a.usuario_id = p.id and a.vencida), 0),
    coalesce((select pt.concluidas from pontuais pt where pt.usuario_id = p.id), 0)
      + coalesce((select r.concluidas from recorrentes r where r.usuario_id = p.id), 0),
    coalesce((select pt.com_prazo from pontuais pt where pt.usuario_id = p.id), 0),
    coalesce((select pt.no_prazo from pontuais pt where pt.usuario_id = p.id), 0),
    (select pt.tempo_medio from pontuais pt where pt.usuario_id = p.id),
    (
      select (
        (select count(*) from shell.checklist_envios e
         where e.para_usuario_id = p.id and e.status = 'pendente')
        +
        (select count(*) from shell.checklist_envios_lista el
         where el.para_usuario_id = p.id and el.status = 'pendente')
      )::integer
    ),
    (
      select (
        (select count(*) from shell.checklist_envios e
         where e.para_usuario_id = p.id and e.status = 'recusado' and e.respondido_em >= v_desde)
        +
        (select count(*) from shell.checklist_envios_lista el
         where el.para_usuario_id = p.id and el.status = 'recusado' and el.respondido_em >= v_desde)
      )::integer
    )
  from pessoas p
  order by p.nome;
end;
$$;

revoke all on function shell.rh_checklist_resumo(integer) from public, anon;
grant execute on function shell.rh_checklist_resumo(integer) to authenticated;

-- ---------------------------------------------------------------------
-- Detalhe: listas do dono + compartilhadas; selos dono_nome / membros_nomes
-- ---------------------------------------------------------------------
create or replace function shell.rh_checklist_usuario(p_usuario_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_hoje date := (pg_catalog.timezone('America/Sao_Paulo', pg_catalog.now()))::date;
  v_u    shell.usuarios%rowtype;
begin
  if not shell.pode_monitorar_rh() then
    raise exception 'Acesso restrito';
  end if;

  select * into v_u from shell.usuarios where id = p_usuario_id;
  if not found or coalesce(v_u.is_admin, false) then
    raise exception 'Acesso restrito';
  end if;
  if v_u.status is distinct from 'aprovado' or not coalesce(v_u.acesso_checklist, false) then
    raise exception 'Checklist não disponível';
  end if;

  return jsonb_build_object(
    'listas', coalesce((
      select jsonb_agg(
        to_jsonb(g)
          || jsonb_build_object(
            'ordem', coalesce(part.ordem, g.ordem),
            'dono_nome', dono.nome,
            'membros_nomes', coalesce((
              select pg_catalog.array_agg(mu.nome order by m.adicionado_em)
              from shell.checklist_grupo_membros m
              join shell.usuarios mu on mu.id = m.usuario_id
              where m.grupo_id = g.id
            ), '{}'::text[]),
            'recebida_de_nome', orig.nome,
            'recebida_em', orig.em
          )
        order by coalesce(part.ordem, g.ordem), g.nome
      )
      from shell.checklist_grupos g
      join shell.usuarios dono on dono.id = g.dono_id
      left join shell.checklist_grupo_membros part
        on part.grupo_id = g.id and part.usuario_id = p_usuario_id
      left join lateral (
        select de.nome, e.respondido_em as em
        from shell.checklist_envios_lista e
        join shell.usuarios de on de.id = e.de_usuario_id
        where e.status = 'aceito'
          and e.para_usuario_id = p_usuario_id
          and (e.copia_grupo_id = g.id or e.grupo_id = g.id)
        order by (e.copia_grupo_id = g.id) desc, e.respondido_em
        limit 1
      ) orig on true
      where g.dono_id = p_usuario_id
         or part.usuario_id is not null
    ), '[]'::jsonb),

    'itens', coalesce((
      select jsonb_agg(
        to_jsonb(i) || jsonb_build_object(
          'inicio_em', coalesce(origem.em, i.criado_em),
          'recorrente', i.diaria,
          'ocorrencia_atual', oc.d,
          'feita_na_ocorrencia', coalesce(fe.feita, false),
          'atrasada', i.diaria and oc.d is not null and not coalesce(fe.feita, false) and oc.d < v_hoje,
          'recebida_de_nome', origem.nome,
          'recebida_em', origem.em
        )
        order by i.grupo_id, i.ordem, i.criado_em
      )
      from shell.checklist_itens i
      left join lateral (
        select shell.checklist_ocorrencia_atual(i.criado_em, i.dias_semana::smallint[]) as d
      ) oc on i.diaria
      left join lateral (
        select true as feita
        from shell.checklist_tarefa_conclusoes c
        where c.tarefa_id = i.id and c.data = oc.d
      ) fe on i.diaria and oc.d is not null
      left join lateral (
        select de.nome, e.respondido_em as em
        from shell.checklist_envios e
        join shell.usuarios de on de.id = e.de_usuario_id
        where e.status = 'aceito'
          and e.para_usuario_id = p_usuario_id
          and (e.copia_item_id = i.id or e.item_id = i.id)
        order by (e.copia_item_id = i.id) desc, e.respondido_em
        limit 1
      ) origem on true
      where i.grupo_id in (
        select g.id
        from shell.checklist_grupos g
        where g.dono_id = p_usuario_id
           or exists (
             select 1
             from shell.checklist_grupo_membros m
             where m.grupo_id = g.id and m.usuario_id = p_usuario_id
           )
      )
    ), '[]'::jsonb),

    'envios', coalesce((
      select jsonb_agg(
        to_jsonb(e) || jsonb_build_object(
          'de_nome', de.nome,
          'para_nome', para.nome
        )
        order by e.criado_em desc
      )
      from shell.checklist_envios e
      left join shell.usuarios de on de.id = e.de_usuario_id
      left join shell.usuarios para on para.id = e.para_usuario_id
      where (e.de_usuario_id = p_usuario_id or e.para_usuario_id = p_usuario_id)
        and e.criado_em >= pg_catalog.now() - interval '90 days'
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function shell.rh_checklist_usuario(uuid) from public, anon;
grant execute on function shell.rh_checklist_usuario(uuid) to authenticated;

notify pgrst, 'reload schema';
