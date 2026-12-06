// Бонус «Корпоративный режим»: жеребьёвка на 50/200/500 с исключениями (время и корректность),
// предел 500 участников, импорт приглашений (права, разбор, дубли, лимит строк, отметка «вступил»).

let seq = 0;
const code = (c) => ({ message: c });

async function makeGroup(h, n) {
  const owner = await h.createUser({ email: `corp${++seq}@test.local` });
  const g = (await h.asUser(owner,
    `select * from public.create_group('Корпоратив', 5000, 'KZT', now() + interval '1 day', now() + interval '3 days')`)).rows[0];
  if (n > 1) {
    // Сотни участников вставляем напрямую: join_group по одному на 500 человек только тянет время теста.
    await h.q(
      `with u as (insert into auth.users (email) select 'c' || $2 || '_' || i || '@test.local' from generate_series(2, $3) i returning id),
            m as (insert into public.members (group_id, user_id) select $1, id from u returning id)
       insert into public.wishlists (member_id) select id from m`, [g.id, seq, n]);
  }
  const mids = (await h.q(
    `select id from public.members where group_id = $1 and status = 'active' order by joined_at, id`, [g.id])).rows.map((r) => r.id);
  return { gid: g.id, code: g.invite_code, owner, mids };
}

// Наборы исключений: пары соседей у первой половины и семьи по 4 у следующей четверти.
async function addExclusions(h, grp) {
  const n = grp.mids.length;
  const sets = [];
  for (let i = 0; i + 1 < n / 2; i += 2) sets.push([grp.mids[i], grp.mids[i + 1]]);
  for (let i = Math.ceil(n / 2); i + 3 < Math.ceil(n * 0.75); i += 4) sets.push(grp.mids.slice(i, i + 4));
  for (const s of sets) await h.asUser(grp.owner, 'select public.add_exclusion($1, $2::uuid[])', [grp.gid, s]);
  return sets;
}

function assertValid(h, pairs, mids, forbidden) {
  const givers = new Set(pairs.map((p) => p[0]));
  const receivers = new Set(pairs.map((p) => p[1]));
  h.assert.equal(pairs.length, mids.length);
  h.assert.equal(givers.size, mids.length, 'someone gives twice');
  h.assert.equal(receivers.size, mids.length, 'someone receives twice');
  for (const m of mids) h.assert.ok(givers.has(m) && receivers.has(m), 'member left out');
  const setOf = new Map();
  for (const [k, s] of forbidden.entries()) for (const m of s) setOf.set(m, [...(setOf.get(m) ?? []), k]);
  for (const [g, r] of pairs) {
    h.assert.notEqual(g, r, 'self gift');
    const a = setOf.get(g) ?? [];
    const b = setOf.get(r) ?? [];
    h.assert.ok(!a.some((k) => b.includes(k)), 'excluded pair');
  }
}

async function timed(fn) {
  const t = performance.now();
  const r = await fn();
  return [r, Math.round(performance.now() - t)];
}

