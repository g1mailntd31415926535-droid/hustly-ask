import copy
import json
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient

from app.common import HACK
from app.index import Book
from app.main import BASE, create_app
from app.provider import Provider
from app.qa import decide

RAW = json.loads((BASE / "data/public.json").read_text(encoding="utf8"))
API = "/api/v1"
# All legacy tests run inside one demo session (reset is session-scoped, P0-3).
S = {"X-Demo-Session": "legacy-suite-0001"}
A = {"X-Demo-User": "participant_a", **S}
B = {"X-Demo-User": "participant_b", **S}
ORG = {"X-Demo-User": "organizer", **S}


@pytest.fixture(scope="module")
def server(tmp_path_factory):
    import os

    os.environ["LLM_PROVIDER"] = "local"
    os.environ["EMBEDDING_MODEL"] = ""
    app = create_app(
        "sqlite:///" + str(tmp_path_factory.mktemp("data") / "test.db"), True
    )
    with TestClient(app) as c:
        yield c


@pytest.fixture()
def c(server):
    assert server.post(API + "/demo/reset", headers=ORG).status_code == 200
    return server


def post(c, path, data, h=A):
    r = c.post(API + path, json=data, headers=h)
    assert r.status_code == 200, r.text
    return r.json()


def chat(c, q, h=A, cid=HACK, conv=None):
    return post(
        c, "/chat", dict(competition_id=cid, conversation_id=conv, message=q), h
    )


def report(c, r, h=A):
    return post(c, "/issues", {"message_id": r["message_id"]}, h)


def get(c, path, h=A):
    r = c.get(API + path, headers=h)
    assert r.status_code == 200, r.text
    return r.json()


def resolve(c, id, src=[]):
    return post(
        c,
        "/issues/" + id + "/resolve",
        dict(
            official_answer="BTC xác nhận hạn nộp 21:00 ngày 19/12/2026.",
            source_ids=src,
        ),
        ORG,
    )


def test_seed(c):
    data = get(c, "/competitions?page_size=250")
    assert data["total"] == 204 and sum(len(e["rounds"]) for e in data["items"]) == 895
    assert sum(r["method"] == "external_form" for r in RAW) == 201
    assert len(RAW[0]["pages"]) == 12
    assert get(c, "/competitions?q=HACK%40HUSTLY")["items"][0]["id"] == HACK
    assert get(c, "/competitions/" + HACK)["participant_count"] == 159
    assert get(c, "/health") == {"status": "ok", "overlays": [HACK]}


@pytest.mark.parametrize(
    "q,expect",
    [
        ("ai tổ chức", "hustly.space"),
        ("team cần mấy người", "2–3"),
        ("Hạn đăng ký lúc nào", "13/12/2026"),
        ("Nộp link qua đâu?", "Google Drive"),
        ("Có bắt buộc phải code không?", "Không bắt buộc"),
        ("Video demo bao nhiêu phút?", "180 giây"),
        ("Repo có bắt buộc không", "không bắt buộc"),
        ("Tiêu chí chấm điểm?", "25%"),
        ("When is demo day?", "15:00"),
        ("Có mấy vòng", "3 vòng"),
        ("Gặp mặt trực tiếp hay từ xa", "Discord"),
        ("Khi nào công bố Top 8", "12:00"),
        ("Ai được tham gia?", "Sinh viên"),
        ("How many people per group?", "2–3"),
        ("hạn ghép đội", "13/12"),
    ],
)
def test_facts(c, q, expect):
    r = chat(c, q)
    assert r["type"] == "answered" and expect in r["answer"] and r["sources"], r[
        "answer"
    ]


def test_deadline(c):
    # Current state (Booklet Final + IMPORTANT DATES 17/12): 21:00, history kept.
    r = chat(c, "Hạn nộp bài là mấy giờ?")
    assert r["type"] == "answered" and r["issue"] is None and r["basis"] == "official_notice"
    assert "21:00" in r["answer"] and "23:59" not in r["answer"] and " 09/12" not in r["answer"]
    assert r["history"][0]["previous_value"].startswith("23:59")
    assert {"update", "settings"} <= {s["type"] for s in r["sources"]}
    assert not get(c, "/issues", ORG)


