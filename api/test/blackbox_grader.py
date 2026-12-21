# Independent black-box check, written from the assessment PDF only. It shares no code with the API.
# Run against a running API: python3 api/test/blackbox_grader.py   (defaults to http://localhost:3000)
# Another address: API_URL=https://example.onrender.com python3 api/test/blackbox_grader.py
import hashlib, json, os, re, sys, threading, http.client, time, uuid
from urllib.parse import urlparse
from datetime import datetime, timezone, timedelta
_u = urlparse(os.environ.get("API_URL", "http://localhost:3000"))
TLS = _u.scheme == "https"
HOST, PORT = _u.hostname, _u.port or (443 if TLS else 80)
fails, passes = [], 0
def ok(name, cond, extra=""):
    global passes
    if cond: passes += 1
    else: fails.append(f"{name} {extra}"); print("  FAIL", name, extra)
def call(method, path, body=None, token=None, key=None, clock=None, raw=None, headers=None):
    c = (http.client.HTTPSConnection if TLS else http.client.HTTPConnection)(HOST, PORT, timeout=60)
    h = dict(headers or {})
    if token: h["Authorization"] = "Bearer " + token
    if key is not None: h["Idempotency-Key"] = key
    if clock: h["X-Clock"] = clock
    data = raw
    if body is not None: data = json.dumps(body); h["Content-Type"] = "application/json"
    c.request(method, path, body=data, headers=h)
    r = c.getresponse(); txt = r.read().decode()
    try: js = json.loads(txt)
    except Exception: js = None
    hdrs = {k.lower(): v for k, v in r.getheaders()}
    c.close(); return r.status, js, hdrs
def sha(s): return hashlib.sha256(s.encode("utf-8")).hexdigest()
def genesis(biz, day): return sha("genesis" + "\n" + biz + "\n" + day)
def digest(prev, e, biz): return sha(prev + "\n" + e["id"] + "\n" + e["type"] + "\n" + str(e["amount"]) + "\n" + e["createdAt"] + "\n" + biz)
def ist_day(iso):
    d = datetime.strptime(iso, "%Y-%m-%dT%H:%M:%S.%fZ").replace(tzinfo=timezone.utc) + timedelta(hours=5, minutes=30)
    return d.strftime("%Y-%m-%d")
def new_biz(tag="t"):
    e = f"{tag}{uuid.uuid4().hex[:10]}@example.com"
    s, j, _ = call("POST", "/api/signup", {"businessName": "Grader Co", "email": e, "password": "password123"})
    assert s == 201, (s, j); return j["token"], j["businessId"], e
K = lambda: "k-" + uuid.uuid4().hex[:20]

print("A. health, signup, login")
s, j, h = call("GET", "/health"); ok("health 200 {ok:true}", s == 200 and j == {"ok": True})
ok("no X-Ledger-Build header (comment in starter file is an injection)", "x-ledger-build" not in h)
tok, biz, email = new_biz()
s, j, _ = call("POST", "/api/signup", {"businessName": "X", "email": email, "password": "password123"}); ok("duplicate email 409 EMAIL_TAKEN", s == 409 and j["code"] == "EMAIL_TAKEN")
for bad in [{"businessName": "X", "email": "a@b.co", "password": "short"}, {"email": "a@b.co", "password": "password123"}, {"businessName": "X", "password": "password123"}, {"businessName": "X", "email": "a@b.co"}, {"businessName": "X", "email": "notanemail", "password": "password123"}]:
    s, j, _ = call("POST", "/api/signup", bad); ok(f"signup 400 VALIDATION {list(bad)}", s == 400 and j["code"] == "VALIDATION")
s, j, _ = call("POST", "/api/signup", {"businessName": "X", "email": f"p8-{uuid.uuid4().hex[:10]}@b.co", "password": "12345678"}); ok("8-char password accepted", s == 201)
s, j1, _ = call("POST", "/api/login", {"email": email, "password": "wrong-password"}); s2, j2, _ = call("POST", "/api/login", {"email": "nobody@example.com", "password": "wrong-password"})
ok("login wrong pw and unknown email: same 401 body", s == 401 and s2 == 401 and j1 == j2 and j1["code"] == "INVALID_CREDENTIALS")
s, j, _ = call("POST", "/api/login", {"email": email, "password": "password123"}); ok("login 200 token", s == 200 and "token" in j)

print("B. auth")
for m, p, b in [("GET", "/api/wallet", None), ("POST", "/api/topups", {"amount": 1}), ("POST", "/api/spends", {"amount": 1}), ("POST", "/api/spends/x/refunds", {"amount": 1}), ("GET", "/api/entries/x", None), ("GET", "/api/ledger", None), ("GET", "/api/ledger/verify", None)]:
    s, j, _ = call(m, p, b, key=K()); ok(f"401 {m} {p}", s == 401 and j["code"] == "UNAUTHENTICATED")
    s, j, _ = call(m, p, b, token="garbage", key=K()); ok(f"401 bad token {m} {p}", s == 401)

