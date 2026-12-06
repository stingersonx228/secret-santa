// Бонус «Telegram-бот»: токен привязки одноразовый и истекает, без секрета вебхука RPC не работают,
// привязку видит только владелец (и без chat_id), аноним таблицу не читает, отправка анонимна и только после привязки.

const SECRET = 'webhook-secret-0123456789abcdef';
const BOT_TOKEN = '123456:TEST-bot-token';

export default async function telegramTests(h) {
  const code = (c) => ({ message: c });
  const alice = await h.createUser({ email: 'tg-alice@test.local' });
  const bob = await h.createUser({ email: 'tg-bob@test.local' });
  await h.asUser(bob, "update public.profiles set locale = 'kk' where id = $1", [bob]);
  const link = (secret, token, chat) => h.asAnon('select public.telegram_link($1, $2, $3) locale', [secret, token, chat]);
  const newToken = async (u) => (await h.asUser(u, 'select public.telegram_link_token() t')).rows[0].t;

  // --- аноним: ни таблиц, ни выдачи токенов
  await h.rejects(h.asAnon('select * from public.telegram_links'), /permission denied/);
  await h.rejects(h.asAnon('select * from private.telegram_link_tokens'), /permission denied/);
  await h.rejects(h.asUser(alice, 'select * from private.telegram_link_tokens'), /permission denied/);
  await h.rejects(h.asAnon('select public.telegram_link_token()'), /permission denied/);
  await h.rejects(h.asAnon('select public.telegram_unlink()'), /permission denied/);
  // Вебхуковые RPC вошедшему пользователю не нужны.
  await h.rejects(h.asUser(alice, 'select public.telegram_link($1, $2, 1)', [SECRET, 'x']), /permission denied/);
  h.log('аноним не читает привязки и токены, не выдаёт токены; вебхуковые RPC только для anon');

  // --- без Vault (как на стенде) бот выключен: любой секрет отклоняется
  const t1 = await newToken(alice);
  h.assert.match(t1, /^[0-9a-f]{64}$/);
  await h.rejects(link(SECRET, t1, 1001), code('NOT_AUTHENTICATED'));
  await h.rejects(h.asAnon('select public.telegram_unlink_chat($1, 1001)', [SECRET]), code('NOT_AUTHENTICATED'));

  // Заглушка Vault и pg_net (на стенде их нет): так же устроены, как в Supabase.
  await h.q(`create schema vault; create table vault.decrypted_secrets (name text primary key, decrypted_secret text)`);
  await h.q(`create schema net; create table net.calls (id serial, url text, headers jsonb, body jsonb)`);
  await h.q(`create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}',
    timeout_milliseconds int default 5000) returns bigint language sql as
    $$ insert into net.calls (url, headers, body) values (url, headers, body) returning id::bigint $$`);
  await h.q(`insert into vault.decrypted_secrets values ('telegram_webhook_secret', 'short')`);
  await h.rejects(link('short', t1, 1001), code('NOT_AUTHENTICATED')); // секрет короче 16 символов не принимаем
  await h.q(`update vault.decrypted_secrets set decrypted_secret = $1 where name = 'telegram_webhook_secret'`, [SECRET]);
  await h.rejects(link('wrong-secret-0123456789', t1, 1001), code('NOT_AUTHENTICATED'));
  await h.rejects(link(null, t1, 1001), code('NOT_AUTHENTICATED'));
  h.log('без секрета в Vault или с чужим секретом RPC вебхука ничего не делают');

  // --- проверка ввода
  await h.rejects(link(SECRET, 'not-a-token', 1001), code('VALIDATION_FAILED'));
  await h.rejects(link(SECRET, t1, -5), code('VALIDATION_FAILED'));
  // Выдуманный токен правильного вида не привязывает.
  await h.rejects(link(SECRET, 'a'.repeat(64), 1001), code('NOT_FOUND'));
  // В базе лежит не токен, а его хеш.
  const stored = (await h.q('select token_hash from private.telegram_link_tokens')).rows.map((r) => r.token_hash);
  h.assert.ok(stored.length === 1 && !stored.includes(t1), 'token stored in plain text');

  // --- привязка и однократность
  h.assert.equal((await link(SECRET, t1, 1001)).rows[0].locale, 'ru');
  await h.rejects(link(SECRET, t1, 1001), code('NOT_FOUND'));
  await h.rejects(link(SECRET, t1, 2002), code('NOT_FOUND'));
  h.assert.equal((await h.q('select count(*)::int n from private.telegram_link_tokens where user_id = $1', [alice])).rows[0].n, 0);
  h.log('токен привязывает один раз, выдуманный токен не привязывает, в базе только sha256');

  // --- видимость: только своя привязка и без chat_id
  const mine = (await h.asUser(alice, 'select user_id, linked_at from public.telegram_links')).rows;
  h.assert.equal(mine.length, 1);
  h.assert.equal(mine[0].user_id, alice);
  h.assert.equal((await h.asUser(bob, 'select count(*)::int n from public.telegram_links')).rows[0].n, 0);
  await h.rejects(h.asUser(alice, 'select chat_id from public.telegram_links'), /permission denied/);
  await h.rejects(h.asUser(alice, 'insert into public.telegram_links (user_id, chat_id) values ($1, 5)', [alice]), /permission denied/);
  await h.rejects(h.asUser(bob, 'update public.telegram_links set user_id = $1', [bob]), /permission denied/);
  h.log('пользователь видит только свою привязку и без chat_id, писать в таблицу напрямую нельзя');

  // --- срок 15 минут и «новый токен гасит старый»
  const tOld = await newToken(bob);
  const tNew = await newToken(bob);
  await h.rejects(link(SECRET, tOld, 2002), code('NOT_FOUND'));
  await h.q(`update private.telegram_link_tokens set expires_at = now() - interval '1 second' where user_id = $1`, [bob]);
  await h.rejects(link(SECRET, tNew, 2002), code('NOT_FOUND'));
  h.assert.equal((await h.asUser(bob, 'select count(*)::int n from public.telegram_links')).rows[0].n, 0);
  const expiresIn = (await h.q(`select extract(epoch from expires_at - now())::int s from private.telegram_link_tokens
    where token_hash = private.telegram_token_hash($1)`, [await newToken(bob)])).rows[0].s;
  h.assert.ok(expiresIn > 890 && expiresIn <= 900, `token ttl ${expiresIn}`);
  h.log('токен живёт 15 минут, просроченный и предыдущий не привязывают');

  // --- токен привязывает того, кто его выдал, а не того, чей чат: один чат — один аккаунт
  h.assert.equal((await link(SECRET, await newToken(bob), 1001)).rows[0].locale, 'kk');
  h.assert.equal((await h.asUser(alice, 'select count(*)::int n from public.telegram_links')).rows[0].n, 0);
  h.assert.equal((await h.q('select user_id from public.telegram_links where chat_id = 1001')).rows[0].user_id, bob);
  h.log('чужой токен привязывает только своего владельца; чат переезжает, а не раздваивается');

  // --- отвязка: из профиля и командой /stop
  h.assert.equal((await h.asUser(bob, 'select public.telegram_unlink() ok')).rows[0].ok, true);
  h.assert.equal((await h.asUser(bob, 'select public.telegram_unlink() ok')).rows[0].ok, false);
  await link(SECRET, await newToken(alice), 3003);
  await h.rejects(h.asAnon('select public.telegram_unlink_chat($1, 3003)', ['wrong-secret-0123456789']), code('NOT_AUTHENTICATED'));
  h.assert.equal((await h.asAnon('select public.telegram_unlink_chat($1, 3003) l', [SECRET])).rows[0].l, 'ru');
  h.assert.equal((await h.asAnon('select public.telegram_unlink_chat($1, 3003) l', [SECRET])).rows[0].l, null);
  h.assert.equal((await h.q('select count(*)::int n from public.telegram_links')).rows[0].n, 0);
  h.log('отвязка кнопкой в профиле и /stop (только с секретом вебхука)');

  // --- отправка: без токена бота ничего, с токеном — только привязанным и только новое
  await h.q(`insert into public.notifications (user_id, kind, title, body, link, dedupe_key, created_at)
    values ($1, 'draw_done', 'До привязки', 'старое', '/groups/x', 'tg-old', now() - interval '1 minute')`, [alice]);
  await link(SECRET, await newToken(alice), 4004);
  await h.q(`insert into public.notifications (user_id, kind, title, body, link, dedupe_key)
    values ($1, 'message_to_recipient', 'Тайный Санта <написал>', 'Новое сообщение в группе «A & B».', '/groups/g1/chat/c1', 'tg-1'),
           ($1, 'draw_failed', 'Без ссылки', 'тело', null, 'tg-2'),
           ($2, 'draw_done', 'Не привязан', 'тело', '/groups/g2', 'tg-3')`, [alice, bob]);
  h.assert.equal((await h.q('select private.send_pending_telegram() n')).rows[0].n, 0);
  h.assert.equal((await h.q('select count(*)::int n from net.calls')).rows[0].n, 0);

  await h.q(`insert into vault.decrypted_secrets values ('telegram_bot_token', $1), ('site_url', 'https://santa.example/')`, [BOT_TOKEN]);
  h.assert.equal((await h.q('select private.send_pending_telegram() n')).rows[0].n, 2);
  h.assert.equal((await h.q('select private.send_pending_telegram() n')).rows[0].n, 0, 'sent twice');
  const calls = (await h.q('select url, body from net.calls order by id')).rows;
  h.assert.equal(calls.length, 2);
  h.assert.equal(calls[0].url, `https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`);
  h.assert.equal(calls[0].body.chat_id, 4004);
  h.assert.equal(calls[0].body.text, '<b>Тайный Санта &lt;написал&gt;</b>\nНовое сообщение в группе «A &amp; B».');
  h.assert.deepEqual(calls[0].body.reply_markup.inline_keyboard, [[{ text: 'Открыть', web_app: { url: 'https://santa.example/groups/g1/chat/c1' } }]]);
  h.assert.equal(calls[1].body.reply_markup, undefined);
  // В запросе нет ни одного id пользователя: ни получателя, ни кого-то ещё.
  for (const id of [alice, bob]) h.assert.ok(!JSON.stringify(calls).includes(id), 'telegram payload leaks user id');
  const marks = (await h.q(`select dedupe_key, telegram_sent_at is not null tg, email_sent_at is not null mail
    from public.notifications where dedupe_key like 'tg-%' order by dedupe_key`)).rows;
  h.assert.deepEqual(marks, [
    { dedupe_key: 'tg-1', tg: true, mail: false },
    { dedupe_key: 'tg-2', tg: true, mail: false },
    { dedupe_key: 'tg-3', tg: false, mail: false },
    { dedupe_key: 'tg-old', tg: false, mail: false },
  ]);
  await h.rejects(h.asUser(alice, 'select private.send_pending_telegram()'), /permission denied/);
  h.log('отправка: без токена бота ничего, только привязанным, только после привязки, один раз, абсолютная ссылка, email_sent_at не тронут');

  // --- удаление аккаунта уносит привязку
  await h.q('delete from auth.users where id = $1', [alice]);
  h.assert.equal((await h.q('select count(*)::int n from public.telegram_links')).rows[0].n, 0);
  h.log('удаление аккаунта удаляет привязку');
}
