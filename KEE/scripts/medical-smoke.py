"""Run on an enabled test KB with one ready synthetic document. No dependencies."""
import json
import os
import uuid
from urllib import request, error, parse

root = os.environ.get("KEE_URL", "http://localhost:5173").rstrip("/")
base = root + "/api/v1/kbs/" + str(uuid.UUID(os.environ["KB_ID"])) + "/medical"
author, expert, admin = [os.environ[k] for k in ("AUTHOR_JWT", "EXPERT_JWT", "ADMIN_JWT")]


def call(token, path="", data=None, expect=200):
    req = request.Request(base + path, None if data is None else json.dumps(data).encode(),
                          {"Authorization": "Bearer " + token, "Content-Type": "application/json"})
    try:
        with request.urlopen(req, timeout=15) as response:
            assert response.status == expect, (path, response.status, expect)
            return json.load(response)
    except error.HTTPError as exc:
        if exc.code != expect:
            raise RuntimeError((path, exc.code, exc.read()[:300])) from exc


users = [call(t) for t in (author, expert, admin)]
assert len({u["actor"] for u in users}) == 3
assert all(u["enabled"] and u["edit"] for u in users) and users[-1]["admin"]
alias = "DEMO-" + uuid.uuid4().hex
unit = dict(document=os.environ["DOC_ID"], kind="term", title=alias+"-standard", content="Synthetic only",
            publisher="Demo", locator="p.1", version="v1", starts="2020-01-01", ends=None,
            department="不限", population="不限", disease="不限", authority="院内规范",
            scheme="Demo", grade="A", strength="", system="Demo", code=alias+"-01", aliases=[alias])
call(author, "/units", {**unit, "ends":"2019-01-01"}, 422)
call(author, "/units", {**unit, "document":str(uuid.uuid4())}, 422)
item = call(author, "/units", unit)["id"]


def decide(token, action, expect=200):
    return call(token, "/decision", dict(id=item, action=action, note="smoke"), expect)


def check(visible):
    rows = call(author, "/units?" + parse.urlencode(dict(q=alias, grade="A", scheme="Demo")))["items"]
    assert [row["id"] for row in rows] == ([item] if visible else [])
    assert not call(author, "/units?q="+alias+"&grade=B")["items"]
    assert call(author, "/normalize?q="+alias.lower())["status"] == ("matched" if visible else "unmapped")


check(False)
decide(author, "review", 409)
decide(admin, "publish", 409)
decide(expert, "review")
check(False)
decide(expert, "publish", 409)
decide(admin, "publish")
decide(admin, "publish", 409)
check(True)
decide(admin, "withdraw")
check(False)
print("Medical V1 smoke passed. Withdrawn test record:", item)
