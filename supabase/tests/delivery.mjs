// Бонус «анонимная доставка»: пункт выдачи получателя видит только его Санта, трек и код получения — только
// получатель. Ни в ответах RPC, ни в уведомлениях нет имён и id другой стороны. Данные удаляются при уходе и после вручения.

let seq = 0;

async function makeGroup(h, n, hide = false) {
  const users = [];
  for (let i = 0; i < n; i++) users.push(await h.createUser({ email: `d${++seq}@test.local` }));
  const g = (await h.asUser(users[0],
    `select * from public.create_group('Доставка', 1000, 'KZT', now() + interval '1 day', now() + interval '3 days', $1)`, [hide])).rows[0];
  for (const u of users.slice(1)) await h.asUser(u, 'select * from public.join_group($1)', [g.invite_code]);
  return { gid: g.id, owner: users[0], users };
}

async function pairsOf(h, gid) {
  return (await h.q(
    `select a.chat_id, gm.user_id giver_user, rm.user_id receiver_user
     from public.assignments a
     join public.members gm on gm.id = a.giver_member_id
     join public.members rm on rm.id = a.receiver_member_id
     where a.group_id = $1 and a.status = 'active'`, [gid])).rows;
}

const ID_LIKE = /[0-9a-f]{8}-[0-9a-f]{4}-/i;

