// 👻 유령 낚시표: 죽은 참가자에게 물결마을 낚시터 입장 링크를 만들어 줌 (Vercel 서버 함수)
// 비밀 열쇠는 Vercel 환경 변수 GUEST_KEY 에서만 읽어요. 화면(브라우저)로는 절대 나가지 않아요.
const crypto = require('crypto');

const DB = 'https://jowonu-107aa-default-rtdb.asia-southeast1.firebasedatabase.app/m1';
const FISH = 'https://mulgyeol-fishing.onrender.com/?ghost=';
const TTL = 10 * 60 * 1000; // 10분 (일부러 죽고 싶어지지 않게 짧게)

const getJSON = async (url) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error('db ' + r.status);
  return r.json();
};

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST만 돼요' });

  const key = process.env.GUEST_KEY;
  if (!key) return res.status(500).json({ error: '서버에 GUEST_KEY가 아직 없어요' });

  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  b = b || {};
  const n = String(b.n || '').slice(0, 20);
  const v = String(b.v || '').replace(/[.#$\[\]\/\s]/g, '').slice(0, 12);
  if (!n) return res.status(400).json({ error: '이름이 없어요' });

  const root = v ? DB + '/vr/' + encodeURIComponent(v) : DB;
  try {
    const g = await getJSON(root + '/game.json');
    if (!g || !g.roles || !g.roles[n]) return res.status(403).json({ error: '이번 판 참가자가 아니에요' });
    if (!['vote', 'trial', 'night'].includes(g.phase)) return res.status(403).json({ error: '판이 진행 중일 때만 갈 수 있어요' });
    if (g.alive && g.alive[n]) return res.status(403).json({ error: '살아 있는 사람은 갈 수 없어요' });

    // 한 판에 한 사람당 링크 하나: 처음 만든 끝나는 시각을 저장해 두고 다시 누르면 같은 링크를 줌
    const sid = Number(g.sid) || 0;
    const slot = root + '/ghostfish/' + sid + '/' + encodeURIComponent(n) + '.json';
    let rec = await getJSON(slot);
    if (!rec || !rec.e) {
      rec = { e: Date.now() + TTL };
      await fetch(slot + '?print=silent', { method: 'PUT', body: JSON.stringify(rec) });
      const again = await getJSON(slot); // 동시에 두 번 눌렀을 때 먼저 저장된 값으로 맞춤
      if (again && again.e) rec = again;
    }

    const payload = Buffer.from(JSON.stringify({ n: n.slice(0, 10), g: sid, e: rec.e })).toString('base64url');
    const sig = crypto.createHmac('sha256', key).update(payload).digest('base64url');
    return res.status(200).json({ url: FISH + payload + '.' + sig, e: rec.e });
  } catch (e) {
    return res.status(502).json({ error: '잠시 후 다시 눌러 주세요' });
  }
};