def test_deadline_historical_fixture():
    # Labeled historical fixture: only the 16/12 booklet (no Final overlay). Moved here
    # from test_deadline, which used to treat this conflict as the current state.
    k, item = decide(Book(copy.deepcopy(RAW[0])), "Hạn nộp bài là mấy giờ?", None, Provider())
    assert item[0] == "conflict" and all(v in item[1] for v in ["21:00", "23:59"])
    assert {6, 10} <= {s["page"] for s in item[2]}


def test_format(c):
    r = chat(c, "Em phải nộp những gì?")
    assert (
        r["type"] == "conflict"
        and "Pitch deck" in r["answer"]
        and "Memo" in r["answer"]
    )


def test_unknown(c):
    r = chat(c, "Diễn giả là ai?")
    assert r["type"] == "insufficient_information" and not r["sources"]
    assert (
        chat(c, "Mua vé đi Đà Lạt như thế nào?")["type"] == "insufficient_information"
    )


def test_e2e(c):
    a = chat(c, "Deadline là 21h hay 23h59?")
    first = report(c, a)
    path = "/issues/" + first["id"]
    assert first["message_count"] == 1 and first["unique_user_count"] == 1
    assert report(c, a)["message_count"] == 1
    b = chat(c, "22h nộp bài có còn được không?", B)
    assert b["type"] == "pending_verification" and b["issue"]["id"] == first["id"]
    x = post(c, path + "/follow", {}, B)
    assert x["unique_user_count"] == x["follower_count"] == x["message_count"] == 2
    assert post(c, path + "/follow", {}, B)["message_count"] == 2
    y = report(c, chat(c, "Sao booklet với web ghi giờ khác nhau?"))
    assert y["unique_user_count"] == 2 and y["message_count"] == 3
    assert (
        y["related_questions"] == []
        and len(get(c, path, ORG)["related_questions"]) == 3
    )
    assert len(get(c, "/issues", ORG)) == 1
    assert (
        c.patch(
            API + path + "/status", headers=ORG, json={"status": "under_review"}
        ).json()["status"]
        == "under_review"
    )
    assert (
        "đang kiểm tra"
        in chat(c, "Thời gian đóng cổng chính xác là lúc nào?")["answer"]
    )
    src = [s["id"] for s in first["sources"] if s["type"] == "settings"]
    result = resolve(c, first["id"], src)
    assert result["status"] == "resolved"
    assert resolve(c, first["id"], src)["status"] == "resolved"
    for h, m in [(A, a), (B, b)]:
        notes = get(c, "/notifications", h)
        assert len(notes) == 1 and not notes[0]["is_read"]
        assert c.patch(
            API + "/notifications/" + notes[0]["id"] + "/read", headers=h
        ).json()["is_read"]
        assert (
            get(c, "/conversations/" + m["conversation_id"], h)[-1]["response"]["type"]
            == "verified"
        )
    r = chat(c, "When is the submission deadline?", B)
    assert r["type"] == "verified" and r["sources"][0]["type"] == "official_answer"
    assert r["answer"] == result["official_answer"]
    assert chat(c, "Hạn đăng ký?")["type"] == "answered"
    assert chat(c, "Hạn nộp bài?", cid=RAW[1]["item"]["id"])["type"] != "verified"


def test_followup(c):
    r = chat(c, "HACK@HUSTLY có phải code không?", cid=None)
    assert r["competition_id"] == HACK
    t = chat(c, "Thế còn deadline?", cid=None, conv=r["conversation_id"])
    assert t["type"] == "answered" and "21:00" in t["answer"]
    assert t["conversation_id"] == r["conversation_id"]
    assert len(get(c, "/conversations/" + t["conversation_id"])) == 4


def test_discovery(c):
    r = chat(c, "Có hackathon nào dành cho sinh viên ở Hà Nội?", cid=None)
    assert r["sources"] and all(
        "Hà Nội" in s["excerpt"] and "UniversityStudent" in s["excerpt"]
        for s in r["sources"]
    )


