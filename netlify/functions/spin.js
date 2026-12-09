const crypto = require("crypto");

const ITEMS = ["꽝", "100 포인트", "500 포인트", "꽝", "1000 포인트", "한 번 더!", "꽝", "잭팟 🎉"];

function json(statusCode, body) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    body: JSON.stringify(body),
  };
}

function b64urlDecode(str) {
  let s = str.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  return Buffer.from(s, "base64").toString("utf8");
}

function verify(token) {
  const secret = process.env.ROULETTE_SECRET;
  if (!secret || !token || !token.includes(".")) return null;

  const idx = token.lastIndexOf(".");
  const body = token.slice(0, idx);
  const sig = token.slice(idx + 1);

  const expected = crypto.createHmac("sha256", secret).update(body).digest("hex");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  let data;
  try {
    data = JSON.parse(b64urlDecode(body));
  } catch {
    return null;
  }
  if (!data.exp || data.exp < Math.floor(Date.now() / 1000)) return null;
  return data;
}

async function discord(method, path, body) {
  const res = await fetch(`https://discord.com/api/v10${path}`, {
    method,
    headers: {
      Authorization: `Bot ${process.env.DISCORD_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {}
  return { ok: res.ok, status: res.status, data };
}

exports.handler = async (event) => {
  const token = event.queryStringParameters && event.queryStringParameters.t;
  const data = verify(token);
  if (!data) return json(400, { error: "잘못된 링크예요." });

  const path = `/channels/${data.c}/messages/${data.m}`;

  if (event.httpMethod === "GET") {
    return json(200, { items: ITEMS, user_name: data.user_name || "" });
  }

  if (event.httpMethod !== "POST") {
    return json(405, { error: "허용되지 않은 요청이에요." });
  }

  const msg = await discord("GET", path);
  if (!msg.ok) return json(400, { error: `디스코드 메시지를 찾을 수 없어요 (${msg.status})` });
  if (!msg.data.components || msg.data.components.length === 0) {
    return json(400, { error: "이미 돌린 룰렛이에요." });
  }

  const index = crypto.randomInt(ITEMS.length);
  const item = ITEMS[index];

  const patch = await discord("PATCH", path, {
    embeds: [
      {
        title: "🎰 룰렛 결과",
        description: `<@${data.uid}>님의 결과는...\n# ${item}`,
        color: 0xf1c40f,
      },
    ],
    components: [],
  });
  if (!patch.ok) return json(500, { error: "디스코드 업데이트에 실패했어요." });

  return json(200, { index, item });
};
