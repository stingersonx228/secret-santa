// Демо-данные: идемпотентность и права. Аккаунты auth создаются на проде через seed_demo_users,
// здесь их заменяют строки auth.users с теми же id.
export default async function (h) {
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
  h.log('демо: группа до жеребьёвки, 6 участников, 4 вишлиста, 1 исключение, повтор без дублей');

  for (const fn of ['private.seed_demo_data()', "private.seed_demo_users('x')", 'private.demo_heroes()']) {
    await h.rejects(h.asUser(dana, `select ${fn}`), /permission denied/);
  }
  await h.rejects(h.asUser(dana, `select private.drop_member_before_draw(gen_random_uuid(), gen_random_uuid())`), /permission denied/);
  h.log('демо-функции и внутренние функции недоступны клиентам');
}