def test_privacy(c):
    r = chat(c, "Ai là diễn giả? Email example@site.example, 0912345678")
    assert (
        c.get(API + "/conversations/" + r["conversation_id"], headers=B).status_code
        == 404
    )
    issue = report(c, r)
    path = "/issues/" + issue["id"]
    assert "0912345678" not in str(get(c, path, ORG)) and "example@" not in str(
        get(c, path, ORG)
    )
    assert c.get(API + path, headers=B).status_code == 403
    assert (
        c.post(
            API + path + "/resolve", headers=A, json={"official_answer": "x"}
        ).status_code
        == 403
    )
    assert (
        c.post(
            API + path + "/resolve",
            headers=ORG,
            json={"official_answer": "ok", "source_ids": ["bad"]},
        ).status_code
        == 422
    )
    # Reset is session-scoped (P0-3): any role may reset its own session, never legacy.
    assert c.post(API + "/demo/reset", headers={"X-Demo-User": "participant_b"}).status_code == 400
    assert c.get(API + "/notifications").status_code == 401


def test_separate(c):
    rows = [
        report(c, chat(c, q))
        for q in [
            "Hạn đăng ký",
            "hạn nộp bài",
            "hạn ghép đội",
            "nộp những gì",
            "video dài tối đa bao lâu",
        ]
    ]
    assert len({x["id"] for x in rows}) == 5


def test_reject(c):
    m = chat(c, "Ai là diễn giả?")
    r = report(c, m)
    status = post(
        c, "/issues/" + r["id"] + "/reject", dict(reason="Chưa có lịch diễn giả."), ORG
    )
    assert status["status"] == "rejected"
    assert (
        get(c, "/conversations/" + m["conversation_id"])[-1]["response"]["issue"][
            "status"
        ]
        == "rejected"
    )
    assert chat(c, "ai là diễn giả")["type"] == "insufficient_information"


def test_reset(c):
    report(c, chat(c, "deadline"))
    post(c, "/demo/reset", {}, ORG)
    assert (
        not get(c, "/issues", ORG)
        and not get(c, "/conversations")
        and get(c, "/competitions")["total"] == 204
    )


def test_concurrent(c):
    m = chat(c, "deadline")
    with ThreadPoolExecutor(max_workers=4) as pool:
        ids = [r["id"] for r in pool.map(lambda _: report(c, m), range(6))]
    assert len(set(ids)) == 1 and get(c, "/issues", ORG)[0]["message_count"] == 1


def test_new_document(c):
    raw = copy.deepcopy(RAW[0])
    raw["pages"].append(dict(page=1, title="Bổ sung", text="Video tối đa 2 phút."))
    k, item = decide(Book(raw), "thời lượng video", None, Provider())
    assert item[0] == "conflict" and "120" in item[1]


def test_new_deadline():
    raw = copy.deepcopy(RAW[1])
    raw["pages"] = [
        dict(page=1, title="A", text="Hạn nộp bài 18:30 ngày 17/04/2027."),
        dict(page=2, title="B", text="Hạn nộp bài 23:00 ngày 17/04/2027."),
    ]
    k, item = decide(Book(raw), "deadline", None, Provider())
    assert item[0] == "conflict" and "18:30" in item[1] and "23:00" in item[1]


def test_revalidation(c):
    r = report(c, chat(c, "deadline"))
    resolve(c, r["id"])
    new = copy.deepcopy(RAW[0])
    new["pages"].append(dict(page=12, text="Hạn nộp bài 18:00 ngày 19/12/2026."))
    old = c.app.state.catalog[HACK]
    try:
        c.app.state.catalog[HACK] = Book(new)
        t = chat(c, "deadline")
        assert t["type"] == "conflict" and "18:00" in t["answer"]
        assert report(c, t)["id"] != r["id"]
    finally:
        c.app.state.catalog[HACK] = old


