const { cmd } = require('./_redis');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Метод не поддерживается' });
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const codes = (Array.isArray(body.codes) ? body.codes : [])
      .filter(c => typeof c === 'string' && /^[A-Za-z0-9_-]{1,32}$/.test(c))
      .slice(0, 50);
    if (!codes.length) return res.status(200).json({ clicks: {} });

    // существует ли ссылка + сколько кликов
    const links = await cmd(['MGET', ...codes.map(c => 'l:' + c)]);
    const clicks = await cmd(['MGET', ...codes.map(c => 'c:' + c)]);
    const out = {};
    codes.forEach((c, i) => { if (links[i]) out[c] = Number(clicks[i]) || 0; });
    return res.status(200).json({ clicks: out });
  } catch (e) {
    return res.status(200).json({ clicks: {} });
  }
};
