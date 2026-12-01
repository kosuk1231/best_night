// 포토제닉 심사 — 구글 Apps Script 중계 (Vercel 서버리스 함수)
// 브라우저 → 같은 사이트의 /api/pg → (서버에서) 구글 Apps Script
// 브라우저 보안 설정·확장 프로그램·구글 다중 로그인 영향을 받지 않도록 서버가 대신 불러 줍니다.
const ALLOW = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/;

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const q = Object.assign({}, req.query || {});
  const api = String(q.api || '');
  delete q.api;
  if (!ALLOW.test(api)) return res.status(400).json({ ok: false, error: 'API 주소가 올바르지 않습니다.' });

  const url = new URL(api);
  Object.entries(q).forEach(([k, v]) => url.searchParams.set(k, Array.isArray(v) ? v[0] : String(v)));

  let r, text;
  try {
    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
      r = await fetch(url, { method: 'POST', body, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow' });
    } else {
      r = await fetch(url, { redirect: 'follow' });
    }
    text = await r.text();
  } catch (e) {
    return res.status(200).json({ ok: false, error: '중계 서버가 구글에 연결하지 못했습니다. (' + (e && e.message || e) + ')', via: 'proxy' });
  }
  try {
    JSON.parse(text);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.status(200).send(text);
  } catch (_) {
    // 구글이 JSON 대신 화면(오류·로그인 등)을 돌려준 경우 → 그 화면의 글자를 그대로 알려 줌
    const plain = text.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300);
    return res.status(200).json({ ok: false, via: 'proxy',
      error: `구글 서버가 데이터 대신 다른 화면을 돌려주었습니다 (응답 ${r.status}) : ${plain || '(빈 화면)'}` });
  }
};
