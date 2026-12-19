const { cmd } = require('./_redis');

const page404 = `<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ссылка не найдена</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,sans-serif;background:#0f1220;color:#e9ecff;text-align:center}
h1{font-size:72px;margin:0}p{color:#8b93bd}a{color:#6c7bff}</style></head>
<body><div><h1>404</h1><p>Такой короткой ссылки нет или срок её жизни истёк.</p><a href="/">Создать свою ссылку</a></div></body></html>`;

module.exports = async (req, res) => {
  const code = String(req.query.c || '');
  try {
    if (/^[A-Za-z0-9_-]{1,32}$/.test(code)) {
      const raw = await cmd(['GET', 'l:' + code]);
      if (raw) {
        const { url } = JSON.parse(raw);
        await cmd(['INCR', 'c:' + code]).catch(() => {});
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Location', url);
        return res.status(302).end();
      }
    }
  } catch (e) {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(500).send('<p>Ошибка сервера</p>');
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.status(404).send(page404);
};
