// Режим «Двойная тайна» (groups.hide_recipient): до дня вручения даритель не может узнать получателя
// ни через RPC, ни прямым select по таблицам. Классический режим не меняется. Песочница работает в обоих режимах.

let seq = 0;

async function makeGroup(h, n, hide) {
  const users = [];
  for (let i = 0; i < n; i++) users.push(await h.createUser({ email: `sm${++seq}@test.local` }));
  const g = (await h.asUser(users[0],
    `select * from public.create_group('Тайна', 1000, 'KZT', now() + interval '1 day', now() + interval '3 days', $1)`, [hide])).rows[0];
  for (const u of users.slice(1)) await h.asUser(u, 'select * from public.join_group($1)', [g.invite_code]);
  return { gid: g.id, owner: users[0], users, hide: g.hide_recipient };
}

async function pairsOf(h, gid) {
  return (await h.q(
    `select a.id, a.chat_id, a.giver_member_id, a.receiver_member_id, gm.user_id giver_user, rm.user_id receiver_user
     from public.assignments a
     join public.members gm on gm.id = a.giver_member_id
     join public.members rm on rm.id = a.receiver_member_id
     where a.group_id = $1 and a.status = 'active'`, [gid])).rows;
}

export default async function secretModeTests(h) {
  const code = (c) => ({ message: c });
  const prefix = (await h.q('select private.own_storage_prefix() p')).rows[0].p;

  // --- настройка режима и блокировка после жеребьёвки
  const classic = await makeGroup(h, 4, null);
  h.assert.equal(classic.hide, false, 'default is classic');
  const grp = await makeGroup(h, 5, false);
  const participant = grp.users[1];
  await h.rejects(h.asUser(participant, 'select * from public.update_group($1, p_hide_recipient => true)', [grp.gid]), code('NOT_ORGANIZER'));
  const upd = (await h.asUser(grp.owner, 'select hide_recipient from public.update_group($1, p_hide_recipient => true)', [grp.gid])).rows[0];
  h.assert.equal(upd.hide_recipient, true);
  h.assert.equal((await h.asUser(participant, 'select hide_recipient from public.groups where id = $1', [grp.gid])).rows[0].hide_recipient, true);
  h.log('режим выбирается при создании и в настройках, только организатором');

  await h.asUser(grp.owner, 'select * from public.run_draw($1)', [grp.gid]);
  await h.asUser(classic.owner, 'select * from public.run_draw($1)', [classic.gid]);
  await h.rejects(h.asUser(grp.owner, 'select * from public.update_group($1, p_hide_recipient => false)', [grp.gid]),
    { message: 'GROUP_LOCKED', detail: 'hide_recipient' });
  await h.rejects(h.q('update public.groups set hide_recipient = false where id = $1', [grp.gid]),
    { message: 'GROUP_LOCKED', detail: 'hide_recipient' });
  // Тот же режим и другие поля после жеребьёвки править можно.
  await h.asUser(grp.owner, `select * from public.update_group($1, p_name => 'Тайна 2', p_hide_recipient => true)`, [grp.gid]);
  h.log('после жеребьёвки режим заблокирован и в RPC, и триггером на таблице');

  const pairs = await pairsOf(h, grp.gid);
  const pair = pairs.find((p) => p.giver_user !== grp.owner && p.receiver_user !== grp.owner);
  const santa = pair.giver_user;
  const recipient = pair.receiver_user;

  // Вишлист получателя с картинкой из нашего бакета (путь содержит uid получателя).
  const img = `${prefix}wishlist/${recipient}/11111111-2222-4333-8444-555555555555.jpg`;
  await h.asUser(recipient, `update public.wishlists set do_not_gift = 'Не дарить носки', sizes = 'M' where member_id = $1`, [pair.receiver_member_id]);
  await h.asUser(recipient,
    `insert into public.wishlist_items (member_id, title, comment, image_url, position) values ($1, 'Книга', 'про горы', $2, 0), ($1, 'Чай', null, null, 1)`,
    [pair.receiver_member_id, img]);
  await h.q(`update public.profiles set display_name = 'Секретная Айгерим' where id = $1`, [recipient]);

  // --- 1. RPC: ни id, ни имени, ни аватара
  const mine = (await h.asUser(santa, 'select * from public.get_my_assignment($1)', [grp.gid])).rows;
  h.assert.equal(mine.length, 1);
  h.assert.equal(mine[0].recipient_hidden, true);
  h.assert.equal(mine[0].receiver_member_id, null);
  h.assert.equal(mine[0].receiver_display_name, null);
  h.assert.equal(mine[0].receiver_avatar_url, null);
  h.assert.equal(mine[0].chat_id, pair.chat_id);

  const wl = (await h.asUser(santa, 'select * from public.get_recipient_wishlist($1)', [grp.gid])).rows[0];
  h.assert.equal(wl.do_not_gift, 'Не дарить носки');
  h.assert.equal(wl.sizes, 'M');
  h.assert.deepEqual(wl.items.map((i) => i.title), ['Книга', 'Чай']);
  h.assert.ok(wl.items.every((i) => i.image_url === null), 'image path leaks uid');
  h.assert.ok(wl.items.every((i) => !('member_id' in i)));
  await h.rejects(h.asUser(grp.users[0], 'select * from public.get_recipient_wishlist($1)', [classic.gid]), code('NOT_MEMBER'));
  h.log('get_my_assignment и get_recipient_wishlist не отдают ни id, ни имени, ни аватара, ни картинки с uid');

  // Ни в одном ответе дарителю нет id получателя, его user_id или имени.
  const secrets = [pair.receiver_member_id, recipient, 'Секретная Айгерим'];
  const leaks = (rows) => secrets.filter((s) => JSON.stringify(rows).includes(s));

  // --- 1. прямой REST-доступ по таблицам
  const direct = {
    assignments: (await h.asUser(santa, 'select * from public.assignments')).rows,
    chats: (await h.asUser(santa, 'select * from public.chats where group_id = $1', [grp.gid])).rows,
    wishlists: (await h.asUser(santa, 'select * from public.wishlists')).rows.filter((w) => w.member_id === pair.receiver_member_id),
    wishlist_items: (await h.asUser(santa, 'select * from public.wishlist_items where member_id = $1', [pair.receiver_member_id])).rows,
    messages: (await h.asUser(santa, 'select * from public.messages')).rows,
    notifications: (await h.asUser(santa, 'select * from public.notifications')).rows,
    pools: (await h.asUser(santa, 'select * from public.pools')).rows,
    thanks: (await h.asUser(santa, 'select * from public.thanks')).rows,
  };
  h.assert.equal(direct.assignments.length, 0, 'giver reads own pair row in hidden mode');
  h.assert.equal(direct.chats.filter((c) => c.id === pair.chat_id).length, 0, 'giver reads chat row with receiver_member_id');
  h.assert.equal(direct.wishlists.length, 0);
  h.assert.equal(direct.wishlist_items.length, 0);
  h.assert.deepEqual(leaks(direct), [], 'direct table reads leak the recipient');
  h.assert.equal((await h.asUser(santa, 'select private.is_giver_of($1) v', [pair.receiver_member_id])).rows[0].v, false);
  h.log('прямой select по assignments/chats/wishlists/wishlist_items/messages/notifications/pools/thanks не выдаёт получателя');

  // Чат работает анонимно в обе стороны; ответы дарителю не содержат получателя.
  await h.asUser(santa, 'select * from public.send_message($1, $2, $3)', [pair.chat_id, 'Привет! Какой цвет любишь?', 'aaaaaaaa-1111-4111-8111-000000000001']);
  await h.asUser(recipient, 'select * from public.send_message($1, $2, $3)', [pair.chat_id, 'Синий', 'aaaaaaaa-1111-4111-8111-000000000002']);
  const chatRows = (await h.asUser(santa, 'select * from public.messages where chat_id = $1 order by created_at', [pair.chat_id])).rows;
  h.assert.deepEqual(chatRows.map((m) => m.author_role), ['santa', 'recipient']);
  const unread = (await h.asUser(santa, 'select * from public.get_unread_counts($1)', [grp.gid])).rows;
  h.assert.equal(unread[0].as_santa, 1);
  h.assert.deepEqual(leaks([chatRows, unread, mine, wl]), []);
  h.log('анонимный чат работает в обе стороны и не выдаёт получателя');

  // --- 2. уведомления дарителю без имени получателя
  const notes = (await h.asUser(santa, 'select kind, title, body, link from public.notifications where group_id = $1', [grp.gid])).rows;
  h.assert.ok(notes.some((n) => n.kind === 'message_to_santa'));
  h.assert.ok(notes.some((n) => n.kind === 'draw_done'));
  h.assert.deepEqual(leaks(notes), []);
  h.log('уведомления дарителю (жеребьёвка, сообщение) не содержат имени и id получателя');

  // Благодарность с фото (путь содержит uid получателя): до дня вручения Санта её не видит.
  const photo = `${recipient}/${pair.chat_id}.jpg`;
  await h.asUser(recipient, 'select * from public.send_thanks($1, $2, $3)', [pair.chat_id, 'Спасибо!', photo]);
  h.assert.equal((await h.asUser(santa, 'select count(*)::int n from public.thanks')).rows[0].n, 0);
  h.assert.equal((await h.asUser(recipient, 'select count(*)::int n from public.thanks')).rows[0].n, 1);
  h.assert.equal((await h.asUser(santa, 'select private.thanks_object_readable($1) v', [photo])).rows[0].v, false);
  h.assert.equal((await h.asUser(recipient, 'select private.thanks_object_readable($1) v', [photo])).rows[0].v, true);
  h.log('благодарность с фото (uid в пути) Санта увидит только в день вручения');

  // Получатель по-прежнему не видит Санту.
  const sc = (await h.asUser(recipient, 'select * from public.get_santa_chat($1)', [grp.gid])).rows;
  h.assert.deepEqual(Object.keys(sc[0]).sort(), ['chat_id', 'received', 'santa_left']);
  h.assert.equal((await h.asUser(recipient, 'select count(*)::int n from public.assignments where receiver_member_id = $1', [pair.receiver_member_id])).rows[0].n, 0);

  // --- 4. организатор: только числа
  h.assert.equal((await h.asUser(grp.owner, 'select count(*)::int n from public.assignments')).rows[0].n, 0, 'hidden mode: own pair too');
  const prog = (await h.asUser(grp.owner, 'select * from public.get_group_progress($1)', [grp.gid])).rows[0];
  h.assert.deepEqual(prog, { total: 5, bought: 0, received: 0 });
  h.log('организатор видит только числа прогресса');

  await h.rejects(h.asUser(santa, 'select public.reveal_my_pair($1)', [grp.gid]), code('REVEAL_NOT_YET'));

  // --- классический режим без изменений
  const cp = (await pairsOf(h, classic.gid))[0];
  const cm = (await h.asUser(cp.giver_user, 'select * from public.get_my_assignment($1)', [classic.gid])).rows[0];
  h.assert.equal(cm.recipient_hidden, false);
  h.assert.equal(cm.receiver_member_id, cp.receiver_member_id);
  h.assert.equal((await h.asUser(cp.giver_user, 'select count(*)::int n from public.assignments')).rows[0].n, 1);
  h.assert.equal((await h.asUser(cp.giver_user, 'select count(*)::int n from public.chats where id = $1', [cp.chat_id])).rows[0].n, 1);
  h.assert.equal((await h.asUser(cp.giver_user, 'select count(*)::int n from public.wishlists where member_id = $1', [cp.receiver_member_id])).rows[0].n, 1);
  const cimg = `${prefix}wishlist/${cp.receiver_user}/11111111-2222-4333-8444-666666666666.jpg`;
  await h.asUser(cp.receiver_user, `insert into public.wishlist_items (member_id, title, image_url) values ($1, 'Шарф', $2)`, [cp.receiver_member_id, cimg]);
  const cwl = (await h.asUser(cp.giver_user, 'select * from public.get_recipient_wishlist($1)', [classic.gid])).rows[0];
  h.assert.equal(cwl.items[0].image_url, cimg);
  h.log('классический режим: имя, пара, чат, вишлист и картинки как раньше');

  // --- 6. день вручения: скрытый режим ведёт себя как классический, раскрытие работает
  await h.q(`update public.groups set draw_at = now() - interval '3 days', exchange_at = now() - interval '1 minute' where id = $1`, [grp.gid]);
  const after = (await h.asUser(santa, 'select * from public.get_my_assignment($1)', [grp.gid])).rows[0];
  h.assert.equal(after.recipient_hidden, false);
  h.assert.equal(after.receiver_member_id, pair.receiver_member_id);
  h.assert.equal(after.receiver_display_name, 'Секретная Айгерим');
  h.assert.equal((await h.asUser(santa, 'select * from public.get_recipient_wishlist($1)', [grp.gid])).rows[0].items[0].image_url, img);
  h.assert.equal((await h.asUser(santa, 'select count(*)::int n from public.thanks')).rows[0].n, 1);
  await h.asUser(santa, 'select public.reveal_my_pair($1)', [grp.gid]);
  const reveals = (await h.asUser(recipient, 'select * from public.get_reveals($1)', [grp.gid])).rows;
  h.assert.equal(reveals.length, 1);
  h.assert.equal(reveals[0].receiver_member_id, pair.receiver_member_id);
  h.log('в день вручения даритель видит получателя, reveal_my_pair и get_reveals работают как раньше');

  // --- 5. песочница с ботами в скрытом режиме
  const guest = await h.createUser({ email: 'sm-sandbox@test.local' });
  const sgid = (await h.asUser(guest, 'select public.create_sandbox() id')).rows[0].id;
  await h.asUser(guest, 'select * from public.update_group($1, p_hide_recipient => true)', [sgid]);
  await h.asUser(guest, 'select * from public.run_draw($1)', [sgid]);
  const smine = (await h.asUser(guest, 'select * from public.get_my_assignment($1)', [sgid])).rows[0];
  h.assert.equal(smine.recipient_hidden, true);
  h.assert.equal(smine.receiver_display_name, null);
  h.assert.ok((await h.asUser(guest, 'select * from public.get_recipient_wishlist($1)', [sgid])).rows[0].items.length >= 2);
  const greet = (await h.asUser(guest, 'select author_role from public.messages where chat_id = (select chat_id from public.get_santa_chat($1))', [sgid])).rows;
  h.assert.deepEqual(greet, [{ author_role: 'santa' }]);
  await h.asUser(guest, 'select * from public.send_message($1, $2, $3)', [smine.chat_id, 'Какой у тебя размер?', 'aaaaaaaa-2222-4222-8222-000000000001']);
  const reply = (await h.asUser(guest, `select count(*)::int n from public.messages where chat_id = $1 and author_role = 'recipient'`, [smine.chat_id])).rows[0].n;
  h.assert.equal(reply, 1);
  await h.asUser(guest, 'select public.sandbox_skip_to_exchange($1)', [sgid]);
  h.assert.ok((await h.asUser(guest, 'select * from public.get_my_assignment($1)', [sgid])).rows[0].receiver_display_name);
  h.log('песочница: скрытый режим, бот отвечает, перемотка ко дню вручения раскрывает имя');
}
