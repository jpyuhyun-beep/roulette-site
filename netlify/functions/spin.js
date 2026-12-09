const crypto = require("crypto");

// 룰렛 항목 - 봇의 bot/config.py 의 ROULETTE_ITEMS 와 같게 맞춰 주세요
const ITEMS = [
  "꽝", "100 포인트", "500 포인트", "꽝", "1000 포인트", "한 번 더!", "꽝", "잭팟 🎉",
];

const API = "https://discord.com/api/v10";

const json = (status, body) => ({
  statusCode: status,
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify(body),
});

// 봇이 만든 서명된 토큰인지 확인하고 내용을 꺼냅니다
function verify(token) {
  const secret = process.env.ROULETTE_SECRET;
  if (!secret || !token || !token.includes(".")) throw new Error("잘못된 링크예요.");
  const [body, sig] = token.split(".");
  const expected = crypto.createHmac("sha256", secret).update(body).digest("hex");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw new Error("잘못된 링크예요.");
  const data = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  if (Math.floor(Date.now() / 1000) > data.exp) {
    throw new Error("링크가 만료됐어요. 디스코드에서 /룰렛을 다시 입력해 주세요.");
  }
  return data;
}

async function discord(method, path, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Bot ${process.env.DISCORD_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`디스코드 연결 오류 (${res.status})`);
  return res.json();
}

exports.handler = async (event) => {
  try {
    const token = (event.queryStringParameters || {}).t;
    const data = verify(token);
    const msgPath = `/channels/${data.c}/messages/${data.m}`;

    // 페이지를 열 때: 항목과 이름 전달
    if (event.httpMethod === "GET") {
      return json(200, { items: ITEMS, user_name: data.user_name });
    }

    if (event.httpMethod !== "POST") {
      return json(405, { error: "허용되지 않은 요청이에요." });
    }

    // 버튼(링크)이 아직 남아 있을 때만 한 번 돌릴 수 있습니다
    const msg = await discord("GET", msgPath);
    if (!msg.components || msg.components.length === 0) {
      return json(409, { error: "이미 돌린 룰렛이에요." });
    }

    // 결과는 서버에서 정합니다 (브라우저에서 조작 불가)
    const index = crypto.randomInt(ITEMS.length);
    const item = ITEMS[index];

    // 디스코드 메시지를 결과로 바꾸고 버튼을 없앱니다
    await discord("PATCH", msgPath, {
      embeds: [
        {
          title: "🎰 룰렛 결과",
          description: `<@${data.uid}>님의 결과는...\n\n# ${item}`,
          color: 0x57f287,
        },
      ],
      components: [],
    });

    return json(200, { index, item });
  } catch (err) {
    return json(400, { error: err.message });
  }
};