export default async function deliveryTests(h) {
  const code = (c) => ({ message: c });
  const grp = await makeGroup(h, 5);
  const outsider = await h.createUser({ email: 'd-outsider@test.local' });

  // --- до жеребьёвки: свой пункт задаёт и читает только сам участник
  const point = 'Постамат Kaspi, Алматы, ТРЦ Dostyk Plaza';
  for (const [i, u] of grp.users.entries()) {
    await h.asUser(u, 'select public.set_my_delivery_point($1, $2)', [grp.gid, `${point}, ячейка ${i}`]);
  }
  const mine = (await h.asUser(grp.users[1], 'select point from public.get_my_delivery_point($1)', [grp.gid])).rows;
  h.assert.deepEqual(mine, [{ point: `${point}, ячейка 1` }]);
  await h.rejects(h.asUser(grp.users[1], 'select public.set_my_delivery_point($1, $2)', [grp.gid, 'ab']), code('VALIDATION_FAILED'));
  await h.rejects(h.asUser(grp.users[1], 'select public.set_my_delivery_point($1, $2)', [grp.gid, 'x'.repeat(301)]), code('VALIDATION_FAILED'));
  await h.rejects(h.asUser(outsider, 'select * from public.get_my_delivery_point($1)', [grp.gid]), code('NOT_MEMBER'));
  await h.rejects(h.asUser(outsider, 'select public.set_my_delivery_point($1, $2)', [grp.gid, point]), code('NOT_MEMBER'));
  await h.rejects(h.asUser(grp.users[1], 'select * from public.get_recipient_delivery($1)', [grp.gid]), code('NO_ASSIGNMENT'));
  await h.rejects(h.asAnon('select * from public.get_my_delivery_point($1)', [grp.gid]), /permission denied/);
  for (const table of ['delivery_points', 'shipments']) {
    await h.rejects(h.asUser(grp.users[1], `select * from public.${table}`), /permission denied/);
    await h.rejects(h.asAnon(`select * from public.${table}`), /permission denied/);
  }
  await h.rejects(h.asUser(grp.users[1], 'insert into public.delivery_points (member_id, group_id, point) select id, group_id, $2 from public.members where group_id = $1 limit 1', [grp.gid, point]), /permission denied/);
  h.log('доставка: пункт пишет и читает только сам участник, таблицы закрыты, до жеребьёвки Санте нечего видеть');

  // --- после жеребьёвки: Санта видит пункт своего получателя, и только его
  await h.asUser(grp.owner, 'select * from public.run_draw($1)', [grp.gid]);
  const pairs = await pairsOf(h, grp.gid);
  for (const p of pairs) {
    const idx = grp.users.indexOf(p.receiver_user);
    const rows = (await h.asUser(p.giver_user, 'select * from public.get_recipient_delivery($1)', [grp.gid])).rows;
    h.assert.equal(rows.length, 1);
    h.assert.equal(rows[0].point, `${point}, ячейка ${idx}`);
    h.assert.equal(rows[0].sent_at, null);
    h.assert.ok(!Object.values(rows[0]).some((v) => typeof v === 'string' && ID_LIKE.test(v)), 'ids leaked');
  }
  h.log('доставка: каждый Санта видит пункт только своего получателя, без id людей');

  // Пара без организатора: на ней проверяем уведомления и отправку.
  const pair = pairs.find((p) => p.giver_user !== grp.owner && p.receiver_user !== grp.owner);
  const { chat_id: chat, giver_user: santa, receiver_user: recipient } = pair;

  // Получатель сменил пункт — Санте одно уведомление без имени получателя; повтор того же адреса не шлёт второе.
  await h.asUser(recipient, 'select public.set_my_delivery_point($1, $2)', [grp.gid, 'Пункт выдачи Wildberries, Астана, Кенесары 40']);
  await h.asUser(recipient, 'select public.set_my_delivery_point($1, $2)', [grp.gid, 'Пункт выдачи Wildberries, Астана, Кенесары 40']);
  const pointNotes = (await h.q(`select user_id, body, link from public.notifications where kind = 'delivery_point_set'`)).rows;
  h.assert.equal(pointNotes.length, 1);
  h.assert.equal(pointNotes[0].user_id, santa);
  h.assert.equal(pointNotes[0].link, `/groups/${grp.gid}/gift`);
  h.assert.ok(!pointNotes[0].body.includes(recipient) && !ID_LIKE.test(pointNotes[0].body));

  // --- отправка
  await h.rejects(h.asUser(santa, 'select public.set_shipment($1, $2, $3, $4)', [grp.gid, 'Kaspi', '', '']), code('VALIDATION_FAILED'));
  await h.rejects(h.asUser(santa, 'select public.set_shipment($1, $2, $3, $4)', [grp.gid, '', 'x'.repeat(81), '']), code('VALIDATION_FAILED'));
  await h.rejects(h.asUser(outsider, 'select public.set_shipment($1, $2, $3, $4)', [grp.gid, 'Kaspi', 'T1', '']), code('NOT_MEMBER'));
  await h.asUser(santa, 'select public.set_shipment($1, $2, $3, $4)', [grp.gid, 'Kaspi Доставка', 'KZ123456789', '482913']);
  const incoming = (await h.asUser(recipient, 'select service, tracking, pickup_code from public.get_incoming_shipment($1)', [grp.gid])).rows;
  h.assert.deepEqual(incoming, [{ service: 'Kaspi Доставка', tracking: 'KZ123456789', pickup_code: '482913' }]);
  // Отправка видна только этим двоим: остальные видят лишь свою.
  for (const u of grp.users.filter((x) => x !== recipient)) {
    const seen = (await h.asUser(u, 'select tracking from public.get_incoming_shipment($1)', [grp.gid])).rows;
    h.assert.ok(seen.every((r) => r.tracking !== 'KZ123456789'), 'foreign shipment visible');
  }
  const bought = (await h.asUser(santa, 'select bought from public.get_my_assignment($1)', [grp.gid])).rows[0].bought;
  h.assert.equal(bought, true);
  const shipNotes = (await h.q(`select user_id, body, link from public.notifications where kind = 'gift_shipped'`)).rows;
  h.assert.equal(shipNotes.length, 1);
  h.assert.equal(shipNotes[0].user_id, recipient);
  h.assert.equal(shipNotes[0].link, `/groups/${grp.gid}/santa`);
  h.assert.ok(!shipNotes[0].body.includes(santa) && !ID_LIKE.test(shipNotes[0].body));
  // Организатор не видит ни пунктов, ни отправок чужих пар.
  const org = (await h.asUser(grp.owner, 'select point, tracking from public.get_recipient_delivery($1)', [grp.gid])).rows[0];
  h.assert.notEqual(org.tracking, 'KZ123456789');
  // Пустая форма отменяет отправку.
  await h.asUser(santa, 'select public.set_shipment($1, $2, $3, $4)', [grp.gid, '', '', '']);
  h.assert.equal((await h.asUser(recipient, 'select count(*)::int n from public.get_incoming_shipment($1)', [grp.gid])).rows[0].n, 0);
  await h.asUser(santa, 'select public.set_shipment($1, $2, $3, $4)', [grp.gid, 'Казпочта', 'RR000111222KZ', '']);
  h.log('доставка: трек и код видит только получатель, «отправил» = «купил», уведомления без имён, отмена работает');

  // --- уход получателя: пункт удаляется сразу, отправка уходит с чатом
  await h.asUser(recipient, 'select public.delete_my_account()');
  h.assert.equal((await h.q('select count(*)::int n from public.delivery_points p join public.members m on m.id = p.member_id where m.user_id is null')).rows[0].n, 0);
  h.assert.equal((await h.q('select count(*)::int n from public.shipments where chat_id = $1', [chat])).rows[0].n, 0);
  h.log('доставка: удаление аккаунта стирает пункт и отправку');

  // --- уборка через 7 дней после вручения
  await h.q(`update public.groups set draw_at = now() - interval '20 days', exchange_at = now() - interval '8 days' where id = $1`, [grp.gid]);
  await h.q('select private.purge_deliveries()');
  h.assert.equal((await h.q('select count(*)::int n from public.delivery_points where group_id = $1', [grp.gid])).rows[0].n, 0);
  h.assert.equal((await h.q('select count(*)::int n from public.shipments where group_id = $1', [grp.gid])).rows[0].n, 0);
  await h.rejects(h.asUser(santa, 'select private.purge_deliveries()'), /permission denied/);
  h.log('доставка: через 7 дней после вручения адреса и треки удаляются');

  // --- «Двойная тайна»: пункт виден, а имя и id получателя — нет
  const hidden = await makeGroup(h, 4, true);
  for (const u of hidden.users) await h.asUser(u, 'select public.set_my_delivery_point($1, $2)', [hidden.gid, 'Казпочта, до востребования']);
  await h.asUser(hidden.owner, 'select * from public.run_draw($1)', [hidden.gid]);
  for (const p of await pairsOf(h, hidden.gid)) {
    const row = (await h.asUser(p.giver_user, 'select * from public.get_recipient_delivery($1)', [hidden.gid])).rows[0];
    h.assert.equal(row.point, 'Казпочта, до востребования');
    h.assert.ok(!Object.values(row).some((v) => typeof v === 'string' && ID_LIKE.test(v)));
  }
  h.log('доставка: в «Двойной тайне» Санта видит пункт, но не имя и не id получателя');

  // --- пробная группа: у ботов есть пункты, бот-Санта отправляет посетителю сам
  const guest = await h.createUser({ email: 'd-guest@test.local' });
  const sid = (await h.asUser(guest, 'select public.create_sandbox() id')).rows[0].id;
  h.assert.equal((await h.q('select count(*)::int n from public.delivery_points where group_id = $1', [sid])).rows[0].n, 5);
  await h.asUser(guest, 'select public.set_my_delivery_point($1, $2)', [sid, 'Постамат Kaspi у дома']);
  await h.asUser(guest, 'select * from public.run_draw($1)', [sid]);
  const gift = (await h.asUser(guest, 'select service, tracking from public.get_incoming_shipment($1)', [sid])).rows;
  h.assert.equal(gift.length, 1);
  h.assert.match(gift[0].tracking, /^DEMO-/);
  h.assert.ok((await h.asUser(guest, 'select point from public.get_recipient_delivery($1)', [sid])).rows[0].point.length > 3);
  h.assert.equal((await h.q(`select count(*)::int n from public.notifications where kind = 'gift_shipped' and user_id = $1`, [guest])).rows[0].n, 1);
  h.log('доставка в пробной группе: у ботов пункты, бот-Санта отправляет посетителю сам');
}