def test_non_demo(tmp_path, monkeypatch):
    for t, n in [("PARTICIPANT_A", "a"), ("PARTICIPANT_B", "b"), ("ORGANIZER", "o")]:
        monkeypatch.setenv(t + "_TOKEN", n * 32)
    with TestClient(
        create_app("sqlite:///" + str(tmp_path / "safe.db"), False, RAW[:1])
    ) as client:
        assert client.get(API + "/issues", headers=ORG).status_code == 401
        headers = {"Authorization": "Bearer " + "o" * 32}
        assert client.get(API + "/issues", headers=headers).status_code == 200
        assert client.post(API + "/demo/reset", headers=headers).status_code == 403


def test_model_unavailable(monkeypatch):
    import httpx

    monkeypatch.setenv("LLM_PROVIDER", "gemini")
    monkeypatch.setenv("LLM_API_KEY", "test")
    monkeypatch.setenv("LLM_MODEL", "placeholder")

    def no_network(*a, **kw):
        raise httpx.ConnectTimeout("test")

    monkeypatch.setattr(httpx, "post", no_network)
    assert Provider().route("question", {}, None) is None


def test_cors_validation(c):
    assert (
        c.post(API + "/chat", headers=A, json={"message": " "}).json()["error"]["code"]
        == "validation"
    )
    r = c.options(
        API + "/chat",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "x-demo-user,content-type",
        },
    )
    assert r.status_code == 200


@pytest.mark.parametrize(
    "q,expected",
    [
        ("Tại sao hạn đăng ký trên website và booklet khác nhau?", "registration"),
        ("What is the deadline for signing up?", "registration"),
        ("Khi nào nộp bài?", "due"),
        ("Cần nộp file gì?", "format"),
        ("thời điểm cuối cùng để gửi sản phẩm", "due"),
    ],
)
def test_intents(c, q, expected):
    k, _ = decide(c.app.state.catalog[HACK], q, None, c.app.state.provider)
    assert k.split(":")[0] == expected


def test_contextual_status(c):
    m = chat(c, "deadline")
    first = report(c, m)
    r = chat(c, "BTC đã xác nhận chưa?", conv=m["conversation_id"])
    assert r["issue"]["id"] == first["id"] and r["type"] == "pending_verification"


def test_api_no_leaking(c):
    m = chat(c, "Ai là diễn giả?")
    r = report(c, m)
    resolve(c, r["id"])
    n = get(c, "/notifications")[0]
    assert (
        c.patch(API + "/notifications/" + n["id"] + "/read", headers=B).status_code
        == 404
    )
    assert not get(c, "/notifications", B)


def test_llm_strict_evidence(monkeypatch):
    p = Provider()
    monkeypatch.setattr(
        p, "json", lambda *args: {"index": 0, "quote": "Some invented answer."}
    )
    assert p.extract("test", ["Only one fact."]) is None
    monkeypatch.setattr(
        p, "json", lambda *args: {"index": 0, "quote": "Only one fact."}
    )
    assert p.extract("test", ["Only one fact."]) == (0, "Only one fact.")


def test_no_false_claim_after_reporting(c):
    # Uses the still-open required-files conflict (the deadline is no longer disputed).
    m = chat(c, "Em phải nộp những gì?")
    assert "Chưa có yêu cầu" in m["answer"]
    assert "pitch deck" in m["answer"].lower()
    report(c, m)
    msg = get(c, "/conversations/" + m["conversation_id"])[-1]
    assert "Chưa có yêu cầu" not in msg["content"]
    assert "Đã chuyển BTC" in msg["content"]


@pytest.mark.parametrize(
    "q,expect_type,expect_substr",
    [
        ("Giám khảo chấm điểm theo tiêu chí nào?", "answered", "25%"),
        ("Không biết lập trình dùng Figma có thi được không?", "answered", "Không bắt buộc"),
        ("Thi cá nhân một mình có được không?", "answered", "2–3"),
        ("Tham gia có được cấp giấy chứng nhận không?", "answered", "Certificate"),
        ("Còn kịp nộp sản phẩm trước nửa đêm không?", "answered", "không kịp"),
        ("Hồ sơ bài thi gồm những mục nào?", "conflict", "Memo"),
        ("Bản quyền sản phẩm thuộc về ai?", "answered", "thuộc về đội"),
    ],
)
def test_improved_vietnamese_nlu(c, q, expect_type, expect_substr):
    r = chat(c, q)
    assert r["type"] == expect_type, r
    assert expect_substr in r["answer"], r["answer"]
    assert "hustlytest" not in r["answer"].lower()


