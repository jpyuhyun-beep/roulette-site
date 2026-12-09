// 봇 전용 포인트 API (봇이 ROULETTE_SECRET으로 호출)
const crypto = require("crypto");
const { getEntry, changePoints } = require("../../lib/points.js");

function json(statusCode, body) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    body: JSON.stringify(body),
  };
}

function authorized(event) {
  const secret = process.env.ROULETTE_SECRET || "";
  const headers = event.headers || {};
  const header = headers.authorization || headers.Authorization || "";
  const given = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!secret) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

exports.handler = async (event) => {
  if (!authorized(event)) return json(401, { error: "권한이 없어요." });

  try {
    if (event.httpMethod === "GET") {
      const uid = event.queryStringParameters && event.queryStringParameters.uid;
      if (!uid) return json(400, { error: "uid가 필요해요." });
      const entry = await getEntry(uid);
      return json(200, { points: entry.points });
    }

    if (event.httpMethod === "POST") {
      const body = JSON.parse(event.body || "{}");
      if (!body.uid || !Number.isInteger(body.amount)) {
        return json(400, { error: "uid와 amount(정수)가 필요해요." });
      }
      const total = await changePoints(
        String(body.uid),
        body.amount,
        String(body.reason || ""),
        String(body.by || ""),
      );
      return json(200, { points: total });
    }

    return json(405, { error: "허용되지 않은 요청이에요." });
  } catch (e) {
    return json(400, { error: e.message });
  }
};
