// 건물 정보를 주는 서버를 흉내 낸다. 건물 번호 목록을 보내면 0.2초 뒤에 경과 연수를 돌려준다.
export const api = { requests: 0 };

export async function fetchBuildings(ids) {
  api.requests++;
  await new Promise((resolve) => setTimeout(resolve, 200));
  return ids.map((id) => ({ id, years: (id * 37) % 45 }));
}