def test_contextual_followup_clarification(c):
    first = chat(c, "Hạn nộp bài là khi nào?")
    assert first["type"] == "answered"
    follow = chat(c, "Vậy nên theo mốc nào?", conv=first["conversation_id"])
    assert follow["type"] == "answered" and "21:00" in follow["answer"]
    assert "23:59" not in follow["answer"]


def test_semantic_clustering_unclassified_questions(c):
    m1 = chat(c, "BTC có tài trợ API credit cho đội thi không?")
    assert m1["type"] == "insufficient_information"
    issue = report(c, m1)
    # Paraphrased question from Participant B clusters onto the same open issue
    m2 = chat(c, "BTC có hỗ trợ API credit để đội thi chạy AI không?", B)
    assert m2["type"] == "pending_verification" and m2["issue"]["id"] == issue["id"]
    joined = post(c, "/issues/" + issue["id"] + "/follow", {}, B)
    assert joined["unique_user_count"] == 2 and joined["message_count"] == 2
    # Completely unrelated question stays independent
    unrelated = chat(c, "Có hỗ trợ vé máy bay từ Đà Nẵng ra Hà Nội không?", B)
    assert unrelated["type"] == "insufficient_information" and unrelated["issue"] is None


def test_gemini_provider_configuration_and_fence_parsing(monkeypatch):
    monkeypatch.setenv("LLM_PROVIDER", "gemini")
    monkeypatch.delenv("LLM_API_KEY", raising=False)
    monkeypatch.setenv("GEMINI_API_KEY", "test-server-only-key")
    monkeypatch.delenv("LLM_MODEL", raising=False)
    p = Provider()
    assert p.active is True
    assert p.model == "gemini-2.5-flash"

    import httpx

    class DummyResp:
        def raise_for_status(self):
            return self

        def json(self):
            return {
                "candidates": [
                    {
                        "content": {
                            "parts": [{"text": '```json\n{"intent":"rubric"}\n```'}]
                        }
                    }
                ]
            }

    captured = {}

    def fake_post(url, headers=None, json=None, timeout=None):
        captured["url"] = url
        captured["headers"] = headers
        return DummyResp()

    monkeypatch.setattr(httpx, "post", fake_post)
    assert p.route("Cách tính điểm?", {"rubric": "Tiêu chí"}, None) == "rubric"
    assert "gemini-2.5-flash:generateContent" in captured["url"]
    assert captured["headers"]["x-goog-api-key"] == "test-server-only-key"


def test_openai_compatible_custom_base_url_and_fallback(monkeypatch):
    monkeypatch.setenv("LLM_PROVIDER", "openai")
    monkeypatch.setenv("LLM_BASE_URL", "https://custom-hub.example/v1/")
    monkeypatch.setenv("LLM_API_KEY", "test-custom-key")
    monkeypatch.setenv("LLM_MODEL", "custom-flash")
    p = Provider()
    assert p.active is True
    assert p.base_url == "https://custom-hub.example/v1"

    import httpx

    calls = []

    class Resp400:
        status_code = 400

    class Resp200:
        status_code = 200

        def raise_for_status(self):
            return self

        def json(self):
            return {
                "choices": [{"message": {"content": '{"same": true}'}}]
            }

    def fake_post(url, headers=None, json=None, timeout=None):
        calls.append((url, "response_format" in json))
        return Resp400() if len(calls) == 1 else Resp200()

    monkeypatch.setattr(httpx, "post", fake_post)
    assert p.same_question("cloud credit?", "API credit?") is True
    assert calls == [
        ("https://custom-hub.example/v1/chat/completions", True),
        ("https://custom-hub.example/v1/chat/completions", False),
    ]