export default async function corporateTests(h) {
  // ---------------------------------------------------------------- новая матрица = старая
  // Эталон: прежняя формула из 20261205164653_draw.sql (n² подзапросов) на группе с вышедшим и семьями.
  const eq = await makeGroup(h, 30);
  await addExclusions(h, eq);
  await h.asUser(eq.owner, 'select public.add_exclusion($1, $2::uuid[])', [eq.gid, [eq.mids[3], eq.mids[20], eq.mids[29]]]);
  const cmp = (await h.q(
    `with inp as (select * from private.draw_inputs($1)),
          ref as (
            select array_agg(gi <> ri and not exists (
                     select 1 from public.exclusion_set_members a join public.exclusion_set_members b on b.set_id = a.set_id
                     where a.member_id = inp.member_ids[gi] and b.member_id = inp.member_ids[ri]) order by gi, ri) allowed
            from inp, generate_series(1, array_length(inp.member_ids, 1)) gi, generate_series(1, array_length(inp.member_ids, 1)) ri
            group by inp.member_ids)
     select inp.allowed = ref.allowed same, array_length(inp.allowed, 1) len from inp, ref`, [eq.gid])).rows[0];
  h.assert.equal(cmp.same, true, 'fast draw_inputs differs from the reference');
  h.assert.equal(cmp.len, 900);
  h.log('матрица жеребьёвки: новая сборка совпадает с прежней формулой (30 участников, пары, семьи)');

  // ---------------------------------------------------------------- жеребьёвка 50 / 200 / 500
  const timings = [];
  for (const n of [50, 200, 500]) {
    const grp = await makeGroup(h, n);
    h.assert.equal(grp.mids.length, n);
    const sets = await addExclusions(h, grp);
    const [check, tCheck] = await timed(() => h.asUser(grp.owner, 'select * from public.draw_check($1)', [grp.gid]));
    h.assert.equal(check.rows[0].feasible, true);
    h.assert.equal(check.rows[0].participant_count, n);
    const [run, tDraw] = await timed(() => h.asUser(grp.owner, 'select * from public.run_draw($1)', [grp.gid]));
    h.assert.equal(run.rows[0].participant_count, n);
    const pairs = (await h.q('select giver_member_id, receiver_member_id from public.assignments where group_id = $1 and status = $2',
      [grp.gid, 'active'])).rows.map((r) => [r.giver_member_id, r.receiver_member_id]);
    assertValid(h, pairs, grp.mids, sets);
    // Предел разумного времени: на ноутбуке это десятки миллисекунд, запас на медленный CI.
    h.assert.ok(tCheck < 3000 && tDraw < 5000, `slow draw at ${n}: check ${tCheck} ms, draw ${tDraw} ms`);
    timings.push(`${n}: проверка ${tCheck} мс, жеребьёвка ${tDraw} мс, исключений ${sets.length}`);
  }
  h.log(`жеребьёвка с исключениями, пары корректны — ${timings.join('; ')}`);

  // Тяжёлый случай: 500 человек, 10 отделов по 50, внутри отдела дарить нельзя. Отбраковка не сходится,
  // пары подбирает паросочетание; должно быть допустимо и быстро.
  const depts = await makeGroup(h, 500);
  const deptSets = [];
  for (let i = 0; i < 500; i += 50) deptSets.push(depts.mids.slice(i, i + 50));
  for (const s of deptSets) await h.asUser(depts.owner, 'select public.add_exclusion($1, $2::uuid[])', [depts.gid, s]);
  const [deptRun, tDept] = await timed(() => h.q(
    `select json_agg(json_build_array(d.giver_member_id, d.receiver_member_id)) pairs from private.compute_draw($1) d`, [depts.gid]));
  assertValid(h, deptRun.rows[0].pairs, depts.mids, deptSets);
  h.assert.ok(tDept < 15000, `slow fallback draw: ${tDept} ms`);
  h.log(`500 участников, 10 отделов по 50: пары корректны за ${tDept} мс`);

  // ---------------------------------------------------------------- предел 500
  const full = await makeGroup(h, 500);
  const extra = await h.createUser({ email: `corp-extra${seq}@test.local` });
  await h.rejects(h.asUser(extra, 'select * from public.join_group($1)', [full.code]), { message: 'GROUP_FULL', detail: '500' });
  // Освободилось место — снова можно.
  await h.asUser(full.owner, 'select public.remove_member($1, $2)', [full.gid, full.mids[499]]);
  await h.asUser(extra, 'select * from public.join_group($1)', [full.code]);
  h.log('предел: 501-й получает GROUP_FULL, после ухода одного вступает');

  // ---------------------------------------------------------------- импорт приглашений
  const grp = await makeGroup(h, 1);
  const member = await h.createUser({ email: 'Member.One@Test.Local' });
  await h.asUser(member, 'select * from public.join_group($1)', [grp.code]);
  const stranger = await h.createUser({ email: `stranger${seq}@test.local` });

  const text = [
    'Имя;Почта',                               // 1 заголовок, не ошибка
    'Айгерим Нурланова; aigerim@corp.kz',      // 2 добавлено
    'bolat@corp.kz,Болат',                     // 3 добавлено, почта первой
    'Ann Lee\tann@corp.kz',                    // 4 добавлено, таб
    '"Иванов, Иван", ivan@corp.kz',            // 5 добавлено, имя с запятой в кавычках
    'Дубль; AIGERIM@corp.kz',                  // 6 повтор внутри списка
    'Участник; member.one@test.local',         // 7 уже в группе
    'Без почты',                               // 8 ошибка email
    'Плохая; not-an-email@',                   // 9 ошибка email
    `${'Я'.repeat(51)}; long@corp.kz`,         // 10 ошибка name
    'a@corp.kz; b@corp.kz',                    // 11 ошибка format
    '',                                        // 12 пустая, пропуск
    'solo@corp.kz',                            // 13 добавлено, без имени
  ].join('\r\n');
  const res = (await h.asUser(grp.owner, 'select * from public.import_group_invites($1, $2)', [grp.gid, text])).rows[0];
  h.assert.deepEqual(
    { added: res.added, already_member: res.already_member, already_invited: res.already_invited, duplicates: res.duplicates },
    { added: 5, already_member: 1, already_invited: 0, duplicates: 1 });
  h.assert.deepEqual(res.errors, [
    { line: 8, reason: 'email' }, { line: 9, reason: 'email' }, { line: 10, reason: 'name' }, { line: 11, reason: 'format' },
  ]);
  const stored = (await h.q('select email, name from public.group_invites where group_id = $1 order by email', [grp.gid])).rows;
  h.assert.deepEqual(stored, [
    { email: 'aigerim@corp.kz', name: 'Айгерим Нурланова' }, { email: 'ann@corp.kz', name: 'Ann Lee' },
    { email: 'bolat@corp.kz', name: 'Болат' }, { email: 'ivan@corp.kz', name: 'Иванов, Иван' }, { email: 'solo@corp.kz', name: '' },
  ]);
  // Повторный импорт ничего не дублирует.
  const again = (await h.asUser(grp.owner, 'select * from public.import_group_invites($1, $2)', [grp.gid, 'X; ann@corp.kz\nnew@corp.kz'])).rows[0];
  h.assert.equal(again.added, 1);
  h.assert.equal(again.already_invited, 1);
  h.log('импорт: разделители ; , таб, заголовок, кавычки; дубли, участники и неверные строки отсечены с номерами строк');

  // Права: импортирует и видит только организатор.
  for (const u of [member, stranger]) {
    await h.rejects(h.asUser(u, 'select * from public.import_group_invites($1, $2)', [grp.gid, 'x@corp.kz']), code('NOT_ORGANIZER'));
    await h.rejects(h.asUser(u, 'select * from public.get_group_invites($1)', [grp.gid]), code('NOT_ORGANIZER'));
    h.assert.equal((await h.asUser(u, 'select count(*)::int n from public.group_invites')).rows[0].n, 0, 'invites visible to non-organizer');
  }
  await h.rejects(h.asAnon('select * from public.import_group_invites($1, $2)', [grp.gid, 'x@corp.kz']), /permission denied/);
  await h.rejects(h.asAnon('select * from public.group_invites'), /permission denied/);
  await h.rejects(h.asUser(grp.owner, `insert into public.group_invites (group_id, email) values ($1, 'direct@corp.kz')`, [grp.gid]), /permission denied/);
  await h.rejects(h.asUser(grp.owner, `update public.group_invites set email = 'x@corp.kz'`), /permission denied/);
  h.assert.equal((await h.asUser(grp.owner, 'select count(*)::int n from public.group_invites')).rows[0].n, 6);
  const someInvite = (await h.q('select id from public.group_invites where group_id = $1 and email = $2', [grp.gid, 'new@corp.kz'])).rows[0].id;
  await h.rejects(h.asUser(member, 'select public.remove_group_invite($1)', [someInvite]), code('NOT_FOUND'));
  await h.asUser(grp.owner, 'select public.remove_group_invite($1)', [someInvite]);
  h.log('права: участник, чужой и аноним не импортируют и не видят; прямой записи в таблицу нет; удаляет только организатор');

  // Вступление по коду помечает приглашение (почта аккаунта в другом регистре).
  const ann = await h.createUser({ email: 'Ann@Corp.KZ' });
  await h.asUser(ann, 'select * from public.join_group($1)', [grp.code]);
  const list = (await h.asUser(grp.owner, 'select email, status, joined_at is not null joined from public.get_group_invites($1)', [grp.gid])).rows;
  h.assert.deepEqual(list.find((i) => i.email === 'ann@corp.kz'), { email: 'ann@corp.kz', status: 'joined', joined: true });
  h.assert.equal(list.filter((i) => i.status === 'pending').length, 4);
  h.log('вступление: приглашение помечается «вступил», остальные ждут');

  // Лимит строк: 500 можно, 501 нельзя.
  const big = await makeGroup(h, 1);
  const rows = (k) => Array.from({ length: k }, (_, i) => `Сотрудник ${i}; e${i}@big.kz`).join('\n');
  await h.rejects(h.asUser(big.owner, 'select * from public.import_group_invites($1, $2)', [big.gid, rows(501)]),
    { message: 'VALIDATION_FAILED', detail: 'rows' });
  const [bigRes, tImport] = await timed(() => h.asUser(big.owner, 'select * from public.import_group_invites($1, $2)', [big.gid, rows(500)]));
  h.assert.equal(bigRes.rows[0].added, 500);
  h.log(`лимит: 501 строка отклонена, 500 строк импортированы за ${tImport} мс`);

  // После жеребьёвки импорт запрещён, список остаётся виден организатору.
  await h.asUser(member, 'select public.leave_group($1)', [grp.gid]);
  const third = await h.createUser({ email: `third${seq}@test.local` });
  await h.asUser(third, 'select * from public.join_group($1)', [grp.code]);
  await h.asUser(grp.owner, 'select * from public.run_draw($1)', [grp.gid]);
  await h.rejects(h.asUser(grp.owner, 'select * from public.import_group_invites($1, $2)', [grp.gid, 'late@corp.kz']), code('GROUP_LOCKED'));
  h.assert.ok((await h.asUser(grp.owner, 'select count(*)::int n from public.get_group_invites($1)', [grp.gid])).rows[0].n > 0);
  h.log('после жеребьёвки: импорт GROUP_LOCKED, список виден');

  await h.rejects(h.asUser(grp.owner, 'select private.mark_invite_joined()'), /permission denied|trigger functions can only be called as triggers/);
}
