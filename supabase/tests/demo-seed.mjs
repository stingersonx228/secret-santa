// Демо-данные: идемпотентность и права. Аккаунты auth создаются на проде через seed_demo_users,
// здесь их заменяют строки auth.users с теми же id.
export default async function demoSeed(h) {
  const heroes = (await h.q('select * from private.demo_heroes()')).rows;
  for (const x of heroes) await h.createUser({ id: x.user_id, email: `${x.hero}@demo.santa.test` });

  await h.q('select private.seed_demo_data()');
  await h.q('select private.seed_demo_data()');
  const groups = (await h.q(`select id, status from public.groups where name = 'Офис · до жеребьёвки'`)).rows;
  h.assert.equal(groups.length, 1, 'seed is not idempotent');
  h.assert.equal((await h.q(`select count(*)::int n from public.groups where name in ('Офис · до жеребьёвки', 'Друзья · пары готовы', 'Семья · день вручения')`)).rows[0].n, 3);

  const tomiris = heroes.find((x) => x.hero === 'tomiris').user_id;
  const malika = heroes.find((x) => x.hero === 'malika').user_id;
  const members = (await h.asUser(tomiris, 'select * from public.get_group_members($1)', [groups[0].id])).rows;
  h.assert.equal(members.length, 6);
  h.assert.equal(members.filter((m) => m.wishlist_filled).length, 4);
  h.assert.equal(members[0].display_name, 'Томирис');
  const ex = (await h.asUser(tomiris, 'select * from public.list_exclusions($1)', [groups[0].id])).rows;
  h.assert.equal(ex.length, 1);
  // Репетиция: группу переименовали и передали Асхату, Рустем создал свою. Пересев убирает всё.
  const askhat = heroes.find((x) => x.hero === 'askhat').user_id;
  const rustem = heroes.find((x) => x.hero === 'rustem').user_id;
  const askhatMember = members.find((m) => m.display_name === 'Асхат').member_id;
  await h.asUser(tomiris, 'select public.transfer_ownership($1, $2)', [groups[0].id, askhatMember]);
  await h.asUser(askhat, "select * from public.update_group($1, 'Переименовали')", [groups[0].id]);
  await h.asUser(rustem, "select * from public.create_group('Своя', 1, 'KZT', now() + interval '1 day', now() + interval '2 days')");
  await h.asUser(rustem, "update public.profiles set display_name = 'Хулиган' where id = $1", [rustem]);
  await h.q('select private.seed_demo_data()');
  const after = (await h.q('select name from public.groups')).rows.map((r) => r.name);
  h.assert.deepEqual(after.sort(), ['Офис · до жеребьёвки', 'Друзья · пары готовы', 'Семья · день вручения'].sort(), 'reseed left stale demo groups');
  h.assert.equal((await h.q('select display_name from public.profiles where id = $1', [rustem])).rows[0].display_name, 'Рустем');
  h.log('демо: группа до жеребьёвки, 6 участников, 4 вишлиста, 1 исключение, повтор без дублей');

  // Группа живого человека, куда он позвал демо-героя, ночной сброс не трогает.
  const real = await h.createUser({ email: 'real-owner@test.local' });
  const realGroup = (await h.asUser(real, "select * from public.create_group('Живая', 1, 'KZT', now() + interval '1 day', now() + interval '2 days')")).rows[0];
  await h.asUser(askhat, 'select * from public.join_group($1)', [realGroup.invite_code]);
  await h.q('select private.seed_demo_data()');
  h.assert.equal((await h.q('select count(*)::int n from public.groups where id = $1', [realGroup.id])).rows[0].n, 1, 'reseed deleted a real group');

  // Кнопка «Сбросить демо»: только демо-герою и не чаще раза в минуту.
  await h.rejects(h.asUser(real, 'select public.reset_demo()'), { message: 'NOT_FOUND' });
  await h.rejects(h.asUser(malika, 'select public.reset_demo()'), { message: 'RATE_LIMITED' });
  await h.q(`update public.groups set created_at = now() - interval '2 minutes' where owner_id in (select user_id from private.demo_heroes())`);
  await h.asUser(malika, 'select public.reset_demo()');
  h.assert.equal((await h.q(`select count(*)::int n from public.groups where name in ('Офис · до жеребьёвки', 'Друзья · пары готовы', 'Семья · день вручения')`)).rows[0].n, 3);
  await h.q('delete from public.groups where id = $1', [realGroup.id]);
  h.log('демо: сброс не трогает чужие группы, кнопка сброса только у демо-героя и раз в минуту');

  // Демо-аккаунт общий: песочница одного гостя переживает сброс, который нажал другой гость.
  const sandbox = (await h.asUser(tomiris, 'select public.create_sandbox() id')).rows[0].id;
  await h.q(`update public.groups set created_at = now() - interval '2 minutes' where owner_id in (select user_id from private.demo_heroes()) and not is_sandbox`);
  await h.asUser(malika, 'select public.reset_demo()');
  await h.q('select private.seed_demo_data()');
  h.assert.equal((await h.q('select count(*)::int n from public.groups where id = $1 and is_sandbox', [sandbox])).rows[0].n, 1, 'demo reset deleted a sandbox');
  h.assert.equal((await h.q(`select count(*)::int n from public.groups where name in ('Офис · до жеребьёвки', 'Друзья · пары готовы', 'Семья · день вручения')`)).rows[0].n, 3);
  await h.q('delete from public.groups where id = $1', [sandbox]);
  h.log('демо: ручной и ночной сброс не стирают пробную группу гостя');

  // После жеребьёвки: 6 пар, в каждом чате переписка, каждый видит только свою пару.
  const drawn = (await h.q(`select id from public.groups where name = 'Друзья · пары готовы'`)).rows[0].id;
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
  const rev = (await h.q(`select id from public.groups where name = 'Семья · день вручения'`)).rows[0].id;
  h.assert.equal((await h.q('select count(*)::int n from public.assignments where group_id = $1 and revealed_at is not null', [rev])).rows[0].n, 3);
  for (const x of heroes) {
    const visible = (await h.asUser(x.user_id, 'select revealed_at is not null r from public.assignments where group_id = $1', [rev])).rows;
    h.assert.ok(visible.filter((v) => v.r).length === 3 && visible.length <= 4, 'reveal visibility');
  }
  h.log('демо: «после жеребьёвки» (6 пар, 12 сообщений) и «раскрытие» (3 из 6 видны всем)');

  for (const fn of ['private.seed_demo_data()', "private.seed_demo_users('x')", 'private.demo_heroes()']) {
    await h.rejects(h.asUser(malika, `select ${fn}`), /permission denied/);
  }
  await h.rejects(h.asUser(malika, `select private.drop_member_before_draw(gen_random_uuid(), gen_random_uuid())`), /permission denied/);
  h.log('демо-функции и внутренние функции недоступны клиентам');
  await h.rejects(h.asUser(malika, 'select public.delete_my_account()'), { message: 'DEMO_ACCOUNT' });
  h.assert.equal((await h.q('select count(*)::int n from auth.users where id = $1', [malika])).rows[0].n, 1);
  h.log('демо-героя нельзя удалить через delete_my_account');
}
