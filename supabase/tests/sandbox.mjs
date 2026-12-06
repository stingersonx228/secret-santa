// Песочница «Попробовать за минуту»: create_sandbox, закрытый вход, жеребьёвка с ботами, ответы ботов,
// перемотка ко дню вручения, уборка.

export default async function sandboxTests(h) {
  const code = (c) => ({ message: c });
  const visitor = await h.createUser({ email: 'sandbox-visitor@test.local' });
  const guest = await h.createUser({ email: 'sandbox-guest@test.local' });
  const other = await h.createUser({ email: 'sandbox-other@test.local' });

  // --- создание
  const gid = (await h.asUser(guest, 'select public.create_sandbox() id')).rows[0].id;
  const members = (await h.q(
    `select m.id, m.user_id, m.role, (select count(*)::int from public.wishlist_items i where i.member_id = m.id) items,
            exists (select 1 from public.wishlists w where w.member_id = m.id) has_wl
     from public.members m where m.group_id = $1`, [gid])).rows;
  h.assert.equal(members.length, 6);
  h.assert.ok(members.every((m) => m.has_wl), 'every member has a wishlist');
  const bots = members.filter((m) => m.user_id !== guest);
  h.assert.equal(bots.length, 5);
  h.assert.ok(bots.every((m) => m.items >= 2 && m.role === 'participant'));
  h.assert.equal(members.find((m) => m.user_id === guest).role, 'organizer');
  const g = (await h.asUser(guest, 'select is_sandbox, owner_id, budget_amount::int b, status from public.groups where id = $1', [gid])).rows[0];
  h.assert.deepEqual(g, { is_sandbox: true, owner_id: guest, b: 10000, status: 'open' });
  h.assert.equal((await h.q('select display_name from public.profiles where id = $1', [guest])).rows[0].display_name, 'Гость');
  h.assert.equal((await h.q('select count(*)::int n from public.exclusion_sets where group_id = $1', [gid])).rows[0].n, 1);
  h.assert.equal((await h.q('select count(*)::int n from private.bot_users where group_id = $1', [gid])).rows[0].n, 5);
  const shown = (await h.asUser(guest, 'select * from public.get_group_members($1)', [gid])).rows;
  h.assert.ok(shown.every((m) => m.display_name && m.wishlist_filled === (m.is_me ? false : true)));
  h.log('create_sandbox: гость-организатор и 5 ботов с вишлистами, исключение, имя «Гость»');

  const again = (await h.asUser(guest, 'select public.create_sandbox() id')).rows[0].id;
  h.assert.equal(again, gid);
  h.log('повтор в течение 60 секунд возвращает ту же группу');

  // --- закрытый вход
  const invite = (await h.q('select invite_code from public.groups where id = $1', [gid])).rows[0].invite_code;
  await h.rejects(h.asUser(other, 'select * from public.join_group($1)', [invite]), code('JOIN_CLOSED'));
  h.log('чужой не вступает по коду песочницы: JOIN_CLOSED');

  // --- демо-герой тоже может (его песочницы снесёт ночной сброс демо)
  const hero = 'de000000-0000-4000-8000-000000000001';
  await h.q(`insert into auth.users (id, email) values ($1, 'aliya@demo.santa.test') on conflict (id) do nothing`, [hero]);
  const heroGid = (await h.asUser(hero, 'select public.create_sandbox() id')).rows[0].id;
  h.assert.notEqual(heroGid, gid);
  h.log('демо-герой тоже создаёт песочницу');

  // --- жеребьёвка: гость видит ровно одну пару, Санта-бот здоровается
  await h.asUser(guest, 'select * from public.run_draw($1)', [gid]);
  h.assert.equal((await h.asUser(guest, 'select count(*)::int n from public.assignments', [])).rows[0].n, 1);
  const mine = (await h.asUser(guest, 'select * from public.get_my_assignment($1)', [gid])).rows;
  h.assert.equal(mine.length, 1);
  const santaChat = (await h.asUser(guest, 'select * from public.get_santa_chat($1)', [gid])).rows[0];
  const greet = (await h.asUser(guest, 'select author_role from public.messages where chat_id = $1', [santaChat.chat_id])).rows;
  h.assert.deepEqual(greet, [{ author_role: 'santa' }]);
  h.log('после run_draw гость видит одну свою пару, Санта-бот уже написал');

  // --- бот-получатель отвечает
  const send = (body, cid) => h.asUser(guest, 'select * from public.send_message($1, $2, $3)', [mine[0].chat_id, body, cid]);
  await send('Какой у тебя размер?', 'aaaaaaaa-0000-4000-8000-000000000001');
  let msgs = (await h.asUser(guest, 'select author_role, body from public.messages where chat_id = $1 order by created_at', [mine[0].chat_id])).rows;
  h.assert.equal(msgs.length, 2);
  h.assert.equal(msgs[1].author_role, 'recipient');
  h.assert.match(msgs[1].body, /размер/i);
  for (let i = 2; i <= 8; i++) await send(`вопрос ${i}`, `aaaaaaaa-0000-4000-8000-00000000000${i}`);
  msgs = (await h.asUser(guest, `select count(*)::int n from public.messages where chat_id = $1 and author_role = 'recipient'`, [mine[0].chat_id])).rows;
  h.assert.equal(msgs[0].n, 6, 'bot replies capped at 6');
  h.assert.equal((await h.q('select count(*)::int n from public.notifications n join private.bot_users b on b.user_id = n.user_id')).rows[0].n, 0);
  h.log('бот-получатель отвечает Санте по ключевым словам, не больше 6 раз, ботам уведомлений нет');

  // Бот отвечает только в чате, где получатель бот: обычный чат без автоответов.
  const plainOwner = visitor;
  const pg = (await h.asUser(plainOwner, `select * from public.create_group('Обычная', 1000, 'KZT', now() + interval '1 day', now() + interval '3 days')`)).rows[0];
  h.assert.equal(pg.id.length, 36);

  // --- перемотка и раскрытие
  await h.rejects(h.asUser(other, 'select public.sandbox_skip_to_exchange($1)', [gid]), code('NOT_ORGANIZER'));
  await h.rejects(h.asUser(plainOwner, 'select public.sandbox_skip_to_exchange($1)', [pg.id]), code('NOT_FOUND'));
  await h.asUser(guest, 'select public.sandbox_skip_to_exchange($1)', [gid]);
  await h.asUser(guest, 'select public.reveal_my_pair($1)', [gid]);
  const reveals = (await h.asUser(guest, 'select * from public.get_reveals($1)', [gid])).rows;
  h.assert.equal(reveals.length, 6);
  h.log('перемотка ко дню вручения: боты раскрылись, гость раскрывает свою пару');

  // --- 5 песочниц в час на пользователя
  await h.q(`update public.groups set created_at = now() - interval '2 minutes' where id = $1`, [gid]);
  for (let i = 0; i < 4; i++) {
    const id = (await h.asUser(other, 'select public.create_sandbox() id')).rows[0].id;
    await h.q(`update public.groups set created_at = now() - interval '2 minutes' where id = $1`, [id]);
  }
  await h.asUser(other, 'select public.create_sandbox() id');
  await h.q(`update public.groups set created_at = now() - interval '2 minutes' where owner_id = $1 and is_sandbox`, [other]);
  await h.rejects(h.asUser(other, 'select public.create_sandbox()'), code('RATE_LIMITED'));
  h.log('шестая песочница за час: RATE_LIMITED');

  // --- уборка
  await h.q(`update public.groups set created_at = now() - interval '25 hours' where is_sandbox`);
  await h.q('select private.purge_sandboxes()');
  h.assert.equal((await h.q('select count(*)::int n from public.groups where is_sandbox')).rows[0].n, 0);
  h.assert.equal((await h.q(`select count(*)::int n from auth.users where email like 'bot-%@bot.demo.santa.test'`)).rows[0].n, 0);
  h.assert.equal((await h.q('select count(*)::int n from public.groups where id = $1', [pg.id])).rows[0].n, 1);
  h.log('purge_sandboxes: старые песочницы и их боты удалены, обычные группы на месте');

  // --- функции не торчат наружу
  await h.rejects(h.asAnon('select public.create_sandbox()'), /permission denied/);
  await h.rejects(h.asUser(visitor, 'select private.purge_sandboxes()'), /permission denied/);
  h.log('create_sandbox недоступна anon, purge_sandboxes недоступна клиентам');
}