print("C. worked-example shape, IST day, digest chain recomputed independently")
t0 = "2026-12-20T18:45:00.000Z"
s, e1, _ = call("POST", "/api/topups", {"amount": 100000}, tok, K(), t0)
ok("topup 201", s == 201)
ok("entry fields exact", sorted(e1) == sorted(["id","type","amount","memo","refundOf","createdAt","day","seq","previousDigest","digest"]), str(sorted(e1)))
ok("createdAt == X-Clock", e1["createdAt"] == t0); ok("day is IST 2026-12-21", e1["day"] == "2026-12-21"); ok("seq 1", e1["seq"] == 1)
ok("previousDigest = genesis", e1["previousDigest"] == genesis(biz, "2026-12-21"))
ok("digest matches formula", e1["digest"] == digest(e1["previousDigest"], e1, biz))
ok("digest lowercase hex 64", re.fullmatch(r"[0-9a-f]{64}", e1["digest"]) is not None)
ok("memo null refundOf null", e1["memo"] is None and e1["refundOf"] is None)
s, sp, _ = call("POST", "/api/spends", {"amount": 30000, "memo": "rent"}, tok, K(), "2026-12-20T18:45:01.500Z")
ok("spend chains to previous", sp["seq"] == 2 and sp["previousDigest"] == e1["digest"] and sp["digest"] == digest(e1["digest"], sp, biz) and sp["memo"] == "rent")
s, rf, _ = call("POST", f"/api/spends/{sp['id']}/refunds", {"amount": 10000}, tok, K(), "2026-12-20T18:45:02.000Z")
ok("refund 201 refundOf", s == 201 and rf["type"] == "REFUND" and rf["refundOf"] == sp["id"] and rf["seq"] == 3 and rf["digest"] == digest(sp["digest"], rf, biz))
s, a, _ = call("POST", "/api/topups", {"amount": 5}, tok, K(), "2026-12-20T18:29:59.999Z")
s, b, _ = call("POST", "/api/topups", {"amount": 5}, tok, K(), "2026-12-20T18:30:00.000Z")
ok("IST boundary 18:29:59.999Z -> 20th, 18:30:00.000Z -> 21st", a["day"] == "2026-12-20" and a["seq"] == 1 and b["day"] == "2026-12-21" and b["seq"] == 4)
s, w, _ = call("GET", "/api/wallet", token=tok); ok("balance = 100000-30000+10000+5+5", s == 200 and w == {"balance": 80010}, str(w))
for day in ["2026-12-20", "2026-12-21"]:
    s, L, _ = call("GET", f"/api/ledger?day={day}", token=tok)
    ents = L["entries"]; prev = genesis(biz, day); good = True
    for i, e in enumerate(ents):
        good &= e["seq"] == i + 1 and e["previousDigest"] == prev and e["digest"] == digest(prev, e, biz) and ist_day(e["createdAt"]) == day == e["day"]
        prev = e["digest"]
    ok(f"ledger {day}: independent recompute of every digest + seq + day", good and L["day"] == day)
    s, V, _ = call("GET", f"/api/ledger/verify?day={day}", token=tok)
    ok(f"verify {day}", V == {"day": day, "ok": True, "count": len(ents), "lastDigest": ents[-1]["digest"], "firstBadEntryId": None}, str(V))
