// Мини-клиент Upstash Redis (REST). Без зависимостей.
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

async function pipeline(commands) {
  if (!URL_ || !TOKEN) throw new Error('NO_DB');
  const r = await fetch(URL_ + '/pipeline', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
  });
  if (!r.ok) throw new Error('DB_ERROR');
  const arr = await r.json();
  return arr.map(x => {
    if (x.error) throw new Error('DB_ERROR');
    return x.result;
  });
}

const cmd = async c => (await pipeline([c]))[0];

module.exports = { pipeline, cmd };
