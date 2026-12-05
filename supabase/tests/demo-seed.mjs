// Демо-данные: идемпотентность и права. Аккаунты auth создаются на проде через seed_demo_users,
// здесь их заменяют строки auth.users с теми же id.
export default async function demoSeed(h) {
  const heroes = (await h.q('select * from private.demo_heroes()')).rows;
  for (const x of heroes) await h.createUser({ id: x.user_id, email: `${x.hero}@demo.santa.test` });

  await h.q('select private.seed_demo_data()');
  await h.q('select private.seed_demo_data()');
  const groups = (await h.q(`select id, status from public.groups where name like 'Демо:%'`)).rows;
  h.assert.equal(groups.length, 1, 'seed is not idempotent');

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
  h.assert.deepEqual(after, ['Демо: до жеребьёвки'], 'reseed left stale demo groups');
  h.assert.equal((await h.q('select display_name from public.profiles where id = $1', [timur])).rows[0].display_name, 'Тимур');
  h.log('демо: группа до жеребьёвки, 6 участников, 4 вишлиста, 1 исключение, повтор без дублей');

  for (const fn of ['private.seed_demo_data()', "private.seed_demo_users('x')", 'private.demo_heroes()']) {
    await h.rejects(h.asUser(dana, `select ${fn}`), /permission denied/);
  }
  await h.rejects(h.asUser(dana, `select private.drop_member_before_draw(gen_random_uuid(), gen_random_uuid())`), /permission denied/);
  h.log('демо-функции и внутренние функции недоступны клиентам');
}
