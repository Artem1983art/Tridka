const crypto = require('crypto');
const { pipeline, cmd } = require('./_redis');

const RESERVED = ['index', 'api', 'data', 'admin', 'static', 'favicon'];
const MAX_PER_HOUR = 30;

function randomCode(len = 6) {
  const chars = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < len; i++) out += chars[crypto.randomInt(chars.length)];
  return out;
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Метод не поддерживается' });
  const send = (code, obj) => res.status(code).json(obj);

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    let url = String(body.url || '').trim();
    if (url && !/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) url = 'https://' + url;

    let parsed;
    try { parsed = new URL(url); } catch (e) { parsed = null; }
    if (!parsed || url.length > 2048 || !['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname.includes('.')) {
      return send(400, { error: 'Введите корректную ссылку (http:// или https://)' });
    }
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase();
    if (parsed.host.toLowerCase() === host) {
      return send(400, { error: 'Нельзя сокращать ссылки этого же сайта' });
    }

    const alias = String(body.alias || '').trim();
    if (alias) {
      if (!/^[A-Za-z0-9_-]{3,32}$/.test(alias)) {
        return send(400, { error: 'Свой адрес: 3–32 символа — буквы, цифры, - и _' });
      }
      if (RESERVED.includes(alias.toLowerCase())) return send(400, { error: 'Этот адрес зарезервирован' });
    }
    const days = Number(body.days) || 0;
    const ttl = [1, 7, 30, 365].includes(days) ? days * 86400 : 0;

    // лимит запросов с одного IP
    const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
    const rk = 'rl:' + crypto.createHash('sha256').update(ip).digest('hex').slice(0, 24);
    const [count] = await pipeline([['INCR', rk], ['EXPIRE', rk, 3600, 'NX']]);
    if (count > MAX_PER_HOUR) return send(429, { error: 'Слишком много запросов, попробуйте позже' });

    const value = JSON.stringify({ url, created: Date.now(), custom: !!alias });
    const setCmd = code => {
      const c = ['SET', 'l:' + code, value, 'NX'];
      if (ttl) c.push('EX', ttl);
      return c;
    };

    let code;
    if (alias) {
      const ok = await cmd(setCmd(alias));
      if (ok !== 'OK') return send(409, { error: 'Этот адрес уже занят' });
      code = alias;
    } else {
      for (let i = 0; i < 8; i++) {
        const c = randomCode(6);
        if (RESERVED.includes(c.toLowerCase())) continue;
        if ((await cmd(setCmd(c))) === 'OK') { code = c; break; }
      }
      if (!code) return send(500, { error: 'Не удалось создать ссылку, попробуйте ещё раз' });
    }
    if (ttl) await cmd(['EXPIRE', 'c:' + code, ttl]).catch(() => {});

    const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0];
    return send(200, { code, short: `${proto}://${host}/${code}` });
  } catch (e) {
    if (e.message === 'NO_DB') {
      return send(500, { error: 'База данных не подключена (см. инструкцию)' });
    }
    return send(500, { error: 'Ошибка сервера' });
  }
};
