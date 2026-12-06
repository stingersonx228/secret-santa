// Сценарий прав M1 для стенда beesting pg-harness (встроенный Postgres с ролями Supabase).
// Запуск: pnpm test:db
// Покрывает тесты контракта: 1 (чужая группа не видна), 5 (вишлист видит только владелец и его Санта),
// 6 (исключения видит только организатор), плюс коды ошибок RPC 3.1–3.3.

export default async function m1Rights(h) {
  const code = (c) => ({ message: c });
  const one = async (p) => (await p).rows[0];

  const [aliya, bekzat, dana, erlan, outsider] = await Promise.all(
    ['aliya', 'bekzat', 'dana', 'erlan', 'out'].map((n) =>
      h.createUser({ email: `${n}@test.local` }),
    ),
  );
  await h.q(`update public.profiles set display_name = initcap(split_part(u.email, '@', 1))
             from auth.users u where u.id = profiles.id`);

  // --- профиль создаётся триггером
  const prof = await h.q('select count(*)::int n from public.profiles');
  h.assert.equal(prof.rows[0].n, 5, 'profiles trigger');

  // --- anon не видит ничего и не вызывает RPC
  for (const t of ['profiles', 'groups', 'members', 'wishlists', 'wishlist_items', 'assignments', 'chats', 'exclusion_sets']) {
    await h.rejects(h.asAnon(`select 1 from public.${t} limit 1`), /permission denied/);
  }
  await h.rejects(h.asAnon(`select public.get_my_groups()`), /permission denied/);
  h.log('anon: нет доступа к таблицам и RPC');

  // --- create_group: валидация
  const future = (d) => `now() + interval '${d} days'`;
  await h.rejects(
    h.asUser(aliya, `select * from public.create_group('', 5000, 'KZT', ${future(2)}, ${future(5)})`),
    { message: 'VALIDATION_FAILED', detail: 'name' },
  );
  await h.rejects(
    h.asUser(aliya, `select * from public.create_group('X', 5000, 'KZT', now() - interval '1 day', ${future(5)})`),
    { message: 'VALIDATION_FAILED', detail: 'draw_at' },
  );
  await h.rejects(
    h.asUser(aliya, `select * from public.create_group('X', 5000, 'KZT', ${future(5)}, ${future(2)})`),
    { message: 'VALIDATION_FAILED', detail: 'exchange_at' },
  );
  await h.rejects(
    h.asUser(aliya, `select * from public.create_group('X', 5000, 'GBP', ${future(2)}, ${future(5)})`),
    { message: 'VALIDATION_FAILED', detail: 'budget_currency' },
  );

  const g = await one(h.asUser(aliya, `select * from public.create_group(' Офис ', 5000, 'KZT', ${future(2)}, ${future(5)})`));
  h.assert.equal(g.name, 'Офис');
  h.assert.match(g.invite_code, /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/);
  h.log('create_group: валидация и инвайт-код');

  // --- инвайт
  await h.rejects(h.asUser(bekzat, `select * from public.get_invite_preview('ZZZZZZZZ')`), code('INVITE_INVALID'));
  const prev = await one(h.asUser(bekzat, `select * from public.get_invite_preview($1)`, [g.invite_code.toLowerCase()]));
  h.assert.equal(prev.member_count, 1);
  h.assert.equal(prev.already_member, false);
  for (const u of [bekzat, dana, erlan]) {
    const j = await one(h.asUser(u, `select * from public.join_group($1)`, [g.invite_code]));
    h.assert.equal(j.already_member, false);
  }
  const again = await one(h.asUser(bekzat, `select * from public.join_group($1)`, [g.invite_code]));
  h.assert.equal(again.already_member, true, 'join идемпотентен');
  h.log('инвайт: превью, вступление, повтор');

  // --- тест 1: посторонний не видит группу
  for (const t of ['groups', 'members', 'wishlists', 'wishlist_items']) {
    const r = await h.asUser(outsider, `select count(*)::int n from public.${t}`);
    h.assert.equal(r.rows[0].n, 0, `outsider sees ${t}`);
  }
  await h.rejects(h.asUser(outsider, `select * from public.get_group_members($1)`, [g.id]), code('NOT_MEMBER'));
  await h.rejects(h.asUser(outsider, `select public.get_my_member_id($1)`, [g.id]), code('NOT_MEMBER'));
  const outProf = await h.asUser(outsider, `select count(*)::int n from public.profiles`);
  h.assert.equal(outProf.rows[0].n, 1, 'outsider sees only own profile');
  h.log('тест 1: чужая группа и профили не видны');

  const members = (await h.asUser(aliya, `select * from public.get_group_members($1)`, [g.id])).rows;
  h.assert.equal(members.length, 4);
  h.assert.equal(members[0].role, 'organizer');
  const mid = async (u) => (await one(h.asUser(u, `select public.get_my_member_id($1) id`, [g.id]))).id;
  const [mA, mB, mD, mE] = [await mid(aliya), await mid(bekzat), await mid(dana), await mid(erlan)];

  // --- профиль: правка только своих полей
  await h.asUser(bekzat, `update public.profiles set display_name = 'Бекзат' where id = $1`, [bekzat]);
  const touched = await h.asUser(bekzat, `update public.profiles set display_name = 'Hack' where id = $1`, [dana]);
  h.assert.equal(touched.rowCount, 0, 'edited foreign profile');
  await h.rejects(h.asUser(bekzat, `update public.profiles set id = gen_random_uuid() where id = $1`, [bekzat]), /permission denied/);
  await h.rejects(h.asUser(bekzat, `update public.profiles set display_name = '   ' where id = $1`, [bekzat]), /check constraint/);
  await h.rejects(h.asUser(bekzat, `update public.profiles set avatar_url = 'javascript:alert(1)' where id = $1`, [bekzat]), /check constraint/);
  // Аватар только из своей папки Storage: чужой сервер (трекинг-пиксель) и чужая папка не проходят.
  const own = 'https://qbqnyujgkdqlrweylwmr.supabase.co/storage/v1/object/public';
  const storage = `${own}/avatars`;
  // Папка avatars в чужом проекте Supabase тоже не проходит.
  await h.rejects(h.asUser(bekzat, `update public.profiles set avatar_url = $2 where id = $1`, [bekzat, `https://abcdefghijklmnopqrst.supabase.co/storage/v1/object/public/avatars/${bekzat}/avatar.png`]), /check constraint/);
  await h.rejects(h.asUser(bekzat, `update public.profiles set avatar_url = 'https://example.com/x.png' where id = $1`, [bekzat]), /check constraint/);
  await h.rejects(h.asUser(bekzat, `update public.profiles set avatar_url = $2 where id = $1`, [bekzat, `${storage}/${dana}/avatar.png`]), /check constraint/);
  await h.asUser(bekzat, `update public.profiles set avatar_url = $2 where id = $1`, [bekzat, `${storage}/${bekzat}/avatar.png?v=1796532375354`]);
  await h.asUser(bekzat, `update public.profiles set avatar_url = null where id = $1`, [bekzat]);
  const long = await h.q(`insert into auth.users (id, email, raw_user_meta_data) values (gen_random_uuid(), 'long@test.local', jsonb_build_object('display_name', repeat('a', 49) || ' b')) returning id`);
  h.assert.equal((await one(h.q('select display_name from public.profiles where id = $1', [long.rows[0].id]))).display_name, 'a'.repeat(49));

  // --- тест 5: вишлист видит только владелец и его Санта
  await h.asUser(bekzat, `insert into public.wishlist_items (member_id, title, url) values ($1, 'Термос', 'https://example.com')`, [mB]);
  // Картинка-маячок: внешний адрес и чужая папка не проходят, своя папка бакета wishlist проходит.
  const img = `${own}/wishlist/${bekzat}/${'0'.repeat(8)}-0000-4000-8000-${'0'.repeat(12)}.webp`;
  await h.rejects(h.asUser(bekzat, `insert into public.wishlist_items (member_id, title, image_url) values ($1, 'Маячок', 'https://beacon.example.com/b.png')`, [mB]), { message: 'VALIDATION_FAILED' });
  await h.rejects(h.asUser(bekzat, `insert into public.wishlist_items (member_id, title, image_url) values ($1, 'Чужая', $2)`, [mB, img.replace(bekzat, dana)]), { message: 'VALIDATION_FAILED' });
  const okImg = await h.asUser(bekzat, `insert into public.wishlist_items (member_id, title, image_url) values ($1, 'С фото', $2) returning id`, [mB, img]);
  await h.rejects(h.asUser(bekzat, `update public.wishlist_items set image_url = 'https://beacon.example.com/b.png' where id = $1`, [okImg.rows[0].id]), { message: 'VALIDATION_FAILED' });
  await h.asUser(bekzat, `delete from public.wishlist_items where id = $1`, [okImg.rows[0].id]);
  await h.asUser(bekzat, `update public.wishlists set sizes = 'M' where member_id = $1`, [mB]);
  await h.rejects(
    h.asUser(dana, `insert into public.wishlist_items (member_id, title) values ($1, 'чужое')`, [mB]),
    /row-level security/,
  );
  await h.rejects(
    h.asUser(bekzat, `insert into public.wishlist_items (member_id, title, url) values ($1, 'x', 'javascript:alert(1)')`, [mB]),
    /check constraint/,
  );
  const seenBy = async (u) => (await one(h.asUser(u, `select count(*)::int n from public.wishlist_items where member_id = $1`, [mB]))).n;
  h.assert.equal(await seenBy(bekzat), 1);
  h.assert.equal(await seenBy(aliya), 0, 'organizer sees wishlist');
  h.assert.equal(await seenBy(dana), 0, 'member sees wishlist');
  // Дана — Санта Бекзата (пара создаётся вручную, жеребьёвка в M2).
  await h.q(`with c as (insert into public.chats (group_id, receiver_member_id) values ($1, $3) returning id)
             insert into public.assignments (group_id, giver_member_id, receiver_member_id, chat_id) select $1, $2, $3, id from c`,
    [g.id, mD, mB]);
  h.assert.equal(await seenBy(dana), 1, 'santa cannot see wishlist');
  h.assert.equal(await seenBy(erlan), 0);
  const filled = (await h.asUser(aliya, `select member_id, wishlist_filled from public.get_group_members($1)`, [g.id])).rows;
  h.assert.equal(filled.find((r) => r.member_id === mB).wishlist_filled, true);
  h.assert.equal(filled.find((r) => r.member_id === mE).wishlist_filled, false);
  h.log('тест 5: вишлист видят только владелец и его Санта');

  // --- пары: даритель видит свою, получатель и остальные нет
  const pairs = async (u) => (await one(h.asUser(u, `select count(*)::int n from public.assignments`))).n;
  h.assert.equal(await pairs(dana), 1);
  h.assert.equal(await pairs(bekzat), 0, 'receiver sees assignment');
  h.assert.equal(await pairs(aliya), 0, 'organizer sees assignment');
  const chatsSeen = async (u) => (await one(h.asUser(u, `select count(*)::int n from public.chats`))).n;
  h.assert.equal(await chatsSeen(dana), 1);
  h.assert.equal(await chatsSeen(bekzat), 1);
  h.assert.equal(await chatsSeen(erlan), 0);
  const myGroups = (await h.asUser(dana, `select * from public.get_my_groups()`)).rows;
  h.assert.equal(myGroups[0].has_assignment, true);
  await h.q(`delete from public.assignments; delete from public.chats;`);
  h.log('пары и чаты: видит только своя сторона');

  // --- тест 6: исключения только у организатора
  await h.rejects(h.asUser(bekzat, `select * from public.list_exclusions($1)`, [g.id]), code('NOT_ORGANIZER'));
  await h.rejects(h.asUser(bekzat, `select public.add_exclusion($1, $2::uuid[])`, [g.id, [mB, mD]]), code('NOT_ORGANIZER'));
  await h.rejects(h.asUser(bekzat, `select * from public.exclusion_sets`), /permission denied/);
  await h.rejects(h.asUser(aliya, `select public.add_exclusion($1, $2::uuid[])`, [g.id, [mB, mB]]), { message: 'VALIDATION_FAILED', detail: 'member_ids' });
  await h.q(`update public.groups set draw_failed_at = now() where id = $1`, [g.id]);
  const setId = (await one(h.asUser(aliya, `select public.add_exclusion($1, $2::uuid[]) id`, [g.id, [mB, mD]]))).id;
  const ex = (await h.asUser(aliya, `select * from public.list_exclusions($1)`, [g.id])).rows;
  h.assert.equal(ex.length, 1);
  h.assert.equal(ex[0].member_ids.length, 2);
  h.assert.equal((await one(h.q(`select draw_failed_at from public.groups where id = $1`, [g.id]))).draw_failed_at, null);
  await h.rejects(h.asUser(bekzat, `select public.remove_exclusion($1)`, [setId]), code('NOT_FOUND'));
  h.log('тест 6: исключения видит и меняет только организатор');

  // --- уход и удаление: исключения чистятся
  await h.rejects(h.asUser(aliya, `select public.leave_group($1)`, [g.id]), code('OWNER_MUST_TRANSFER'));
  await h.rejects(h.asUser(aliya, `select public.remove_member($1, $2)`, [g.id, mA]), code('CANNOT_REMOVE_SELF'));
  await h.rejects(h.asUser(bekzat, `select public.remove_member($1, $2)`, [g.id, mD]), code('NOT_ORGANIZER'));
  await h.asUser(dana, `select public.leave_group($1)`, [g.id]);
  h.assert.equal((await one(h.q(`select count(*)::int n from public.exclusion_sets where group_id = $1`, [g.id]))).n, 0, 'stale exclusion set');
  await h.asUser(aliya, `select public.remove_member($1, $2)`, [g.id, mE]);
  h.assert.equal((await h.asUser(aliya, `select * from public.get_group_members($1)`, [g.id])).rows.length, 2);
  h.log('уход и удаление участников');

  // --- передача прав и правка группы
  await h.asUser(aliya, `select public.transfer_ownership($1, $2)`, [g.id, mB]);
  await h.rejects(h.asUser(aliya, `select * from public.update_group($1, 'Нов')`, [g.id]), code('NOT_ORGANIZER'));
  const upd = await one(h.asUser(bekzat, `select * from public.update_group($1, 'Новое имя')`, [g.id]));
  h.assert.equal(upd.name, 'Новое имя');
  h.assert.equal(upd.owner_id, bekzat);
  await h.asUser(aliya, `select public.leave_group($1)`, [g.id]);

  // --- после жеребьёвки: состав и дата закрыты
  await h.q(`update public.groups set status = 'drawn', drawn_at = now() where id = $1`, [g.id]);
  await h.rejects(h.asUser(dana, `select * from public.join_group($1)`, [g.invite_code]), code('JOIN_CLOSED'));
  await h.rejects(h.asUser(bekzat, `select * from public.update_group($1, null, null, null, now() + interval '3 days')`, [g.id]), { message: 'GROUP_LOCKED', detail: 'draw_at' });
  await one(h.asUser(bekzat, `select * from public.update_group($1, 'Можно имя')`, [g.id]));
  await h.rejects(h.asUser(bekzat, `select public.add_exclusion($1, $2::uuid[])`, [g.id, [mB, mA]]), code('GROUP_LOCKED'));
  h.log('после жеребьёвки: вступление, дата и исключения закрыты');

  // --- удаление группы
  await h.rejects(h.asUser(outsider, `select public.delete_group($1)`, [g.id]), code('NOT_ORGANIZER'));
  await h.asUser(bekzat, `select public.delete_group($1)`, [g.id]);
  h.assert.equal((await one(h.q(`select count(*)::int n from public.members`))).n, 0);

  // --- неавторизованный вызов как authenticated без sub
  await h.rejects(h.asUser(null, `select * from public.create_group('X', 1, 'KZT', ${future(2)}, ${future(5)})`), code('NOT_AUTHENTICATED'));
  h.log('удаление группы и NOT_AUTHENTICATED');
}
