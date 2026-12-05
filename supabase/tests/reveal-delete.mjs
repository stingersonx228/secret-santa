// Раскрытие (тест 8) и удаление аккаунта (тест 9, SPEC 3.9, решение Q1).

let seq = 0;

async function makeGroup(h, n) {
  const users = [];
  for (let i = 0; i < n; i++) users.push(await h.createUser({ email: `r${++seq}@test.local` }));
  const g = (await h.asUser(users[0],
    `select * from public.create_group('R', 1000, 'KZT', now() + interval '1 day', now() + interval '3 days')`)).rows[0];
  for (const u of users.slice(1)) await h.asUser(u, 'select * from public.join_group($1)', [g.invite_code]);
  const mids = [];
  for (const u of users) mids.push((await h.asUser(u, 'select public.get_my_member_id($1) id', [g.id])).rows[0].id);
  return { gid: g.id, owner: users[0], users, mids, code: g.invite_code };
}

// Жеребьёвка с заданными парами: order[i] дарит order[i+1] по кругу, или явный список пар [giver, receiver].
async function drawFixed(h, grp, pairs) {
  for (const [g, r] of pairs) {
    const chat = (await h.q('insert into public.chats (group_id, receiver_member_id) values ($1, $2) returning id', [grp.gid, grp.mids[r]])).rows[0].id;
    await h.q('insert into public.assignments (group_id, giver_member_id, receiver_member_id, chat_id) values ($1, $2, $3, $4)',
      [grp.gid, grp.mids[g], grp.mids[r], chat]);
    await h.q(`insert into public.messages (chat_id, author_role, body, client_id) values ($1, 'santa', 'привет', gen_random_uuid())`, [chat]);
  }
  await h.q(`update public.groups set status = 'drawn', drawn_at = now() where id = $1`, [grp.gid]);
}

