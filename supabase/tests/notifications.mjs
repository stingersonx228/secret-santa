// Уведомления: события, повторы, частота сообщений, язык, анонимность, напоминания.

let seq = 0;

async function makeGroup(h, n) {
  const users = [];
  for (let i = 0; i < n; i++) users.push(await h.createUser({ email: `n${++seq}@test.local` }));
  const g = (await h.asUser(users[0],
    `select * from public.create_group('Офис <b>', 1000, 'KZT', now() + interval '1 day', now() + interval '10 days')`)).rows[0];
  for (const u of users.slice(1)) await h.asUser(u, 'select * from public.join_group($1)', [g.invite_code]);
  const mids = [];
  for (const u of users) mids.push((await h.asUser(u, 'select public.get_my_member_id($1) id', [g.id])).rows[0].id);
  return { gid: g.id, owner: users[0], users, mids };
}

const feed = async (h, u, kind) =>
  (await h.asUser(u, `select * from public.notifications where ($1::text is null or kind = $1) order by created_at`, [kind ?? null])).rows;

export default async function notificationTests(h) {
  // --- жеребьёвка: всем участникам, на их языке, один раз
  const grp = await makeGroup(h, 4);
  await h.asUser(grp.users[1], "update public.profiles set locale = 'kk' where id = $1", [grp.users[1]]);
  await h.asUser(grp.users[2], "update public.profiles set locale = 'en' where id = $1", [grp.users[2]]);
  await h.asUser(grp.owner, 'select * from public.run_draw($1)', [grp.gid]);
  for (const u of grp.users) h.assert.equal((await feed(h, u, 'draw_done')).length, 1);
  h.assert.equal((await feed(h, grp.users[1], 'draw_done'))[0].title, 'Жеребе тартылды');
  h.assert.equal((await feed(h, grp.users[2], 'draw_done'))[0].title, 'The draw is done');
  const ru = (await feed(h, grp.owner, 'draw_done'))[0];
  h.assert.equal(ru.title, 'Жеребьёвка проведена');
  h.assert.match(ru.body, /«Офис <b>»/);
  h.assert.equal(ru.link, `/groups/${grp.gid}/gift`);
  h.log('жеребьёвка: уведомление каждому участнику на его языке (ru/kk/en), со ссылкой на «Кому я дарю»');

  // --- чужие уведомления не видны, писать напрямую нельзя
  const outsider = await h.createUser({ email: 'n-out@test.local' });
  h.assert.equal((await feed(h, outsider)).length, 0);
  h.assert.equal((await h.asUser(grp.owner, 'select count(*)::int n from public.notifications')).rows[0].n, 1, 'sees foreign notifications');
  await h.rejects(h.asAnon('select * from public.notifications'), /permission denied/);
  await h.rejects(h.asUser(grp.owner, `insert into public.notifications (user_id, kind, title, body, dedupe_key) values ($1, 'x', 'x', 'x', 'x')`, [grp.owner]), /permission denied/);
  await h.rejects(h.asUser(grp.owner, 'select private.notify($1, null, $2, $3)', [grp.owner, 'draw_done', 'k']), /permission denied/);

  // --- сообщения: второй стороне, не чаще раза в 15 минут, пока прошлое не прочитано
  const pair = (await h.q(
    `select a.chat_id, a.id, a.giver_member_id, gm.user_id giver, rm.user_id receiver from public.assignments a
     join public.members gm on gm.id = a.giver_member_id join public.members rm on rm.id = a.receiver_member_id
     where a.group_id = $1 limit 1`, [grp.gid])).rows[0];
  const send = (u, body) => h.asUser(u, 'select * from public.send_message($1, $2, gen_random_uuid())', [pair.chat_id, body]);
  await send(pair.giver, 'Привет');
  await send(pair.giver, 'Ещё вопрос');
  const toRecipient = await feed(h, pair.receiver, 'message_to_recipient');
  h.assert.equal(toRecipient.length, 1, 'throttle failed');
  h.assert.equal((await feed(h, pair.giver, 'message_to_recipient')).length, 0, 'author notified about own message');
  h.assert.ok(['Тайный Санта написал вам', 'Құпия Санта сізге жазды', 'Your Secret Santa wrote to you'].includes(toRecipient[0].title));
  h.assert.ok(!toRecipient[0].body.includes('Привет'), 'message text leaked into notification');
  // Ссылка ведёт прямо в чат и содержит только id чата, который получатель и так знает.
  h.assert.equal(toRecipient[0].link, `/groups/${grp.gid}/chat/${pair.chat_id}`);
  h.assert.ok(!toRecipient[0].link.includes(pair.giver_member_id) && !toRecipient[0].link.includes(pair.giver), 'giver leaked into link');
  const marked = (await h.asUser(pair.receiver, 'select public.mark_notifications_read($1::uuid[]) n', [[toRecipient[0].id]])).rows[0].n;
  h.assert.equal(marked, 1);
  await send(pair.giver, 'После прочтения');
  h.assert.equal((await feed(h, pair.receiver, 'message_to_recipient')).length, 2, 'no notification after read');
  await send(pair.receiver, 'Ответ');
  h.assert.equal((await feed(h, pair.giver, 'message_to_santa')).length, 1);
  h.log('сообщения: уведомление второй стороне без текста, не чаще раза в 15 минут, пока не прочитано');

  // --- анонимность: в уведомлениях получателя нет ни одного id дарителя
  const raw = JSON.stringify(await feed(h, pair.receiver));
  for (const id of [pair.giver, pair.giver_member_id, pair.id]) h.assert.ok(!raw.includes(id), `notification leaks giver id ${id}`);
  h.log('анонимность: уведомления получателя без id дарителя');

  // --- mark_notifications_read без списка читает всё своё
  const all = (await h.asUser(grp.owner, 'select public.mark_notifications_read() n')).rows[0].n;
  h.assert.ok(all >= 1);
  h.assert.equal((await h.asUser(grp.owner, 'select count(*)::int n from public.notifications where read_at is null')).rows[0].n, 0);

  // --- автожеребьёвка невозможна: организатору один раз
  const bad = await makeGroup(h, 3);
  await h.asUser(bad.owner, 'select public.add_exclusion($1, $2::uuid[])', [bad.gid, [bad.mids[0], bad.mids[1]]]);
  await h.q(`update public.groups set draw_at = now() - interval '1 minute' where id = $1`, [bad.gid]);
  await h.q('select private.auto_draw()');
  await h.q('select private.auto_draw()');
  h.assert.equal((await feed(h, bad.owner, 'draw_failed')).length, 1);
  h.assert.equal((await feed(h, bad.users[1], 'draw_failed')).length, 0);
  h.log('автожеребьёвка невозможна: уведомление только организатору и один раз');

  // --- выход участника: новый получатель или «получатель ушёл»
  const lg = await makeGroup(h, 4);
  await h.asUser(lg.owner, 'select * from public.run_draw($1)', [lg.gid]);
  const leaver = lg.users[3];
  const santaOfLeaver = (await h.q(
    `select gm.user_id from public.assignments a join public.members gm on gm.id = a.giver_member_id
     where a.receiver_member_id = $1`, [lg.mids[3]])).rows[0].user_id;
  const leaverGivesTo = (await h.q('select receiver_member_id from public.assignments where giver_member_id = $1', [lg.mids[3]])).rows[0].receiver_member_id;
  const santaMember = (await h.q('select id from public.members where user_id = $1 and group_id = $2', [santaOfLeaver, lg.gid])).rows[0].id;
  await h.asUser(leaver, 'select public.delete_my_account()');
  const expectKind = santaMember === leaverGivesTo ? 'recipient_left' : 'new_recipient';
  h.assert.equal((await feed(h, santaOfLeaver, expectKind)).length, 1, `expected ${expectKind}`);
  h.log(`выход участника: его Санта получает «${expectKind}»`);

  // --- напоминания: за 3 и 1 день, не раньше 08:00 по Алматы, без повторов
  const rg = await makeGroup(h, 3);
  await h.asUser(rg.owner, 'select * from public.run_draw($1)', [rg.gid]);
  // Вручение 10 декабря 18:00 по Алматы; «сейчас» 7 декабря.
  await h.q(`update public.groups set draw_at = '2026-12-01 10:00+05', exchange_at = '2026-12-10 18:00+05' where id = $1`, [rg.gid]);
  h.assert.equal((await h.q(`select private.send_reminders('2026-12-07 07:30+05')`)).rows[0].send_reminders, 0, 'woke people before 08:00');
  await h.q(`select private.send_reminders('2026-12-07 09:00+05')`);
  await h.q(`select private.send_reminders('2026-12-07 15:00+05')`);
  for (const u of rg.users) h.assert.equal((await feed(h, u, 'exchange_soon_3d')).length, 1);
  await h.q(`select private.send_reminders('2026-12-08 09:00+05')`);
  for (const u of rg.users) h.assert.equal((await feed(h, u, 'exchange_soon_3d')).length, 1, 'reminded on day 2');
  await h.q(`select private.send_reminders('2026-12-09 12:00+05')`);
  for (const u of rg.users) h.assert.equal((await feed(h, u, 'exchange_soon_1d')).length, 1);
  h.log('напоминания: за 3 и за 1 день, не раньше 08:00 по Алматы, без повторов');

  // --- экранирование для писем
  h.assert.equal((await h.q(`select private.html_escape('<script>"&')`)).rows[0].html_escape, '&lt;script&gt;&quot;&amp;');
  // Ключи Mailjet длинные: base64 в Postgres режет строку на 76 символов, заголовок должен быть одной строкой.
  const key = 'k'.repeat(32), secret = 's'.repeat(32);
  const auth = (await h.q('select private.basic_auth($1, $2) a', [key, secret])).rows[0].a;
  h.assert.equal(auth, 'Basic ' + Buffer.from(`${key}:${secret}`).toString('base64'));
  await h.rejects(h.asUser(grp.owner, 'select private.send_pending_emails()'), /permission denied/);
  await h.rejects(h.asUser(grp.owner, "select private.basic_auth('a', 'b')"), /permission denied/);
  h.log('письма: имена групп экранируются, отправка недоступна клиентам');
}
