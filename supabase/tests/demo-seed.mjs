// Демо-данные: идемпотентность и права. Аккаунты auth создаются на проде через seed_demo_users,
// здесь их заменяют строки auth.users с теми же id.
export default async function demoSeed(h) {
  const heroes = (await h.q('select * from private.demo_heroes()')).rows;
  for (const x of heroes) await h.createUser({ id: x.user_id, email: `${x.hero}@demo.santa.test` });

  await h.q('select private.seed_demo_data()');
  await h.q('select private.seed_demo_data()');
  const groups = (await h.q(`select id, status from public.groups where name = 'Демо: до жеребьёвки'`)).rows;
  h.assert.equal(groups.length, 1, 'seed is not idempotent');
  h.assert.equal((await h.q(`select count(*)::int n from public.groups where name like 'Демо:%'`)).rows[0].n, 3);

  const aliya = heroes.find((x) => x.hero === 'aliya').user_id;
  const dana = heroes.find((x) => x.hero === 'dana').user_id;
  const members = (await h.asUser(aliya, 'select * from public.get_group_members($1)', [groups[0].id])).rows;
  h.assert.equal(members.length, 6);
  h.assert.equal(members.filter((m) => m.wishlist_filled).length, 4);
  h.assert.equal(members[0].display_name, 'Алия');
  const ex = (await h.asUser(aliya, 'select * from public.list_exclusions($1)', [groups[0].id])).rows;
  h.assert.equal(ex.length, 1);
  // Репетиция: группу переименовали и передали Бекзату, Тимур создал свою. Пересев убирает всё.
  const bekzat = heroes.find((x) => x.hero === 'bekzat').user_id;
  const timur = heroes.find((x) => x.hero === 'timur').user_id;
  const bekzatMember = members.find((m) => m.display_name === 'Бекзат').member_id;
  await h.asUser(aliya, 'select public.transfer_ownership($1, $2)', [groups[0].id, bekzatMember]);
  await h.asUser(bekzat, "select * from public.update_group($1, 'Переименовали')", [groups[0].id]);
  await h.asUser(timur, "select * from public.create_group('Своя', 1, 'KZT', now() + interval '1 day', now() + interval '2 days')");
  await h.asUser(timur, "update public.profiles set display_name = 'Хулиган' where id = $1", [timur]);
  await h.q('select private.seed_demo_data()');
  const after = (await h.q('select name from public.groups')).rows.map((r) => r.name);
  h.assert.deepEqual(after.sort(), ['Демо: до жеребьёвки', 'Демо: после жеребьёвки', 'Демо: раскрытие'].sort(), 'reseed left stale demo groups');
  h.assert.equal((await h.q('select display_name from public.profiles where id = $1', [timur])).rows[0].display_name, 'Тимур');
  h.log('демо: группа до жеребьёвки, 6 участников, 4 вишлиста, 1 исключение, повтор без дублей');

  // После жеребьёвки: 6 пар, в каждом чате переписка, каждый видит только свою пару.
  const drawn = (await h.q(`select id from public.groups where name = 'Демо: после жеребьёвки'`)).rows[0].id;
  const stats = (await h.q(`select (select count(*)::int from public.assignments where group_id = $1) pairs,
    (select count(*)::int from public.messages m join public.chats c on c.id = m.chat_id where c.group_id = $1) msgs,
    (select status from public.groups where id = $1) status`, [drawn])).rows[0];
  h.assert.deepEqual(stats, { pairs: 6, msgs: 12, status: 'drawn' });
  for (const x of heroes) {
    const mine = (await h.asUser(x.user_id, 'select * from public.get_my_assignment($1)', [drawn])).rows;
    h.assert.equal(mine.length, 1);
    const chat = (await h.asUser(x.user_id, 'select * from public.get_santa_chat($1)', [drawn])).rows;
    h.assert.equal(chat.length, 1);
    const seen = (await h.asUser(x.user_id, 'select count(*)::int n from public.assignments where group_id = $1', [drawn])).rows[0].n;
    h.assert.equal(seen, 1);
  }
  // Раскрытие: 3 раскрытые пары видят все, свою нераскрытую видит только даритель.
  const rev = (await h.q(`select id from public.groups where name = 'Демо: раскрытие'`)).rows[0].id;
  h.assert.equal((await h.q('select count(*)::int n from public.assignments where group_id = $1 and revealed_at is not null', [rev])).rows[0].n, 3);
  for (const x of heroes) {
    const visible = (await h.asUser(x.user_id, 'select revealed_at is not null r from public.assignments where group_id = $1', [rev])).rows;
    h.assert.ok(visible.filter((v) => v.r).length === 3 && visible.length <= 4, 'reveal visibility');
  }
  h.log('демо: «после жеребьёвки» (6 пар, 12 сообщений) и «раскрытие» (3 из 6 видны всем)');

  for (const fn of ['private.seed_demo_data()', "private.seed_demo_users('x')", 'private.demo_heroes()']) {
    await h.rejects(h.asUser(dana, `select ${fn}`), /permission denied/);
  }
  await h.rejects(h.asUser(dana, `select private.drop_member_before_draw(gen_random_uuid(), gen_random_uuid())`), /permission denied/);
  h.log('демо-функции и внутренние функции недоступны клиентам');
  await h.rejects(h.asUser(dana, 'select public.delete_my_account()'), { message: 'DEMO_ACCOUNT' });
  h.assert.equal((await h.q('select count(*)::int n from auth.users where id = $1', [dana])).rows[0].n, 1);
  h.log('демо-героя нельзя удалить через delete_my_account');
}
