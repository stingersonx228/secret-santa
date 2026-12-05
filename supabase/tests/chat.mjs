// Пара, статусы и чат: тесты 2, 3, 4 контракта и поведение send_message.

let seq = 0;

async function makeDrawnGroup(h, n) {
  const users = [];
  for (let i = 0; i < n; i++) users.push(await h.createUser({ email: `c${++seq}@test.local` }));
  const g = (await h.asUser(users[0],
    `select * from public.create_group('Чат', 1000, 'KZT', now() + interval '1 day', now() + interval '3 days')`)).rows[0];
  for (const u of users.slice(1)) await h.asUser(u, 'select * from public.join_group($1)', [g.invite_code]);
  await h.asUser(users[0], 'select * from public.run_draw($1)', [g.id]);
  const pairs = (await h.q(
    `select a.id, a.chat_id, a.giver_member_id, a.receiver_member_id, gm.user_id giver_user, rm.user_id receiver_user
     from public.assignments a
     join public.members gm on gm.id = a.giver_member_id
     join public.members rm on rm.id = a.receiver_member_id
     where a.group_id = $1`, [g.id])).rows;
  return { gid: g.id, owner: users[0], users, pairs };
}

export default async function chatTests(h) {
  const code = (c) => ({ message: c });
  const grp = await makeDrawnGroup(h, 5);
  const outsider = await h.createUser({ email: 'chat-out@test.local' });

  // Пара, где организатор не участвует ни как даритель, ни как получатель: на ней проверяем «чужой» доступ.
  const ownerMember = grp.pairs.find((p) => p.giver_user === grp.owner).giver_member_id;
  const foreign = grp.pairs.find((p) => p.giver_user !== grp.owner && p.receiver_member_id !== ownerMember);
  const santa = foreign.giver_user;
  const recipient = foreign.receiver_user;
  const stranger = grp.users.find((u) => ![santa, recipient, grp.owner].includes(u));

  // --- 3.5 Моя пара
  const mine = (await h.asUser(santa, 'select * from public.get_my_assignment($1)', [grp.gid])).rows;
  h.assert.equal(mine.length, 1);
  h.assert.equal(mine[0].receiver_member_id, foreign.receiver_member_id);
  h.assert.equal(mine[0].chat_id, foreign.chat_id);
  h.assert.equal(mine[0].bought, false);
  await h.rejects(h.asUser(outsider, 'select * from public.get_my_assignment($1)', [grp.gid]), code('NOT_MEMBER'));

  const sc = (await h.asUser(recipient, 'select * from public.get_santa_chat($1)', [grp.gid])).rows;
  h.assert.equal(sc.length, 1);
  h.assert.deepEqual(Object.keys(sc[0]).sort(), ['chat_id', 'received', 'santa_left']);
  h.assert.deepEqual(sc[0], { chat_id: foreign.chat_id, received: false, santa_left: false });
  h.log('get_my_assignment и get_santa_chat отдают ровно свою сторону пары');

  // --- тест 2: участник не читает чужие пары ни напрямую, ни фильтром
  const peek = await h.asUser(stranger, 'select * from public.assignments where receiver_member_id = $1 or giver_member_id = $2',
    [foreign.receiver_member_id, foreign.giver_member_id]);
  h.assert.equal(peek.rows.length, 0, 'stranger reads foreign pair');
  h.assert.equal((await h.asUser(recipient, 'select count(*)::int n from public.assignments where receiver_member_id = $1',
    [foreign.receiver_member_id])).rows[0].n, 0, 'recipient reads own pair row');
  h.log('тест 2: чужие пары не читаются ни select *, ни фильтром');

  // --- тест 3: организатор видит только свою пару и числа прогресса
  h.assert.equal((await h.asUser(grp.owner, 'select count(*)::int n from public.assignments')).rows[0].n, 1);
  const prog = (await h.asUser(grp.owner, 'select * from public.get_group_progress($1)', [grp.gid])).rows[0];
  h.assert.deepEqual(prog, { total: 5, bought: 0, received: 0 });
  await h.rejects(h.asUser(santa, 'select * from public.get_group_progress($1)', [grp.gid]), code('NOT_ORGANIZER'));
  h.log('тест 3: организатор не видит чужие пары, прогресс только числами');

  // --- send_message
  const send = (u, body, cid) => h.asUser(u, 'select * from public.send_message($1, $2, $3)', [foreign.chat_id, body, cid]);
  const m1 = (await send(santa, '  Привет! Ты любишь чай?  ', '11111111-1111-4111-8111-111111111111')).rows[0];
  h.assert.equal(m1.author_role, 'santa');
  h.assert.equal(m1.body, 'Привет! Ты любишь чай?');
  const dup = (await send(santa, 'другой текст', '11111111-1111-4111-8111-111111111111')).rows[0];
  h.assert.equal(dup.id, m1.id, 'retry created a duplicate');
  const m2 = (await send(recipient, 'Кофе!', '22222222-2222-4222-8222-222222222222')).rows[0];
  h.assert.equal(m2.author_role, 'recipient');
  await h.rejects(send(stranger, 'хочу подсмотреть', '33333333-3333-4333-8333-333333333333'), code('NOT_FOUND'));
  await h.rejects(send(grp.owner, 'я организатор', '33333333-3333-4333-8333-333333333334'), code('NOT_FOUND'));
  await h.rejects(send(santa, '   ', '44444444-4444-4444-8444-444444444444'), { message: 'VALIDATION_FAILED', detail: 'body' });
  await h.rejects(send(santa, 'x'.repeat(2001), '44444444-4444-4444-8444-444444444445'), { message: 'VALIDATION_FAILED', detail: 'body' });
  await h.rejects(send(santa, 'ok', null), { message: 'VALIDATION_FAILED', detail: 'client_id' });
  await h.rejects(h.asUser(santa, `insert into public.messages (chat_id, author_role, body, client_id) values ($1, 'recipient', 'подделка', gen_random_uuid())`, [foreign.chat_id]), /permission denied/);
  h.log('send_message: роль ставит сервер, повтор без дубля, посторонним NOT_FOUND, валидация, прямой записи нет');

  // История видна только сторонам чата.
  const hist = async (u) => (await h.asUser(u, 'select count(*)::int n from public.messages where chat_id = $1', [foreign.chat_id])).rows[0].n;
  h.assert.equal(await hist(santa), 2);
  h.assert.equal(await hist(recipient), 2);
  h.assert.equal(await hist(stranger), 0);
  h.assert.equal(await hist(grp.owner), 0);
  await h.rejects(h.asAnon('select * from public.messages'), /permission denied/);

  // --- тест 4: ответы получателю не содержат ни одного id дарителя
  const giverIds = [foreign.giver_member_id, foreign.giver_user, foreign.id];
  const responses = [
    (await h.asUser(recipient, 'select * from public.get_santa_chat($1)', [grp.gid])).rows,
    // Чат, где получатель сам даритель, законно содержит id его получателя (при цикле из двух это и есть его Санта),
    // поэтому проверяем все чаты, кроме него.
    (await h.asUser(recipient, 'select * from public.chats where id <> (select chat_id from public.get_my_assignment($1))', [grp.gid])).rows,
    (await h.asUser(recipient, 'select * from public.messages where chat_id = $1', [foreign.chat_id])).rows,
    (await h.asUser(recipient, 'select * from public.get_unread_counts($1)', [grp.gid])).rows,
    [m2],
  ];
  const raw = JSON.stringify(responses);
  for (const id of giverIds) h.assert.ok(!raw.includes(id), `recipient response leaks giver id ${id}`);
  h.log('тест 4: get_santa_chat, chats, messages, счётчики и ответ send_message получателя без id дарителя');

  // --- непрочитанное. Ответ стороны сам отмечает чат прочитанным для неё.
  const unread = async (u) => (await h.asUser(u, 'select * from public.get_unread_counts($1)', [grp.gid])).rows[0];
  h.assert.equal((await unread(recipient)).as_recipient, 0, 'reply did not mark chat read');
  h.assert.equal((await unread(santa)).as_santa, 1);
  await send(santa, 'А какой кофе?', '88888888-8888-4888-8888-888888888888');
  h.assert.equal((await unread(santa)).as_santa, 0, 'santa reply did not mark chat read');
  h.assert.equal((await unread(recipient)).as_recipient, 1);
  await h.asUser(recipient, 'select public.mark_chat_read($1)', [foreign.chat_id]);
  h.assert.equal((await unread(recipient)).as_recipient, 0);
  await h.rejects(h.asUser(stranger, 'select public.mark_chat_read($1)', [foreign.chat_id]), code('NOT_FOUND'));
  h.log('непрочитанное: считается по стороне, mark_chat_read обнуляет только свою');

  // --- лимит: 20 сообщений в минуту на сторону (у Санты уже 2)
  for (let i = 0; i < 18; i++) await send(santa, `сообщение ${i}`, `55555555-5555-4555-8555-${String(i).padStart(12, '0')}`);
  await h.rejects(send(santa, 'двадцать первое', '66666666-6666-4666-8666-666666666666'), code('RATE_LIMITED'));
  await send(recipient, 'а я могу', '77777777-7777-4777-8777-777777777777');
  h.log('лимит: 21-е сообщение Санты за минуту RATE_LIMITED, получатель пишет дальше');

  // --- статусы
  await h.asUser(santa, 'select public.set_bought($1, true)', [grp.gid]);
  await h.asUser(recipient, 'select public.set_received($1, true)', [grp.gid]);
  h.assert.deepEqual((await h.asUser(grp.owner, 'select * from public.get_group_progress($1)', [grp.gid])).rows[0], { total: 5, bought: 1, received: 1 });
  const after = (await h.asUser(santa, 'select bought, received from public.get_my_assignment($1)', [grp.gid])).rows[0];
  h.assert.deepEqual(after, { bought: true, received: true });
  h.assert.equal((await h.asUser(recipient, 'select received from public.get_santa_chat($1)', [grp.gid])).rows[0].received, true);
  await h.asUser(santa, 'select public.set_bought($1, false)', [grp.gid]);
  h.assert.equal((await h.asUser(santa, 'select bought from public.get_my_assignment($1)', [grp.gid])).rows[0].bought, false);
  await h.rejects(h.asUser(outsider, 'select public.set_bought($1, true)', [grp.gid]), code('NO_ASSIGNMENT'));
  await h.rejects(h.asUser(santa, 'select public.set_bought($1, null)', [grp.gid]), { message: 'VALIDATION_FAILED', detail: 'value' });

  // До жеребьёвки пары нет.
  const openG = (await h.asUser(outsider, `select * from public.create_group('Открытая', 1, 'KZT', now() + interval '1 day', now() + interval '2 days')`)).rows[0];
  h.assert.equal((await h.asUser(outsider, 'select * from public.get_my_assignment($1)', [openG.id])).rows.length, 0);
  h.assert.equal((await h.asUser(outsider, 'select * from public.get_santa_chat($1)', [openG.id])).rows.length, 0);
  await h.rejects(h.asUser(outsider, 'select public.set_received($1, true)', [openG.id]), code('NO_ASSIGNMENT'));
  h.log('статусы: куплено и получено обратимы, прогресс считает, до жеребьёвки пары нет');
}