export default async function revealDeleteTests(h) {
  const code = (c) => ({ message: c });

  // --- тест 8: раскрытие
  const rg = await makeGroup(h, 4);
  await h.asUser(rg.owner, 'select * from public.run_draw($1)', [rg.gid]);
  const [a, b] = rg.users;
  await h.rejects(h.asUser(a, 'select public.reveal_my_pair($1)', [rg.gid]), code('REVEAL_NOT_YET'));
  await h.q(`update public.groups set draw_at = now() - interval '3 days', exchange_at = now() - interval '1 minute' where id = $1`, [rg.gid]);
  await h.asUser(a, 'select public.reveal_my_pair($1)', [rg.gid]);
  await h.rejects(h.asUser(a, 'select public.reveal_my_pair($1)', [rg.gid]), code('ALREADY_REVEALED'));
  const outsider = await h.createUser({ email: 'r-out@test.local' });
  await h.rejects(h.asUser(outsider, 'select public.reveal_my_pair($1)', [rg.gid]), code('NO_ASSIGNMENT'));
  await h.rejects(h.asUser(outsider, 'select * from public.get_reveals($1)', [rg.gid]), code('NOT_MEMBER'));
  for (const u of rg.users) {
    const rev = (await h.asUser(u, 'select * from public.get_reveals($1)', [rg.gid])).rows;
    h.assert.equal(rev.length, 1);
    h.assert.equal(rev[0].giver_member_id, rg.mids[0]);
    h.assert.ok(rev[0].giver_display_name !== undefined && rev[0].receiver_member_id);
    const visible = (await h.asUser(u, 'select count(*)::int n from public.assignments where group_id = $1', [rg.gid])).rows[0].n;
    h.assert.equal(visible, u === a ? 1 : 2, 'unrevealed pairs leak after reveal');
  }
  // Раскрыть можно только свою пару: у функции нет параметра «чью», b раскрывает свою.
  await h.asUser(b, 'select public.reveal_my_pair($1)', [rg.gid]);
  h.assert.equal((await h.asUser(rg.users[2], 'select * from public.get_reveals($1)', [rg.gid])).rows.length, 2);
  h.log('тест 8: до вручения нельзя, повтор нельзя, раскрытая пара видна всем, нераскрытые скрыты');

  // --- тест 9a: до жеребьёвки участник исчезает вместе с исключениями
  const og = await makeGroup(h, 4);
  await h.asUser(og.owner, 'select public.add_exclusion($1, $2::uuid[])', [og.gid, [og.mids[1], og.mids[2]]]);
  await h.rejects(h.asUser(og.owner, 'select public.delete_my_account()'), (e) => {
    h.assert.equal(e.message, 'OWNER_MUST_TRANSFER');
    h.assert.deepEqual(JSON.parse(e.detail), [og.gid]);
    return true;
  });
  await h.asUser(og.users[1], 'select public.delete_my_account()');
  h.assert.equal((await h.q('select count(*)::int n from auth.users where id = $1', [og.users[1]])).rows[0].n, 0);
  h.assert.equal((await h.q('select count(*)::int n from public.profiles where id = $1', [og.users[1]])).rows[0].n, 0);
  h.assert.equal((await h.q('select count(*)::int n from public.members where id = $1', [og.mids[1]])).rows[0].n, 0);
  h.assert.equal((await h.q('select count(*)::int n from public.exclusion_sets where group_id = $1', [og.gid])).rows[0].n, 0);
  h.assert.equal((await h.asUser(og.owner, 'select * from public.draw_check($1)', [og.gid])).rows[0].participant_count, 3);
  h.log('тест 9: до жеребьёвки удаление убирает участника, исключения, профиль и auth.users; организатору OWNER_MUST_TRANSFER');

  // --- тест 9b: после жеребьёвки, даритель вышедшего получает его получателя (Q1)
  // Круг 0->1->2->3->4->0, уходит 2: 1 начинает дарить 3.
  const dg = await makeGroup(h, 5);
  await drawFixed(h, dg, [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0]]);
  const oldChats = (await h.q('select id from public.chats where group_id = $1 and receiver_member_id = any($2::uuid[])', [dg.gid, [dg.mids[2], dg.mids[3]]])).rows.map((r) => r.id);
  await h.asUser(dg.users[2], 'insert into public.wishlist_items (member_id, title) values ($1, $2)', [dg.mids[2], 'уйдёт']);
  await h.asUser(dg.users[2], 'select public.delete_my_account()');
  const g1 = (await h.asUser(dg.users[1], 'select * from public.get_my_assignment($1)', [dg.gid])).rows[0];
  h.assert.equal(g1.receiver_member_id, dg.mids[3], 'giver of leaver was not reassigned');
  const x = (await h.asUser(dg.users[3], 'select * from public.get_santa_chat($1)', [dg.gid])).rows[0];
  h.assert.equal(x.chat_id, g1.chat_id);
  h.assert.equal(x.santa_left, false);
  h.assert.equal((await h.q('select count(*)::int n from public.chats where id = any($1::uuid[])', [oldChats])).rows[0].n, 0, 'old chats kept');
  h.assert.equal((await h.q('select count(*)::int n from public.messages where chat_id = $1', [g1.chat_id])).rows[0].n, 0, 'new chat has old messages');
  h.assert.equal((await h.q('select count(*)::int n from public.wishlist_items where member_id = $1', [dg.mids[2]])).rows[0].n, 0);
  const left = (await h.asUser(dg.owner, 'select * from public.get_group_members($1)', [dg.gid])).rows.find((r) => r.member_id === dg.mids[2]);
  h.assert.deepEqual([left.status, left.display_name, left.avatar_url], ['left', null, null]);
  h.assert.deepEqual((await h.asUser(dg.owner, 'select * from public.get_group_progress($1)', [dg.gid])).rows[0], { total: 4, bought: 0, received: 0 });
  // Группа работает дальше: новый Санта пишет новому получателю.
  const sent = (await h.asUser(dg.users[1], 'select * from public.send_message($1, $2, gen_random_uuid())', [g1.chat_id, 'теперь я твой Санта'])).rows[0];
  h.assert.equal(sent.author_role, 'santa');
  h.log('тест 9: после жеребьёвки вышедший помечен left, его даритель дарит его получателю, старые чаты удалены, группа работает');

  // --- тест 9c: даритель и получатель вышедшего в исключениях — получатель видит santa_left
  const eg = await makeGroup(h, 4);
  await h.asUser(eg.owner, 'select public.add_exclusion($1, $2::uuid[])', [eg.gid, [eg.mids[0], eg.mids[2]]]);
  await drawFixed(h, eg, [[0, 1], [1, 2], [2, 3], [3, 0]]);
  // Исключение 0-2 при паре 1->2 и 0->1: уходит 1, его даритель 0 и получатель 2 в исключении.
  await h.asUser(eg.users[1], 'select public.delete_my_account()');
  h.assert.equal((await h.asUser(eg.owner, 'select * from public.get_my_assignment($1)', [eg.gid])).rows.length, 0);
  const sc = (await h.asUser(eg.users[2], 'select * from public.get_santa_chat($1)', [eg.gid])).rows[0];
  h.assert.equal(sc.santa_left, true);
  h.assert.equal((await h.asUser(eg.users[2], 'select count(*)::int n from public.messages where chat_id = $1', [sc.chat_id])).rows[0].n, 0, 'messages of left santa kept');
  h.log('тест 9: если перекинуть нельзя, получатель видит «Санта покинул группу», сообщения ушедшего удалены');

  // --- тест 9d: цикл из двух — оба теряют пару, ничего не ломается
  const tg = await makeGroup(h, 4);
  await drawFixed(h, tg, [[0, 1], [1, 0], [2, 3], [3, 2]]);
  await h.asUser(tg.users[1], 'select public.delete_my_account()');
  h.assert.equal((await h.asUser(tg.owner, 'select * from public.get_my_assignment($1)', [tg.gid])).rows.length, 0);
  h.assert.equal((await h.asUser(tg.owner, 'select * from public.get_santa_chat($1)', [tg.gid])).rows[0].santa_left, true);
  h.assert.equal((await h.asUser(tg.users[2], 'select * from public.get_my_assignment($1)', [tg.gid])).rows.length, 1);
  h.log('тест 9: цикл из двух — у оставшегося нет получателя и «Санта покинул группу», остальные пары целы');

  await h.rejects(h.asAnon('select public.delete_my_account()'), /permission denied/);
  await h.rejects(h.asUser(tg.owner, 'select private.leave_after_draw($1, $2)', [tg.mids[0], tg.gid]), /permission denied/);
}
