// Бонус 3: благодарность Санте с фото. Пишет только получатель своего чата, читают только две стороны чата,
// уведомление уходит Санте и ничего не говорит получателю о том, кто его Санта.

let seq = 0;

async function makeDrawnGroup(h, n) {
  const users = [];
  for (let i = 0; i < n; i++) users.push(await h.createUser({ email: `t${++seq}@test.local` }));
  const g = (await h.asUser(users[0],
    `select * from public.create_group('Спасибо', 1000, 'KZT', now() + interval '1 day', now() + interval '3 days')`)).rows[0];
  for (const u of users.slice(1)) await h.asUser(u, 'select * from public.join_group($1)', [g.invite_code]);
  await h.asUser(users[0], 'select * from public.run_draw($1)', [g.id]);
  const pairs = (await h.q(
    `select a.chat_id, gm.user_id giver_user, rm.user_id receiver_user
     from public.assignments a
     join public.members gm on gm.id = a.giver_member_id
     join public.members rm on rm.id = a.receiver_member_id
     where a.group_id = $1`, [g.id])).rows;
  return { gid: g.id, owner: users[0], users, pairs };
}

export default async function thanksTests(h) {
  const code = (c) => ({ message: c });
  const grp = await makeDrawnGroup(h, 5);
  // Пара без организатора: на ней проверяем, что организатор ничего не видит.
  const pair = grp.pairs.find((p) => p.giver_user !== grp.owner && p.receiver_user !== grp.owner);
  const { chat_id: chat, giver_user: santa, receiver_user: recipient } = pair;
  const stranger = grp.users.find((u) => ![santa, recipient, grp.owner].includes(u));
  const photo = `${recipient}/${chat}.jpg`;

  // Писать может только получатель этого чата.
  await h.rejects(h.asUser(santa, 'select * from public.send_thanks($1, $2, null)', [chat, 'Сам себе']), code('NOT_FOUND'));
  await h.rejects(h.asUser(stranger, 'select * from public.send_thanks($1, $2, null)', [chat, 'Чужой']), code('NOT_FOUND'));
  await h.rejects(h.asUser(grp.owner, 'select * from public.send_thanks($1, $2, null)', [chat, 'Организатор']), code('NOT_FOUND'));
  await h.rejects(h.asAnon('select * from public.send_thanks($1, $2, null)', [chat, 'Аноним']), /permission denied/);
  await h.rejects(h.asUser(recipient, 'select * from public.send_thanks($1, $2, null)', [chat, '   ']), code('VALIDATION_FAILED'));
  // Фото только в своей папке и под именем своего чата.
  await h.rejects(h.asUser(recipient, 'select * from public.send_thanks($1, $2, $3)', [chat, 'Спасибо', `${santa}/${chat}.jpg`]), code('VALIDATION_FAILED'));
  await h.rejects(h.asUser(recipient, 'select * from public.send_thanks($1, $2, $3)', [chat, 'Спасибо', `${recipient}/other.jpg`]), code('VALIDATION_FAILED'));
  // Прямо в таблицу писать нельзя никому.
  await h.rejects(h.asUser(recipient, 'insert into public.thanks (chat_id, body) values ($1, $2)', [chat, 'Мимо RPC']), /permission denied/);

  const sent = (await h.asUser(recipient, 'select * from public.send_thanks($1, $2, $3)', [chat, 'Спасибо, это было в точку!', photo])).rows[0];
  h.assert.equal(sent.photo_path, photo);
  // Правка текста не плодит строк и уведомлений.
  await h.asUser(recipient, 'select * from public.send_thanks($1, $2, $3)', [chat, 'Спасибо огромное!', photo]);

  // Читают обе стороны чата, больше никто.
  const bySanta = (await h.asUser(santa, 'select body, photo_path from public.thanks where chat_id = $1', [chat])).rows;
  h.assert.deepEqual(bySanta, [{ body: 'Спасибо огромное!', photo_path: photo }]);
  h.assert.equal((await h.asUser(recipient, 'select count(*)::int n from public.thanks where chat_id = $1', [chat])).rows[0].n, 1);
  for (const u of [stranger, grp.owner]) {
    h.assert.equal((await h.asUser(u, 'select count(*)::int n from public.thanks')).rows[0].n, 0, 'foreign thanks visible');
  }
  await h.rejects(h.asAnon('select * from public.thanks'), /permission denied/);

  // Санте одно уведомление на чат, на его языке; у получателя уведомления о благодарности нет.
  const notes = (await h.q(`select user_id, kind, body from public.notifications where kind = 'thanks_received'`)).rows;
  h.assert.equal(notes.length, 1);
  h.assert.equal(notes[0].user_id, santa);
  h.assert.ok(!JSON.stringify(notes).includes(recipient), 'notification leaks recipient id');

  // Файлы бакета: читать могут обе стороны чата и только файл из папки настоящего получателя.
  const readable = async (u, name) => (await h.asUser(u, 'select private.thanks_object_readable($1) ok', [name])).rows[0].ok;
  h.assert.equal(await readable(santa, photo), true);
  h.assert.equal(await readable(recipient, photo), true);
  h.assert.equal(await readable(stranger, photo), false);
  h.assert.equal(await readable(grp.owner, photo), false);
  // Даже сторона чата не прочитает файл, положенный в чужую папку под именем этого чата.
  h.assert.equal(await readable(santa, `${stranger}/${chat}.jpg`), false);
  h.assert.equal(await readable(santa, `${recipient}/../${chat}.jpg`), false);

  h.log('благодарность: пишет только получатель своего чата, видят только две стороны, Санте одно уведомление');
}
