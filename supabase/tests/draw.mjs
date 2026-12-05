// Жеребьёвка: тест 7 контракта (набор SPEC 3.4) и равномерность (хи-квадрат на 4 участниках).

let seq = 0;

async function makeGroup(h, n) {
  const users = [];
  for (let i = 0; i < n; i++) users.push(await h.createUser({ email: `d${++seq}@test.local` }));
  const g = (await h.asUser(users[0],
    `select * from public.create_group('G', 1000, 'KZT', now() + interval '1 day', now() + interval '3 days')`)).rows[0];
  for (const u of users.slice(1)) await h.asUser(u, 'select * from public.join_group($1)', [g.invite_code]);
  const mids = [];
  for (const u of users) mids.push((await h.asUser(u, 'select public.get_my_member_id($1) id', [g.id])).rows[0].id);
  return { gid: g.id, owner: users[0], users, mids };
}

const exclude = (h, grp, idx) =>
  h.asUser(grp.owner, 'select public.add_exclusion($1, $2::uuid[])', [grp.gid, idx.map((i) => grp.mids[i])]);

// Много прогонов без сохранения: каждый прогон — массив пар [giver, receiver].
// Аргумент зависит от s, иначе Postgres выполнит функцию один раз и переиспользует результат.
async function runs(h, gid, count) {
  const r = await h.q(
    `select s, (select json_agg(json_build_array(d.giver_member_id, d.receiver_member_id))
               from private.compute_draw(case when s > 0 then $1::uuid end) d) pairs
     from generate_series(1, $2) s`, [gid, count]);
  return r.rows.map((x) => x.pairs);
}

function assertValid(h, pairs, mids, forbidden = []) {
  const givers = new Set(pairs.map((p) => p[0]));
  const receivers = new Set(pairs.map((p) => p[1]));
  h.assert.equal(pairs.length, mids.length);
  h.assert.equal(givers.size, mids.length, 'someone gives twice');
  h.assert.equal(receivers.size, mids.length, 'someone receives twice');
  for (const m of mids) h.assert.ok(givers.has(m) && receivers.has(m));
  for (const [g, r] of pairs) {
    h.assert.notEqual(g, r, 'self gift');
    for (const set of forbidden) h.assert.ok(!(set.includes(g) && set.includes(r)), 'excluded pair');
  }
}

