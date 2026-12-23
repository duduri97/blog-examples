"""여러 조건을 동시에 돌려 응답 코드, 연결 풀, CLOSE_WAIT 를 잰다. 실행: python measure.py"""
import collections, concurrent.futures, http.client, json, subprocess, sys, time
sys.stdout.reconfigure(encoding="utf-8")
SINCE = {"If-Modified-Since": "Tue, 01 Dec 2026 00:00:00 GMT"}
CASES = [  # 이름, 경로, 요청 헤더, 게이트웨이 옵션
    ("1 일반 요청", "/tiles/always200/a", {}, []),
    ("2 조건부 요청", "/tiles/always200/a", SINCE, []),
    ("3 조건부 + 유휴 연결 정리", "/tiles/always200/a", SINCE, ["--demo.evict-idle=true"]),
    ("4 조건부, 타일 서버가 304로 답함", "/tiles/real304/a", SINCE, []),
    ("5 조건부 + 응답 헤더 제거(수정)", "/tiles/always200/a", SINCE, ["--demo.strip-validators=true"]),
    ("6 ETag로 조건부 요청", "/tiles/etag/a", {"If-None-Match": '"v1"'}, []),
    ("7 ETag 조건부 + 응답 헤더 제거(수정)", "/tiles/etag/a", {"If-None-Match": '"v1"'}, ["--demo.strip-validators=true"]),
]
if len(sys.argv) > 1:  # 예: python measure.py 2 5 → 그 번호만
    CASES = [CASES[int(n) - 1] for n in sys.argv[1:]]
WAIT = 20

def get(port, path, headers={}):
    c = http.client.HTTPConnection("127.0.0.1", port, timeout=30)
    t = time.time(); c.request("GET", path, headers=headers); r = c.getresponse(); b = r.read(); c.close()
    return r.status, len(b), round(time.time() - t, 2), b

def close_wait(up):
    out = subprocess.run(["netstat", "-ano", "-p", "TCP"], capture_output=True, text=True, errors="replace").stdout
    return sum(1 for l in out.splitlines() if "CLOSE_WAIT" in l and l.split()[2].endswith(f":{up}"))

def ready(port, path):
    for _ in range(120):
        try:
            if get(port, path)[0] == 200: return
        except OSError: pass
        time.sleep(0.5)
    raise RuntimeError(f"{port} not ready")

def run(i, case):
    name, path, headers, opts = case
    gw, up = 18100 + i * 2, 18101 + i * 2
    procs = [subprocess.Popen(["java", "-Xmx64m", "-Dsun.net.httpserver.idleInterval=5", "-cp", "target/upstream", "TileServer", str(up)],
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL),
             subprocess.Popen(["java", "-Xmx160m", "-jar", "target/gateway-304-leak-1.0.0.jar", f"--server.port={gw}",
                               f"--demo.upstream=http://127.0.0.1:{up}", *opts],
                              stdout=open(f"target/gateway-{i}.log", "w"), stderr=subprocess.STDOUT)]
    try:
        ready(up, "/stats"); ready(gw, "/pool")
        res = [get(gw, path, headers) for _ in range(40)]
        pool = json.loads(get(gw, "/pool")[3]); stats = json.loads(get(up, "/stats")[3])
        time.sleep(WAIT)
        after = json.loads(get(gw, "/pool")[3]); cw = close_wait(up); again = get(gw, path, headers)
        codes = [r[0] for r in res]
        fail = next((n + 1 for n, r in enumerate(res) if r[0] >= 500), None)
        return {"조건": name, "응답 코드": dict(collections.Counter(codes)), "첫 실패": fail,
                "실패 응답 시간": res[fail - 1][2] if fail else None, "본문 크기": res[0][1],
                "40번 직후 풀": pool, "타일 서버": stats,
                f"{WAIT}초 뒤 풀": after, f"{WAIT}초 뒤 CLOSE_WAIT": cw, f"{WAIT}초 뒤 한 번 더": again[0]}
    finally:
        for p in procs: p.kill(); p.wait()

with concurrent.futures.ThreadPoolExecutor(5) as ex:
    for r in ex.map(run, range(len(CASES)), CASES): print(json.dumps(r, ensure_ascii=False))