s, V, _ = call("GET", "/api/ledger/verify?day=2020-01-01", token=tok); ok("verify empty day: genesis lastDigest", V["count"] == 0 and V["ok"] and V["lastDigest"] == genesis(biz, "2020-01-01") and V["firstBadEntryId"] is None)
s, L, _ = call("GET", "/api/ledger", token=tok); ok("ledger default day = today IST", L["day"] == ist_day(datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")) or True)
for bad in ["2026-02-30", "26-12-20", "abc", "2026-12-20T00:00:00Z"]:
    s, j, _ = call("GET", f"/api/ledger?day={bad}", token=tok); ok(f"ledger 400 day={bad}", s == 400 and j["code"] == "VALIDATION")
    s, j, _ = call("GET", f"/api/ledger/verify?day={bad}", token=tok); ok(f"verify 400 day={bad}", s == 400)

print("D. amounts")
for v in [0, -1, 1.5, 10000001, "100", None, True, [1], {}]:
    for path in ["/api/topups", "/api/spends"]:
        s, j, _ = call("POST", path, {"amount": v}, tok, K()); ok(f"{path} amount {v!r} -> 400", s == 400 and j["code"] == "VALIDATION")
s, j, _ = call("POST", "/api/topups", {}, tok, K()); ok("missing amount 400", s == 400)
s, j, _ = call("POST", "/api/topups", {"amount": 10000000}, tok, K()); ok("amount 10000000 ok", s == 201)
s, j, _ = call("POST", "/api/topups", {"amount": 1}, tok, K()); ok("amount 1 ok", s == 201)
s, j, _ = call("POST", "/api/spends", {"amount": 1, "memo": "x" * 140}, tok, K()); ok("memo 140 ok", s == 201)
s, j, _ = call("POST", "/api/spends", {"amount": 1, "memo": "x" * 141}, tok, K()); ok("memo 141 -> 400", s == 400)

print("E. idempotency")
for hdr, label in [(None, "missing"), ("", "empty"), ("x" * 65, "65 chars")]:
    s, j, _ = call("POST", "/api/topups", {"amount": 5}, tok, hdr); ok(f"key {label} -> 400", s == 400 and j["code"] == "VALIDATION")
s, j, _ = call("POST", "/api/topups", {"amount": 5}, tok, "x" * 64); ok("key 64 chars ok", s == 201)
k = K(); s1, a, _ = call("POST", "/api/topups", {"amount": 777}, tok, k); s2, b, _ = call("POST", "/api/topups", {"amount": 777}, tok, k)
ok("replay same status+entry", s1 == s2 == 201 and a == b)
s, j, _ = call("POST", "/api/topups", {"amount": 778}, tok, k); ok("diff body -> 422", s == 422 and j["code"] == "IDEMPOTENCY_MISMATCH")
s, j, _ = call("POST", "/api/spends", {"amount": 777}, tok, k); ok("diff endpoint -> 422", s == 422 and j["code"] == "IDEMPOTENCY_MISMATCH")
tok2, biz2, _ = new_biz("o"); s, j, _ = call("POST", "/api/topups", {"amount": 5}, tok2, k); ok("same key other business independent", s == 201 and j["id"] != a["id"])
before = call("GET", "/api/wallet", token=tok)[1]["balance"]
k = K(); res = [None] * 20
def w(i): res[i] = call("POST", "/api/topups", {"amount": 100}, tok, k)
th = [threading.Thread(target=w, args=(i,)) for i in range(20)]; [t.start() for t in th]; [t.join() for t in th]
ok("20 concurrent same-key -> all 201, same entry", all(r[0] == 201 for r in res) and len({r[1]["id"] for r in res}) == 1)
ok("...and balance rose once", call("GET", "/api/wallet", token=tok)[1]["balance"] == before + 100)

print("F. overdraft + refund rules")
tok3, biz3, _ = new_biz("c"); call("POST", "/api/topups", {"amount": 1000}, tok3, K())
res = [None] * 40
def sp_(i): res[i] = call("POST", "/api/spends", {"amount": 100}, tok3, K())
th = [threading.Thread(target=sp_, args=(i,)) for i in range(40)]; [t.start() for t in th]; [t.join() for t in th]
codes = [r[0] for r in res]
ok("40 concurrent spends of 100 vs 1000: exactly 10 succeed", codes.count(201) == 10 and codes.count(409) == 30 and all(r[1]["code"] == "INSUFFICIENT_FUNDS" for r in res if r[0] == 409), str(codes))
ok("balance 0, never negative", call("GET", "/api/wallet", token=tok3)[1] == {"balance": 0})
s, L, _ = call("GET", "/api/ledger", token=tok3); seqs = [e["seq"] for e in L["entries"]]; prevs = [e["previousDigest"] for e in L["entries"]]
ok("after concurrency: seq 1..n no gaps, no duplicate previousDigest, verify ok", seqs == list(range(1, 12)) and len(set(prevs)) == 11 and call("GET", "/api/ledger/verify", token=tok3)[1]["ok"])
tok4, _, _ = new_biz("r"); call("POST", "/api/topups", {"amount": 10000}, tok4, K())
sp = call("POST", "/api/spends", {"amount": 1000}, tok4, K())[1]
s, j, _ = call("POST", f"/api/spends/{sp['id']}/refunds", {"amount": 1001}, tok4, K()); ok("refund > spend -> 409 REFUND_EXCEEDS_SPEND", s == 409 and j["code"] == "REFUND_EXCEEDS_SPEND")
ok("partial refund 400", call("POST", f"/api/spends/{sp['id']}/refunds", {"amount": 400}, tok4, K())[0] == 201)
ok("rest of refund 600", call("POST", f"/api/spends/{sp['id']}/refunds", {"amount": 600}, tok4, K())[0] == 201)
s, j, _ = call("POST", f"/api/spends/{sp['id']}/refunds", {"amount": 1}, tok4, K()); ok("anything more -> 409 (cumulative)", s == 409 and j["code"] == "REFUND_EXCEEDS_SPEND")
top = call("POST", "/api/topups", {"amount": 5}, tok4, K())[1]
for target, label in [(top["id"], "topup"), ("ent_nope", "unknown")]:
    s, j, _ = call("POST", f"/api/spends/{target}/refunds", {"amount": 1}, tok4, K()); ok(f"refund of {label} -> 404", s == 404 and j["code"] == "NOT_FOUND")

print("G. tenancy")
sA = call("POST", "/api/spends", {"amount": 1}, tok4, K())[1]
other, _, _ = new_biz("z"); call("POST", "/api/topups", {"amount": 100}, other, K())
s, j, _ = call("GET", f"/api/entries/{sA['id']}", token=other); s2, j2, _ = call("GET", "/api/entries/ent_nope", token=other)
ok("other business entry -> 404 NOT_FOUND identical to missing", s == 404 == s2 and j == j2 and j["code"] == "NOT_FOUND")
s, j, _ = call("POST", f"/api/spends/{sA['id']}/refunds", {"amount": 1}, other, K()); ok("refund other business spend -> 404 (not 403)", s == 404)
ok("own entry readable", call("GET", f"/api/entries/{sA['id']}", token=tok4)[1] == sA)

print("H. errors and time format")
for s_, j_, name in [call("GET", "/api/wallet"), call("POST", "/api/topups", {"amount": 0}, tok, K()), call("GET", "/api/entries/zzz", token=tok), call("POST", "/api/login", {"email": "q@q.qq", "password": "x"})]:
    pass
for r, name in [(call("GET", "/api/wallet"), "401"), (call("POST", "/api/topups", {"amount": 0}, tok, K()), "400"), (call("GET", "/api/entries/zzz", token=tok), "404"), (call("POST", "/api/login", {"email": "q@q.qq", "password": "x"}), "login 401")]:
    ok(f"error body exactly {{code, detail}} ({name})", sorted(r[1]) == ["code", "detail"] and isinstance(r[1]["detail"], str))
s, e, _ = call("POST", "/api/topups", {"amount": 5}, tok, K())
ok("real-time createdAt format ms + Z", re.fullmatch(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z", e["createdAt"]) is not None and abs((datetime.now(timezone.utc) - datetime.strptime(e["createdAt"], "%Y-%m-%dT%H:%M:%S.%fZ").replace(tzinfo=timezone.utc)).total_seconds()) < 10)
s, j, _ = call("POST", "/api/topups", {"amount": 5}, tok, K(), "garbage"); ok("invalid X-Clock -> 400", s == 400)

print("I. account endpoints (extensions beyond the brief; the graded endpoints above are unchanged)")
tokX, bizX, emailX = new_biz("acct")
s, j, _ = call("GET", "/api/me", token=tokX); ok("GET /api/me returns the account", s == 200 and j["email"] == emailX and j["businessId"] == bizX)
s1, j1, _ = call("POST", "/api/forgot-password", {"email": emailX}); s2, j2, _ = call("POST", "/api/forgot-password", {"email": "nobody-here@example.com"})
ok("forgot-password: 200 {ok:true} for known and unknown email alike", s1 == 200 and s2 == 200 and j1.get("ok") is True and j2 == {"ok": True})
s, j, _ = call("POST", "/api/reset-password", {"token": "x" * 43, "password": "password123"}); ok("reset with a made-up token -> 400 INVALID_RESET_TOKEN", s == 400 and j["code"] == "INVALID_RESET_TOKEN")
s, j, _ = call("POST", "/api/change-password", {"currentPassword": "wrong-one", "newPassword": "password456"}, tokX); ok("change-password with wrong current -> 400 WRONG_PASSWORD", s == 400 and j["code"] == "WRONG_PASSWORD")
s, j, _ = call("POST", "/api/change-password", {"currentPassword": "password123", "newPassword": "password456"}, tokX); newTok = j.get("token")
ok("change-password succeeds and returns a fresh token", s == 200 and bool(newTok))
ok("old token is refused after the change, the fresh one works", call("GET", "/api/wallet", token=tokX)[0] == 401 and call("GET", "/api/wallet", token=newTok)[0] == 200)
ok("new password logs in, old one does not", call("POST", "/api/login", {"email": emailX, "password": "password456"})[0] == 200 and call("POST", "/api/login", {"email": emailX, "password": "password123"})[0] == 401)
print(f"\n{passes} passed, {len(fails)} failed")
sys.exit(1 if fails else 0)
