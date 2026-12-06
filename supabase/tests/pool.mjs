// Бонус ТЗ «Групповая складчина». Главное: тот, кому собирают, не видит ни сбор, ни взносы — ни select'ом, ни RPC.
// Посторонний не видит ничего, аноним получает отказ; суммы > 0 и в пределах; статус меняет только создатель;
// после «куплено» взносы не меняются.

let seq = 0;

export default async function poolTests(h) {
  const code = (c) => ({ message: c });
  const mk = () => h.createUser({ email: `p${++seq}@test.local` });
  const [owner, creator, recipient, friend, stranger, leaver] = [await mk(), await mk(), await mk(), await mk(), await mk(), await mk()];
  const g = (await h.asUser(owner,
    `select * from public.create_group('Складчина', 5000, 'KZT', now() + interval '1 day', now() + interval '3 days')`)).rows[0];
  for (const u of [creator, recipient, friend, leaver]) await h.asUser(u, 'select * from public.join_group($1)', [g.invite_code]);
  const mid = async (u) => (await h.asUser(u, 'select public.get_my_member_id($1) id', [g.id])).rows[0].id;
  const [ownerMid, creatorMid, recipientMid] = [await mid(owner), await mid(creator), await mid(recipient)];
  // Посторонний состоит в другой группе: его member_id нельзя назначить получателем здесь.
  const other = (await h.asUser(stranger,
    `select * from public.create_group('Чужая', 1000, 'KZT', now() + interval '1 day', now() + interval '3 days')`)).rows[0];
  const strangerMid = (await h.asUser(stranger, 'select public.get_my_member_id($1) id', [other.id])).rows[0].id;

  const create = (u, title, target, rMember, rName) =>
    h.asUser(u, 'select public.create_pool($1, $2, $3, $4, $5, null) id', [g.id, title, target, rMember, rName]);

  // Ввод: название, сумма (> 0, ≤ потолка, 2 знака), ровно один получатель, не я и только из этой группы.
  for (const [args, field] of [
    [['   ', 1000, recipientMid, null], 'title'],
    [['Ноутбук', 0, recipientMid, null], 'target_amount'],
    [['Ноутбук', -5, recipientMid, null], 'target_amount'],
    [['Ноутбук', 10000000000, recipientMid, null], 'target_amount'],
    [['Ноутбук', 10.005, recipientMid, null], 'target_amount'],
    [['Ноутбук', 1000, null, null], 'recipient'],
    [['Ноутбук', 1000, recipientMid, 'Начальник'], 'recipient'],
    [['Ноутбук', 1000, creatorMid, null], 'recipient_member_id'],
    [['Ноутбук', 1000, strangerMid, null], 'recipient_member_id'],
    [['Ноутбук', 1000, null, 'x'.repeat(81)], 'recipient_name'],
  ]) {
    await h.rejects(create(creator, ...args), (e) => e.message === 'VALIDATION_FAILED' && e.detail === field);
  }
  await h.rejects(create(stranger, 'Ноутбук', 1000, null, 'Начальник'), code('NOT_MEMBER'));
  await h.rejects(h.asAnon('select public.create_pool($1, $2, $3, null, $4, null)', [g.id, 'x', 1, 'y']), /permission denied/);

  // Прямой записи в таблицы нет ни у кого.
  await h.rejects(h.asUser(creator,
    'insert into public.pools (group_id, title, target_amount, currency, recipient_name) values ($1, $2, 1, $3, $4)',
    [g.id, 'Мимо RPC', 'KZT', 'x']), /permission denied/);

  const pool = (await create(creator, 'Ноутбук', 100000, recipientMid, null)).rows[0].id;
  const cur = (await h.q('select currency from public.pools where id = $1', [pool])).rows[0].currency;
  h.assert.equal(cur, 'KZT', 'currency copied from group');
  // Сбор для организатора: организатор тоже не видит, хотя он управляет группой.
  const ownerPool = (await create(friend, 'Кресло', 50000, ownerMid, null)).rows[0].id;
  const bossPool = (await create(friend, 'Часы', 30000, null, '  Начальник  ')).rows[0].id;
  h.assert.equal((await h.q('select recipient_name from public.pools where id = $1', [bossPool])).rows[0].recipient_name, 'Начальник');

  await h.rejects(h.asUser(recipient, 'insert into public.pool_contributions (pool_id, member_id, amount) values ($1, $2, 1)',
    [pool, recipientMid]), /permission denied/);

  // Взносы: сумма > 0, не больше цели.
  for (const amount of [0, -1, 100001, 1.001]) {
    await h.rejects(h.asUser(friend, 'select public.pledge_to_pool($1, $2)', [pool, amount]),
      (e) => e.message === 'VALIDATION_FAILED' && e.detail === 'amount');
  }
  await h.asUser(friend, 'select public.pledge_to_pool($1, $2)', [pool, 30000]);
  await h.asUser(owner, 'select public.pledge_to_pool($1, $2)', [pool, 20000]);
  await h.asUser(creator, 'select public.pledge_to_pool($1, $2)', [pool, 25000]);
  await h.asUser(friend, 'select public.set_contribution_transferred($1, true)', [pool]);
  await h.asUser(owner, 'select public.set_contribution_transferred($1, true)', [pool]);
  // Новая сумма снимает отметку «перевёл», та же сумма — нет.
  await h.asUser(owner, 'select public.pledge_to_pool($1, $2)', [pool, 20000]);
  await h.asUser(friend, 'select public.pledge_to_pool($1, $2)', [pool, 35000]);
  // Отметить можно только свой существующий взнос.
  await h.rejects(h.asUser(leaver, 'select public.set_contribution_transferred($1, true)', [pool]), code('NOT_FOUND'));

  const totals = (await h.asUser(creator, 'select * from public.get_group_pools($1) where pool_id = $2', [g.id, pool])).rows[0];
  h.assert.equal(Number(totals.pledged_total), 80000);
  h.assert.equal(Number(totals.transferred_total), 20000);
  h.assert.equal(totals.contributor_count, 3);
  h.assert.equal(Number(totals.my_amount), 25000);
  h.assert.equal(totals.can_manage, true);
  h.assert.equal(totals.recipient_member_id, recipientMid);
  const byFriend = (await h.asUser(friend, 'select can_manage, my_transferred_at from public.get_group_pools($1) where pool_id = $2', [g.id, pool])).rows[0];
  h.assert.equal(byFriend.can_manage, false);
  h.assert.equal(byFriend.my_transferred_at, null);
  // Создатель и другие участники видят, кто сколько обещал и перевёл.
  const list = (await h.asUser(creator, 'select member_id, amount, transferred_at is not null t from public.get_pool_contributions($1) where pool_id = $2', [g.id, pool])).rows;
  h.assert.equal(list.length, 3);
  h.assert.equal(list.filter((r) => r.t).length, 1);

  // Главное: получатель не видит ни сбора, ни взносов ни select'ом, ни через RPC.
  const invisible = async (u, pid) => {
    h.assert.equal((await h.asUser(u, 'select count(*)::int n from public.pools where id = $1', [pid])).rows[0].n, 0, 'pool row visible');
    h.assert.equal((await h.asUser(u, 'select count(*)::int n from public.pool_contributions where pool_id = $1', [pid])).rows[0].n, 0, 'contributions visible');
    h.assert.equal((await h.asUser(u, 'select count(*)::int n from public.get_group_pools($1) where pool_id = $2', [g.id, pid])).rows[0].n, 0, 'pool in rpc');
    h.assert.equal((await h.asUser(u, 'select count(*)::int n from public.get_pool_contributions($1) where pool_id = $2', [g.id, pid])).rows[0].n, 0, 'contributions in rpc');
    for (const sql of [
      'select public.pledge_to_pool($1, 100)', 'select public.set_contribution_transferred($1, true)',
      'select public.withdraw_contribution($1)', `select public.set_pool_status($1, 'cancelled')`,
    ]) await h.rejects(h.asUser(u, sql, [pid]), code('NOT_FOUND'));
  };
  await invisible(recipient, pool);
  await invisible(owner, ownerPool);
  // Сбор «не из группы» получатель видит, как все.
  h.assert.equal((await h.asUser(recipient, 'select count(*)::int n from public.get_group_pools($1)', [g.id])).rows[0].n, 2);
  // Ответ получателю ни одним полем не упоминает сбор для него.
  const recipientView = JSON.stringify([
    (await h.asUser(recipient, 'select * from public.get_group_pools($1)', [g.id])).rows,
    (await h.asUser(recipient, 'select * from public.get_pool_contributions($1)', [g.id])).rows,
    (await h.asUser(recipient, 'select * from public.pools')).rows,
    (await h.asUser(recipient, 'select * from public.pool_contributions')).rows,
  ]);
  h.assert.ok(!recipientView.includes(pool) && !recipientView.includes('Ноутбук'), 'recipient sees own pool');

  // Посторонний не видит ничего, аноним — отказ.
  h.assert.equal((await h.asUser(stranger, 'select count(*)::int n from public.pools')).rows[0].n, 0);
  h.assert.equal((await h.asUser(stranger, 'select count(*)::int n from public.pool_contributions')).rows[0].n, 0);
  await h.rejects(h.asUser(stranger, 'select * from public.get_group_pools($1)', [g.id]), code('NOT_MEMBER'));
  await h.rejects(h.asUser(stranger, 'select * from public.get_pool_contributions($1)', [g.id]), code('NOT_MEMBER'));
  await h.rejects(h.asUser(stranger, 'select public.pledge_to_pool($1, 100)', [bossPool]), code('NOT_FOUND'));
  await h.rejects(h.asUser(stranger, `select public.set_pool_status($1, 'bought')`, [bossPool]), code('NOT_FOUND'));
  await h.rejects(h.asAnon('select * from public.pools'), /permission denied/);
  await h.rejects(h.asAnon('select * from public.pool_contributions'), /permission denied/);
  await h.rejects(h.asAnon('select * from public.get_group_pools($1)', [g.id]), /permission denied/);
  await h.rejects(h.asAnon('select public.pledge_to_pool($1, 100)', [pool]), /permission denied/);

  // Статус меняет только создатель (организатор тоже нет, пока создатель в группе).
  await h.rejects(h.asUser(friend, `select public.set_pool_status($1, 'collected')`, [pool]), code('NOT_POOL_CREATOR'));
  await h.rejects(h.asUser(owner, `select public.set_pool_status($1, 'collected')`, [pool]), code('NOT_POOL_CREATOR'));
  await h.rejects(h.asUser(creator, `select public.set_pool_status($1, 'paid')`, [pool]), (e) => e.message === 'VALIDATION_FAILED' && e.detail === 'status');
  await h.asUser(creator, `select public.set_pool_status($1, 'collected')`, [pool]);
  await h.asUser(creator, `select public.set_pool_status($1, 'collecting')`, [pool]);
  // Пока не куплено, взнос можно изменить и отозвать.
  await h.asUser(owner, 'select public.withdraw_contribution($1)', [pool]);
  await h.asUser(owner, 'select public.withdraw_contribution($1)', [pool]);
  await h.asUser(owner, 'select public.pledge_to_pool($1, $2)', [pool, 15000]);
  await h.asUser(creator, `select public.set_pool_status($1, 'bought')`, [pool]);

  // После «куплено» взносы и статус не меняются.
  for (const [u, sql] of [
    [friend, 'select public.pledge_to_pool($1, 100)'], [owner, 'select public.withdraw_contribution($1)'],
    [creator, 'select public.set_contribution_transferred($1, true)'], [leaver, 'select public.pledge_to_pool($1, 100)'],
    [creator, `select public.set_pool_status($1, 'collecting')`], [creator, `select public.set_pool_status($1, 'cancelled')`],
  ]) await h.rejects(h.asUser(u, sql, [pool]), code('POOL_LOCKED'));
  const frozen = (await h.q('select count(*)::int n, sum(amount)::int s from public.pool_contributions where pool_id = $1', [pool])).rows[0];
  h.assert.deepEqual(frozen, { n: 3, s: 75000 });

  // Создатель ушёл до жеребьёвки — сбором управляет организатор. Ушёл получатель — сбор удаляется.
  const leaverPool = (await create(leaver, 'Торт', 10000, null, 'Уборщица')).rows[0].id;
  const forLeaver = (await create(friend, 'Цветы', 10000, await mid(leaver), null)).rows[0].id;
  await h.asUser(leaver, 'select public.leave_group($1)', [g.id]);
  await h.asUser(owner, `select public.set_pool_status($1, 'cancelled')`, [leaverPool]);
  h.assert.equal((await h.q('select status from public.pools where id = $1', [leaverPool])).rows[0].status, 'cancelled');
  h.assert.equal((await h.q('select count(*)::int n from public.pools where id = $1', [forLeaver])).rows[0].n, 0);

  // После жеребьёвки складчина работает так же и с парами не связана.
  await h.asUser(owner, 'select * from public.run_draw($1)', [g.id]);
  const after = (await create(recipient, 'Самовар', 20000, creatorMid, null)).rows[0].id;
  await h.asUser(friend, 'select public.pledge_to_pool($1, $2)', [after, 5000]);
  await invisible(creator, after);
  await invisible(recipient, pool);

  h.log('складчина: получатель не видит сбор и взносы, посторонний и аноним — ничего, статус только у создателя, после покупки всё заморожено');
}