export default async function drawTests(h) {
  const code = (c) => ({ message: c });

  // Без исключений: 3, 4, 5, 10 участников, много прогонов.
  for (const n of [3, 4, 5, 10]) {
    const grp = await makeGroup(h, n);
    for (const pairs of await runs(h, grp.gid, 200)) assertValid(h, pairs, grp.mids);
  }
  h.log('без исключений: 3/4/5/10 участников × 200 прогонов, все пары допустимы');

  // Парные исключения и семья из трёх.
  const pairsGrp = await makeGroup(h, 6);
  await exclude(h, pairsGrp, [0, 1]);
  await exclude(h, pairsGrp, [2, 3]);
  const pairForbidden = [[pairsGrp.mids[0], pairsGrp.mids[1]], [pairsGrp.mids[2], pairsGrp.mids[3]]];
  for (const pairs of await runs(h, pairsGrp.gid, 200)) assertValid(h, pairs, pairsGrp.mids, pairForbidden);

  const family = await makeGroup(h, 6);
  await exclude(h, family, [0, 1, 2]);
  const famForbidden = [family.mids.slice(0, 3)];
  for (const pairs of await runs(h, family.gid, 200)) assertValid(h, pairs, family.mids, famForbidden);

  // Две семьи по двое из четырёх: допустимых вариантов всего 4, все должны встречаться.
  const tight = await makeGroup(h, 4);
  await exclude(h, tight, [0, 1]);
  await exclude(h, tight, [2, 3]);
  const seen = new Set();
  for (const pairs of await runs(h, tight.gid, 200)) {
    assertValid(h, pairs, tight.mids, [[tight.mids[0], tight.mids[1]], [tight.mids[2], tight.mids[3]]]);
    seen.add(JSON.stringify(pairs.sort()));
  }
  h.assert.equal(seen.size, 4, 'not every valid variant occurs');
  h.log('исключения: пары, семья из трёх, две семьи (все 4 варианта встречаются)');

  // Запасной путь: две семьи по 8 из 16. Допустимых перестановок ~0.008%, отбраковка почти всегда
  // не успевает, пары подбирает паросочетание. Результат всё равно должен быть допустимым.
  const big = await makeGroup(h, 16);
  await exclude(h, big, [0, 1, 2, 3, 4, 5, 6, 7]);
  await exclude(h, big, [8, 9, 10, 11, 12, 13, 14, 15]);
  const bigForbidden = [big.mids.slice(0, 8), big.mids.slice(8)];
  for (const pairs of await runs(h, big.gid, 20)) assertValid(h, pairs, big.mids, bigForbidden);
  h.log('запасной путь (паросочетание): 16 участников, две семьи по 8, все пары допустимы');

  // Невозможные случаи: 3 участника и одно исключение; семья из трёх при четырёх участниках.
  const three = await makeGroup(h, 3);
  await exclude(h, three, [0, 1]);
  await h.rejects(h.q('select * from private.compute_draw($1)', [three.gid]), (e) => {
    h.assert.equal(e.message, 'DRAW_IMPOSSIBLE');
    h.assert.equal(e.hint, 'remove_exclusions');
    h.assert.deepEqual(JSON.parse(e.detail).sort(), [three.mids[0], three.mids[1]].sort());
    return true;
  });
  const check3 = (await h.asUser(three.owner, 'select * from public.draw_check($1)', [three.gid])).rows[0];
  h.assert.equal(check3.feasible, false);
  h.assert.equal(check3.small_group_warning, true);
  h.assert.deepEqual([...check3.blocked_member_ids].sort(), [three.mids[0], three.mids[1]].sort());

  const fam4 = await makeGroup(h, 4);
  await exclude(h, fam4, [0, 1, 2]);
  await h.rejects(h.q('select * from private.compute_draw($1)', [fam4.gid]), (e) => {
    h.assert.deepEqual(JSON.parse(e.detail).sort(), fam4.mids.slice(0, 3).sort());
    return true;
  });
  h.log('невозможные случаи: DRAW_IMPOSSIBLE с теми, кому не хватает получателя');

  // run_draw: права, мало участников, успех, повтор, невозможность ничего не сохраняет.
  const two = await makeGroup(h, 2);
  await h.rejects(h.asUser(two.owner, 'select * from public.run_draw($1)', [two.gid]), { message: 'TOO_FEW_MEMBERS', detail: '2' });

  await h.rejects(h.asUser(three.owner, 'select * from public.run_draw($1)', [three.gid]), code('DRAW_IMPOSSIBLE'));
  const after = (await h.q('select status, (select count(*)::int from public.assignments where group_id = $1) n, (select count(*)::int from public.chats where group_id = $1) c from public.groups where id = $1', [three.gid])).rows[0];
  h.assert.deepEqual(after, { status: 'open', n: 0, c: 0 }, 'impossible draw saved something');

  const main = await makeGroup(h, 5);
  await h.rejects(h.asUser(main.users[1], 'select * from public.run_draw($1)', [main.gid]), code('NOT_ORGANIZER'));
  await h.rejects(h.asUser(main.users[1], 'select * from public.draw_check($1)', [main.gid]), code('NOT_ORGANIZER'));
  const ok = (await h.asUser(main.owner, 'select * from public.run_draw($1)', [main.gid])).rows[0];
  h.assert.equal(ok.status, 'drawn');
  h.assert.equal(ok.participant_count, 5);
  h.assert.deepEqual(Object.keys(ok).sort(), ['drawn_at', 'participant_count', 'status'], 'run_draw leaks pairs');
  const before = (await h.q('select giver_member_id, receiver_member_id from public.assignments where group_id = $1 order by 1', [main.gid])).rows;
  await h.rejects(h.asUser(main.owner, 'select * from public.run_draw($1)', [main.gid]), code('DRAW_ALREADY_DONE'));
  const again = (await h.q('select giver_member_id, receiver_member_id from public.assignments where group_id = $1 order by 1', [main.gid])).rows;
  h.assert.deepEqual(again, before, 'repeat call reshuffled');
  h.log('run_draw: права, TOO_FEW_MEMBERS, успех без пар в ответе, повтор не перетасовывает');

  // После жеребьёвки каждый видит только свою пару, организатор тоже.
  for (const u of main.users) {
    const mine = (await h.asUser(u, 'select giver_member_id from public.assignments')).rows;
    h.assert.equal(mine.length, 1);
    const groups = (await h.asUser(u, 'select has_assignment from public.get_my_groups() where group_id = $1', [main.gid])).rows;
    h.assert.equal(groups[0].has_assignment, true);
  }
  h.log('после жеребьёвки: каждый видит ровно одну свою пару');

  // Автозапуск.
  const autoOk = await makeGroup(h, 4);
  const autoBad = await makeGroup(h, 3);
  const setId = (await exclude(h, autoBad, [0, 1])).rows[0].add_exclusion;
  await h.q(`update public.groups set draw_at = now() - interval '1 minute' where id = any($1::uuid[])`, [[autoOk.gid, autoBad.gid]]);
  await h.q('select private.auto_draw()');
  const st = async (gid) => (await h.q('select status, draw_failed_at is not null failed from public.groups where id = $1', [gid])).rows[0];
  h.assert.deepEqual(await st(autoOk.gid), { status: 'drawn', failed: false });
  h.assert.deepEqual(await st(autoBad.gid), { status: 'open', failed: true });
  const firstFail = (await h.q('select draw_failed_at from public.groups where id = $1', [autoBad.gid])).rows[0].draw_failed_at;
  await h.q('select private.auto_draw()');
  h.assert.deepEqual((await h.q('select draw_failed_at from public.groups where id = $1', [autoBad.gid])).rows[0].draw_failed_at, firstFail, 'retried failed draw');
  await h.asUser(autoBad.owner, 'select public.remove_exclusion($1)', [setId]);
  await h.q('select private.auto_draw()');
  h.assert.deepEqual(await st(autoBad.gid), { status: 'drawn', failed: false });
  h.log('автозапуск: проводит, невозможную помечает один раз, после правки исключений проводит');

  // Равномерность: 4 участника, 9 допустимых вариантов, 1800 прогонов, хи-квадрат при 8 степенях свободы.
  const uni = await makeGroup(h, 4);
  const counts = new Map();
  for (const pairs of await runs(h, uni.gid, 1800)) {
    const key = JSON.stringify(pairs.sort());
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  h.assert.equal(counts.size, 9, 'not all 9 derangements of 4 occur');
  const expected = 1800 / 9;
  const chi2 = [...counts.values()].reduce((s, c) => s + (c - expected) ** 2 / expected, 0);
  h.assert.ok(chi2 < 26.12, `distribution is not uniform: chi2=${chi2.toFixed(2)} (critical 26.12 at p=0.001)`);
  h.log(`равномерность: 9 вариантов, хи-квадрат ${chi2.toFixed(2)} < 26.12`);

  // Права на функции.
  await h.rejects(h.asUser(main.owner, 'select * from private.compute_draw($1)', [main.gid]), /permission denied/);
  await h.rejects(h.asUser(main.owner, 'select private.auto_draw()'), /permission denied/);
  await h.rejects(h.asAnon('select * from public.run_draw($1)', [main.gid]), /permission denied/);
  h.log('внутренние функции жеребьёвки клиентам недоступны');
}
