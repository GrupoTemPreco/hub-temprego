-- Testes da Parte 2. Roda DEPOIS do 04. Tudo dentro de uma transação que desfaz.
-- Não deixa tarefa, lista nem ocorrência de teste no banco.
-- Hoje no calendário de São Paulo precisa ser 2026-12-14 (segunda), data do deploy.
-- A virada é simulada mudando data_devida e chamando a função de novo.

begin;

do $teste$
declare
  v_hoje date := (timezone('America/Sao_Paulo', now()))::date;
  v_admin uuid;
  v_outro uuid;
  v_lista uuid;
  v_lista2 uuid;
  v_diaria uuid;
  v_quarta uuid;
  v_mae uuid;
  v_sub uuid;
  v_compartilhada uuid;
  v_status text;
  v_lista_oc uuid;
  v_n int;
  v_dono int;
  v_membro int;
begin
  if v_hoje <> date '2026-12-14' then
    raise exception 'Estes testes assumem hoje = 2026-12-14 em São Paulo (veio %).', v_hoje;
  end if;

  select id into v_admin
  from shell.usuarios
  where coalesce(is_admin, false)
  order by nome
  limit 1;
  if v_admin is null then
    raise exception 'Nenhum admin para o teste.';
  end if;

  select id into v_outro
  from shell.usuarios
  where id <> v_admin
  order by nome
  limit 1;

  insert into shell.checklist_grupos (dono_id, nome, cor, ordem, arquivado, diaria)
  values (v_admin, 'teste-ocorrencias', 'azul', 9999, false, false)
  returning id into v_lista;

  insert into shell.checklist_itens (grupo_id, criado_por, titulo, status, diaria, dias_semana, ordem)
  values (v_lista, v_admin, 'teste diaria uteis', 'a_fazer', true, '{1,2,3,4,5}', 1)
  returning id into v_diaria;

  insert into shell.checklist_itens (grupo_id, criado_por, titulo, status, diaria, dias_semana, ordem)
  values (v_lista, v_admin, 'teste toda quarta', 'a_fazer', true, '{3}', 2)
  returning id into v_quarta;

  insert into shell.checklist_itens (grupo_id, criado_por, titulo, status, diaria, dias_semana, ordem)
  values (v_lista, v_admin, 'teste mae sem repetir', 'a_fazer', false, null, 3)
  returning id into v_mae;

  -- Subtarefa grava os dias na própria linha. A mãe não repete.
  insert into shell.checklist_itens (grupo_id, parent_id, criado_por, titulo, status, diaria, dias_semana, ordem)
  values (v_lista, v_mae, v_admin, 'teste sub diaria', 'a_fazer', true, '{1,2,3,4,5}', 4)
  returning id into v_sub;

  perform shell.checklist_sincronizar_ocorrencias();

  select status into v_status
  from shell.checklist_ocorrencias
  where tarefa_id = v_diaria and data_devida = v_hoje;
  if v_status is distinct from 'pendente' then
    raise exception 'Diária de hoje deveria nascer pendente (veio %).', coalesce(v_status, 'sem linha');
  end if;

  select count(*) into v_n from shell.checklist_ocorrencias where tarefa_id = v_quarta;
  if v_n <> 0 then
    raise exception 'Toda quarta não deveria gerar ocorrência numa segunda.';
  end if;

  select status into v_status
  from shell.checklist_ocorrencias
  where tarefa_id = v_sub and data_devida = v_hoje;
  if v_status is distinct from 'pendente' then
    raise exception 'Subtarefa com dias na própria linha deveria gerar ocorrência (veio %).', coalesce(v_status, 'sem linha');
  end if;

  -- Conclusão já gravada hoje vira feita, com o mesmo autor.
  insert into shell.checklist_itens (grupo_id, criado_por, titulo, status, diaria, dias_semana, ordem)
  values (v_lista, v_admin, 'teste ja concluida hoje', 'a_fazer', true, '{1,2,3,4,5}', 5)
  returning id into v_mae;

  insert into shell.checklist_tarefa_conclusoes (tarefa_id, data, usuario_id, concluida_em)
  values (v_mae, v_hoje, v_admin, now());

  perform shell.checklist_sincronizar_ocorrencias();

  select status, concluida_por into v_status, v_lista_oc
  from shell.checklist_ocorrencias
  where tarefa_id = v_mae and data_devida = v_hoje;
  if v_status is distinct from 'feita' or v_lista_oc is distinct from v_admin then
    raise exception 'Conclusão de hoje deveria criar ocorrência feita pelo mesmo usuário (status %, autor %).', v_status, v_lista_oc;
  end if;

  -- Virada: a pendente de hoje da diária volta um dia; a função cria a de hoje de novo e fecha a antiga.
  update shell.checklist_ocorrencias
     set data_devida = date '2026-12-13'
   where tarefa_id = v_diaria and data_devida = v_hoje;

  perform shell.checklist_sincronizar_ocorrencias();

  select status into v_status
  from shell.checklist_ocorrencias
  where tarefa_id = v_diaria and data_devida = date '2026-12-13';
  if v_status is distinct from 'nao_feita' then
    raise exception 'Pendente antiga deveria fechar como nao_feita quando nasce a mais nova (veio %).', coalesce(v_status, 'sem linha');
  end if;

  select status into v_status
  from shell.checklist_ocorrencias
  where tarefa_id = v_diaria and data_devida = v_hoje;
  if v_status is distinct from 'pendente' then
    raise exception 'Depois da virada, hoje deveria continuar pendente (veio %).', coalesce(v_status, 'sem linha');
  end if;

  -- Toda quarta: pendente da quarta passada fecha quando nasce a próxima, mesmo fora da janela do job.
  insert into shell.checklist_ocorrencias (tarefa_id, lista_id, data_devida, status)
  values (v_quarta, v_lista, date '2026-12-09', 'pendente');
  insert into shell.checklist_ocorrencias (tarefa_id, lista_id, data_devida, status)
  values (v_quarta, v_lista, date '2026-12-16', 'pendente');

  perform shell.checklist_sincronizar_ocorrencias();

  select status into v_status
  from shell.checklist_ocorrencias
  where tarefa_id = v_quarta and data_devida = date '2026-12-09';
  if v_status is distinct from 'nao_feita' then
    raise exception 'Quarta antiga deveria fechar ao existir ocorrência mais nova (veio %).', coalesce(v_status, 'sem linha');
  end if;

  select status into v_status
  from shell.checklist_ocorrencias
  where tarefa_id = v_quarta and data_devida = date '2026-12-16';
  if v_status is distinct from 'pendente' then
    raise exception 'Próxima quarta deveria permanecer pendente (veio %).', v_status;
  end if;

  -- Mover de lista: só a pendente acompanha.
  insert into shell.checklist_grupos (dono_id, nome, cor, ordem, arquivado, diaria)
  values (v_admin, 'teste-ocorrencias-destino', 'verde', 9998, false, false)
  returning id into v_lista2;

  update shell.checklist_itens set grupo_id = v_lista2 where id = v_quarta;

  select lista_id into v_lista_oc
  from shell.checklist_ocorrencias
  where tarefa_id = v_quarta and data_devida = date '2026-12-16';
  if v_lista_oc is distinct from v_lista2 then
    raise exception 'Pendente deveria acompanhar a lista nova.';
  end if;

  select lista_id into v_lista_oc
  from shell.checklist_ocorrencias
  where tarefa_id = v_quarta and data_devida = date '2026-12-09';
  if v_lista_oc is distinct from v_lista then
    raise exception 'Ocorrência já fechada deveria ficar na lista antiga.';
  end if;

  -- Desligar a repetição: apaga a pendente de hoje e fecha as anteriores.
  update shell.checklist_itens set diaria = false where id = v_diaria;

  select count(*) into v_n
  from shell.checklist_ocorrencias
  where tarefa_id = v_diaria and data_devida = v_hoje and status = 'pendente';
  if v_n <> 0 then
    raise exception 'Desligar a repetição deveria apagar a pendente de hoje.';
  end if;

  select status into v_status
  from shell.checklist_ocorrencias
  where tarefa_id = v_diaria and data_devida = date '2026-12-13';
  if v_status is distinct from 'nao_feita' then
    raise exception 'Pendente anterior deveria fechar ao desligar a repetição (veio %).', coalesce(v_status, 'sem linha');
  end if;

  -- Feriado: não cria ocorrência nessa data.
  insert into shell.checklist_dias_sem_expediente (data, descricao)
  values (v_hoje, 'teste feriado')
  on conflict (data) do update set descricao = excluded.descricao;

  insert into shell.checklist_itens (grupo_id, criado_por, titulo, status, diaria, dias_semana, ordem)
  values (v_lista, v_admin, 'teste no feriado', 'a_fazer', true, '{1,2,3,4,5}', 6)
  returning id into v_sub;

  perform shell.checklist_sincronizar_ocorrencias();

  select count(*) into v_n from shell.checklist_ocorrencias where tarefa_id = v_sub;
  if v_n <> 0 then
    raise exception 'Feriado não deveria gerar ocorrência.';
  end if;

  delete from shell.checklist_dias_sem_expediente where data = v_hoje and descricao = 'teste feriado';

  -- Lista compartilhada: o mesmo débito conta para o dono e para o membro.
  if v_outro is null then
    raise notice 'Sem segundo usuário: contagem da lista compartilhada não foi exercitada.';
  else
    insert into shell.checklist_grupos (dono_id, nome, cor, ordem, arquivado, diaria)
    values (v_admin, 'teste-lista-compartilhada', 'amarelo', 9997, false, false)
    returning id into v_lista2;

    insert into shell.checklist_grupo_membros (grupo_id, usuario_id, pode_editar)
    values (v_lista2, v_outro, true);

    insert into shell.checklist_itens (grupo_id, criado_por, titulo, status, diaria, dias_semana, ordem)
    values (v_lista2, v_admin, 'teste compartilhada', 'a_fazer', true, '{1,2,3,4,5}', 1)
    returning id into v_compartilhada;

    insert into shell.checklist_ocorrencias (tarefa_id, lista_id, data_devida, status)
    values (v_compartilhada, v_lista2, date '2026-12-11', 'nao_feita');

    select count(*) into v_dono
    from shell.checklist_ocorrencias o
    join shell.checklist_itens i on i.id = o.tarefa_id
    join shell.checklist_grupos g on g.id = i.grupo_id
    where o.tarefa_id = v_compartilhada
      and o.status = 'nao_feita'
      and g.dono_id = v_admin;

    select count(*) into v_membro
    from shell.checklist_ocorrencias o
    join shell.checklist_itens i on i.id = o.tarefa_id
    join shell.checklist_grupo_membros m on m.grupo_id = i.grupo_id and m.usuario_id = v_outro
    where o.tarefa_id = v_compartilhada and o.status = 'nao_feita';

    if v_dono <> 1 or v_membro <> 1 then
      raise exception 'Débito da lista compartilhada deveria contar 1 para o dono e 1 para o membro (dono %, membro %).', v_dono, v_membro;
    end if;

    perform set_config('request.jwt.claim.sub', v_admin::text, true);
    perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);

    select nao_feitas into v_n
    from shell.rh_checklist_debitos_mes()
    where usuario_id = v_admin;

    if coalesce(v_n, 0) < 1 then
      raise exception 'rh_checklist_debitos_mes não contou o débito do admin.';
    end if;

    select nao_feitas into v_n
    from shell.rh_checklist_debitos_mes()
    where usuario_id = v_outro;

    if coalesce(v_n, 0) < 1 then
      raise exception 'rh_checklist_debitos_mes não contou o mesmo débito para o membro.';
    end if;
  end if;

  raise notice 'testes de ocorrência ok';
end
$teste$;

rollback;
