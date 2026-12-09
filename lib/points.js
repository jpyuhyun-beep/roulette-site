// 포인트 장부 (넷리파이 Blobs에 저장)
const SPIN_COST = 50000;

async function store() {
  const { getStore } = await import("@netlify/blobs");
  return getStore("points");
}

function key(uid) {
  return `user:${String(uid)}`;
}

async function getEntry(uid) {
  const s = await store();
  return (await s.get(key(uid), { type: "json" })) || { points: 0, history: [] };
}

// amount가 양수면 추가, 음수면 제거합니다. 변경 후 포인트를 돌려줍니다.
async function changePoints(uid, amount, reason, byId) {
  const s = await store();
  const entry = await getEntry(uid);
  const next = entry.points + amount;
  if (next < 0) {
    throw new Error(`포인트가 부족해요. 현재 ${entry.points.toLocaleString("ko-KR")}포인트예요.`);
  }
  entry.points = next;
  entry.history = [...entry.history, { amount, reason, by: String(byId), at: Date.now() }].slice(-100);
  await s.setJSON(key(uid), entry);
  return next;
}

// 룰렛 1회: 보유 포인트가 SPIN_COST 이상이어야 하고, 차감 후 gain만큼 더합니다.
async function chargeSpin(uid, gain, label) {
  const entry = await getEntry(uid);
  if (entry.points < SPIN_COST) {
    throw new Error(
      `포인트가 부족해요. 룰렛 1회에 ${SPIN_COST.toLocaleString("ko-KR")}포인트가 필요해요. ` +
      `현재 ${entry.points.toLocaleString("ko-KR")}포인트예요.`
    );
  }
  return changePoints(uid, gain - SPIN_COST, `룰렛 1회: ${label}`, uid);
}

module.exports = { SPIN_COST, getEntry, changePoints, chargeSpin };
