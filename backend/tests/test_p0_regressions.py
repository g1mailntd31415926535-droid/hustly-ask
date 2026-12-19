"""Acceptance tests 01–13 (master prompt). Every test uses its own temporary DB,
explicit demo sessions and an injected clock. No real LLM is ever called: tests that
exercise an "active" provider replace its transport with a MOCK and say so."""

import copy
import json
import re
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime

import pytest
from fastapi.testclient import TestClient

from app.common import HACK, TZ
from app.index import Book, load_overlays
from app.main import BASE, create_app
from app.provider import Provider
from app.qa import decide

RAW = json.loads((BASE / "data/public.json").read_text(encoding="utf8"))
API = "/api/v1"
BUILD = "7ec13f47-a0d2-4424-a86a-3ee3a235aaa1"
BEFORE = datetime(2026, 12, 19, 19, 0, tzinfo=TZ)  # 2 hours before the 21:00 deadline
AFTER = datetime(2026, 12, 19, 21, 30, tzinfo=TZ)  # 30 minutes after the deadline

Q_B = "Em phải nộp những gì?"
Q_A = "Vòng Build Phase cần nộp pitch deck hay chỉ cần Founder Memo và video?"
Q_EDIT = "Có được nộp lại hồ sơ để sửa link Drive sau khi đã nộp lần đầu không?"
Q_SLIDE = "Pitch deck nên có bao nhiêu slide và nếu vượt số slide quy định có bị trừ điểm không?"
DECISION = "Bộ hồ sơ Build Phase gồm thư mục Google Drive có đúng 2 file: Founder memo và video demo. Không cần nộp pitch deck."


class Demo:
    """One demo session (X-Demo-Session) with the three demo roles."""

    def __init__(self, client, sid):
        self.c = client
        self.sid = sid

    def h(self, user):
        return {"X-Demo-User": user, "X-Demo-Session": self.sid}

    def req(self, method, path, user="participant_a", body=None, ok=200):
        r = self.c.request(method, API + path, json=body, headers=self.h(user))
        assert r.status_code == ok, r.text
        return r.json()

    def chat(self, q, user="participant_a", conv=None, cid=HACK):
        return self.req(
            "POST", "/chat", user, dict(competition_id=cid, conversation_id=conv, message=q)
        )

    def report(self, msg, user="participant_a"):
        return self.req("POST", "/issues", user, {"message_id": msg["message_id"]})

    def follow(self, issue_id, user):
        return self.req("POST", "/issues/" + issue_id + "/follow", user)

    def resolve(self, issue_id, text=DECISION, src=()):
        return self.req(
            "POST",
            "/issues/" + issue_id + "/resolve",
            "organizer",
            dict(official_answer=text, source_ids=list(src)),
        )

    def issues(self, user="organizer"):
        return self.req("GET", "/issues", user)


@pytest.fixture(scope="module")
def shared(tmp_path_factory):
    # One temporary DB per module; every test works in its own fresh demo sessions,
    # which also exercises session isolation.
    app = create_app("sqlite:///" + str(tmp_path_factory.mktemp("p0") / "p0.db"), True)
    with TestClient(app) as client:
        yield client


@pytest.fixture()
def app_client(shared):
    shared.app.state.clock = lambda: BEFORE
    return shared


@pytest.fixture()
def x(app_client):
    return Demo(app_client, "judge-x-" + uuid.uuid4().hex[:12])


@pytest.fixture()
def y(app_client):
    return Demo(app_client, "judge-y-" + uuid.uuid4().hex[:12])


def no_official(r):
    return not any(s["type"] == "official_answer" for s in r["sources"])


def baseline_flow(s):
    """Baseline 1: B asks + reports, A asks a paraphrase + follows, BTC resolves."""
    b = s.chat(Q_B, "participant_b")
    assert b["type"] == "conflict", b
    issue = s.report(b, "participant_b")
    a = s.chat(Q_A, "participant_a")
    assert a["type"] == "pending_verification" and a["issue"]["id"] == issue["id"], a
    joined = s.follow(issue["id"], "participant_a")
    return a, b, joined


# 01 ----------------------------------------------------------------------------
@pytest.mark.parametrize(
    "q", ["Đội 4 người có được không?", "doi 4 nguoi co dc ko", "Team of 4 people allowed?"]
)
def test_01_four_member_team_invalid(x, q):
    r = x.chat(q)
    assert r["type"] == "answered" and r["sources"], r
    assert "2–3" in r["answer"] and re.search(r"(?i)không hợp lệ|not allowed", r["answer"]), r["answer"]
    assert r["basis"] == "source" and r["scope"] == "team.size"


# 02 ----------------------------------------------------------------------------
def test_02_speaker_without_source(x):
    r = x.chat("Diễn giả của cuộc thi là ai?")
    assert r["type"] == "insufficient_information" and not r["sources"]
    assert r["recommended_action"] and "BTC" in r["recommended_action"]
    assert r["basis"] == "none"


# 03 ----------------------------------------------------------------------------
def test_03_registration_vs_submission_deadline(x):
    r = x.chat("Hạn đăng ký và hạn nộp bài là khi nào?")
    assert "20:00 ngày 13/12/2026" in r["answer"] and "21:00 ngày 19/12/2026" in r["answer"], r
    assert "23:59" not in r["answer"] and r["type"] != "conflict"
    assert {p for p in ["due.registration", "due.submission"]} <= {
        p["scope"] for p in r["parts"]
    }


def test_03_submission_deadline_is_official_notice(x):
    r = x.chat("Hạn nộp bài là khi nào?")
    assert r["type"] == "answered" and r["basis"] == "official_notice", r
    assert "21:00 ngày 19/12/2026" in r["answer"] and "23:59" not in r["answer"]
    assert r["issue"] is None and r["verified_scope_label"] is None
    h = r["history"]
    assert h and h[0]["previous_value"].startswith("23:59") and h[0]["current_value"].startswith("21:00")
    assert "đã đính chính" in h[0]["note"]


@pytest.mark.parametrize("clock,word", [(AFTER, "đã quá hạn"), (BEFORE, "còn")])
def test_03_22h_too_late(app_client, x, clock, word):
    app_client.app.state.clock = lambda: clock
    r = x.chat("22h nộp có kịp không?")
    assert r["type"] == "answered" and r["scope"] == "due.submission", r
    a = r["answer"].lower()
    assert "không kịp" in a and "21:00" in a and word in a, r["answer"]
    assert "23:59" not in a


# 04 ----------------------------------------------------------------------------
def test_04_history_fixture_vs_final():
    """Historical fixture (only the 16/12 booklet, no Final overlay) shows the real
    conflict. Loading the Final overlay answers 21:00 and keeps history."""
    p = Provider()
    old = Book(copy.deepcopy(RAW[0]))
    k, item = decide(old, "Hạn nộp bài là khi nào?", None, p)
    assert item[0] == "conflict" and "23:59" in item[1] and "21:00" in item[1]
    final = Book(copy.deepcopy(RAW[0]), load_overlays(BASE / "data").get(HACK))
    k, item = decide(final, "Hạn nộp bài là khi nào?", None, p)
    assert item[0] == "answered" and "21:00" in item[1] and "23:59" not in item[1]
    assert final.history.get("due") and "23:59" in final.history["due"][0]["previous_value"]
    # Only the superseded field is dropped: the 16/12 pages are still evidence for other facts.
    assert any(f["source_id"] in old.evidence for f in final.values("format"))
    # The Final overlay never fakes a BTC verification inside Hustly Ask.
    assert all(s["type"] != "official_answer" for s in final.evidence.values())


def test_04_no_credentials_indexed():
    b = Book(copy.deepcopy(RAW[0]), load_overlays(BASE / "data").get(HACK))
    text = json.dumps([b.evidence, b.chunks, b.facts], ensure_ascii=False)
    assert "hustlytest" not in text.lower() and "MK:" not in text


# 05 ----------------------------------------------------------------------------
def test_05_one_issue_two_people(x):
    a, b, joined = baseline_flow(x)
    assert joined["unique_user_count"] == 2 and joined["message_count"] == 2
    assert joined["follower_count"] == 2 and joined["question_count"] == 2
    assert joined["viewer_has_joined"] and joined["viewer_is_following"]
    # B sees A's paraphrase as the same group; a reader who never sent is not counted.
    peek = x.chat("Cần nộp những gì?", "participant_b")
    assert peek["issue"]["viewer_has_joined"] and peek["issue"]["viewer_is_following"]
    assert x.issues("participant_a")[0]["id"] == joined["id"]
    # Repeating the same actions does not inflate counts.
    again = x.follow(joined["id"], "participant_a")
    assert again["message_count"] == 2 and again["follower_count"] == 2
    assert x.report(b, "participant_b")["message_count"] == 2
    assert len(x.issues()) == 1


# 06 ----------------------------------------------------------------------------
def test_06_waiting_state_and_organizer_view(x):
    baseline_flow(x)
    r = x.chat("Cần nộp những gì?", "participant_b")
    assert r["type"] == "pending_verification" and r["issue"]["follower_count"] == 2
    assert "Đã chuyển BTC" in r["answer"] or "đã gửi" in r["answer"].lower()
    issue = x.issues()[0]
    assert issue["scope"] == "submission.required_files"
    assert issue["decision_brief"] and "hồ sơ" in issue["decision_brief"].lower()
    blob = json.dumps(
        [issue["sources"], issue["decision_brief"], issue["suggested_answer"], issue["summary"]],
        ensure_ascii=False,
    )
    assert "23:59" not in blob and "21:00" not in blob, blob
    assert len(issue["related_questions"]) == 2


# 07 ----------------------------------------------------------------------------
def test_07_review_resolve_notify_reuse(x):
    a, b, joined = baseline_flow(x)
    path = "/issues/" + joined["id"]
    assert x.req("PATCH", path + "/status", "organizer", {"status": "under_review"})["status"] == "under_review"
    x.req("GET", path, "organizer")  # one poll
    res = x.resolve(joined["id"])
    assert res["status"] == "resolved"
    assert x.resolve(joined["id"])["status"] == "resolved"  # double click
    for user, m in [("participant_a", a), ("participant_b", b)]:
        notes = x.req("GET", "/notifications", user)
        assert len(notes) == 1 and notes[0]["conversation_id"] == m["conversation_id"]
        last = x.req("GET", "/conversations/" + m["conversation_id"], user)[-1]["response"]
        assert last["type"] == "verified"
    assert x.req("GET", "/notifications", "organizer") == []
    for q in ["What do I need to submit?", "Hồ sơ bài thi gồm những gì?"]:
        r = x.chat(q, "participant_b")
        assert r["type"] == "verified" and r["answer"] == DECISION, r
        assert r["verified_scope_label"] and r["basis"] == "btc_verified"
    corr = x.req("GET", "/competitions/" + HACK + "/corrections")
    assert len(corr) == 1 and corr[0]["round_name"] == "Build Phase"
    assert corr[0]["conclusion"] == DECISION and corr[0]["status"] == "current"
    assert "Em phải" not in json.dumps(corr, ensure_ascii=False)


# 08 ----------------------------------------------------------------------------
def test_08_edit_link_not_verified_by_file_list(x):
    baseline_flow(x)
    x.resolve(x.issues()[0]["id"])
    for conv in [None, x.chat(Q_B, "participant_a")["conversation_id"]]:
        r = x.chat(Q_EDIT, "participant_a", conv=conv)
        assert r["type"] != "verified" and r["verified_scope_label"] is None, r
        assert DECISION not in r["answer"] and no_official(r)
        assert r["scope"] == "submission.edit_after_submit"


# 09 ----------------------------------------------------------------------------
def test_09_slides_and_penalty_parts(x):
    baseline_flow(x)
    x.resolve(x.issues()[0]["id"])
    r = x.chat(Q_SLIDE, "participant_b")
    assert r["type"] != "verified" and no_official(r), r
    assert "10 slide" in r["answer"]
    assert r["unanswered_parts"] and any("trừ điểm" in p.lower() or "chế tài" in p.lower() for p in r["unanswered_parts"])
    assert DECISION not in r["answer"]
    # Reporting this message targets the missing penalty part, not the resolved file list.
    issue = x.report(r, "participant_b")
    assert issue["scope"].startswith("penalty") and issue["status"] == "pending"


# 10 ----------------------------------------------------------------------------
def test_10_only_deadline_resolved(x):
    m = x.chat("Hạn nộp bài là khi nào?")
    issue = x.report(m)
    x.resolve(issue["id"], "BTC xác nhận hạn nộp 21:00 ngày 19/12/2026.")
    assert x.chat("Deadline nộp bài là mấy giờ?", "participant_a")["type"] == "verified"
    for q in ["Nộp bài muộn có bị trừ điểm không?", "Sau 21h em sửa link được không?"]:
        r = x.chat(q, "participant_a")
        assert r["type"] != "verified" and no_official(r), (q, r)
        assert "BTC xác nhận hạn nộp" not in r["answer"]


# 11 ----------------------------------------------------------------------------
def test_11_context_followups(x):
    first = x.chat("Hạn nộp bài là khi nào?")
    conv = first["conversation_id"]
    r = x.chat("thế 22h còn kịp không?", conv=conv)
    assert r["scope"] == "due.submission" and "không kịp" in r["answer"].lower()
    r = x.chat("22h có sửa link được không?", conv=conv)
    assert r["scope"] == "submission.edit_after_submit" and r["type"] != "verified"


def test_11_reject_round_competition_role_source(app_client, x):
    a, b, joined = baseline_flow(x)
    x.req("POST", "/issues/" + joined["id"] + "/reject", "organizer", {"reason": "Cần đối chiếu thêm."})
    r = x.chat(Q_B, "participant_b")
    assert r["type"] != "verified"
    hist = x.req("GET", "/conversations/" + b["conversation_id"], "participant_b")[-1]["response"]
    assert hist["type"] != "verified" and hist["issue"]["status"] == "rejected"
    # Another competition never inherits HACK@HUSTLY conclusions.
    other = RAW[1]["item"]["id"]
    assert x.chat("Cần nộp những gì?", cid=other)["type"] != "verified"
    # Role isolation: B cannot open A's conversation.
    x.req("GET", "/conversations/" + a["conversation_id"], "participant_b", ok=404)
    # Multi-part question keeps every part.
    r = x.chat("Đội 4 người được không và có bắt buộc code không?")
    assert "2–3" in r["answer"] and "Không bắt buộc" in r["answer"]


def test_11_source_change_needs_recheck(app_client, x):
    a, b, joined = baseline_flow(x)
    x.resolve(joined["id"])
    cat = app_client.app.state.catalog
    old = cat[HACK]
    raw = copy.deepcopy(RAW[0])
    raw["pages"].append(dict(page=13, title="Phụ lục", text="WHAT TO SUBMIT Founder memo và video. Pitch deck tối đa 12 slide."))
    try:
        cat[HACK] = Book(raw, load_overlays(BASE / "data").get(HACK))
        r = x.chat(Q_B, "participant_b")
        assert r["type"] != "verified"
        corr = x.req("GET", "/competitions/" + HACK + "/corrections")
        assert corr and corr[0]["status"] == "needs_recheck"
    finally:
        cat[HACK] = old


# 12 ----------------------------------------------------------------------------
def test_12_sessions_isolated(app_client, x, y):
    baseline_flow(x)
    x.resolve(x.issues()[0]["id"])
    r = y.chat(Q_B, "participant_b")
    assert r["type"] == "conflict" and r["issue"] is None
    assert y.issues() == [] and y.req("GET", "/notifications", "participant_a") == []
    assert y.req("GET", "/competitions/" + HACK + "/corrections") == []
    y_conv = r["conversation_id"]
    x.req("POST", "/demo/reset", "organizer")
    assert x.issues() == [] and x.req("GET", "/conversations", "participant_b") == []
    assert y.req("GET", "/conversations/" + y_conv, "participant_b")
    # Legacy namespace (no header) does not see session data, and cannot be reset.
    legacy = {"X-Demo-User": "participant_b"}
    assert app_client.get(API + "/conversations", headers=legacy).json() == []
    r = app_client.post(API + "/demo/reset", headers={"X-Demo-User": "organizer"})
    assert r.status_code == 400 and r.json()["error"]["code"] == "session_required"
    bad = app_client.get(API + "/issues", headers={"X-Demo-User": "organizer", "X-Demo-Session": "x"})
    assert bad.status_code == 400 and bad.json()["error"]["code"] == "invalid_session"
    sid = app_client.post(API + "/demo/session").json()["session_id"]
    assert re.fullmatch(r"[A-Za-z0-9_-]{8,64}", sid) and sid not in (x.sid, y.sid)


def test_12_concurrent_reports(y):
    b = y.chat(Q_B, "participant_b")
    a = y.chat(Q_A, "participant_a")
    jobs = [(b, "participant_b")] * 4 + [(a, "participant_a")] * 4
    with ThreadPoolExecutor(max_workers=8) as pool:
        ids = list(pool.map(lambda j: y.report(*j)["id"], jobs))
    assert len(set(ids)) == 1
    issue = y.issues()[0]
    assert issue["unique_user_count"] == 2 and issue["message_count"] == 2 and issue["follower_count"] == 2


def test_12_cors_allows_session_header(app_client):
    r = app_client.options(
        API + "/chat",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "x-demo-user,x-demo-session,content-type",
        },
    )
    assert r.status_code == 200


# 13 ----------------------------------------------------------------------------
def test_13_provider_timeout_falls_back(monkeypatch, tmp_path):
    """MOCK provider: configured as active but every HTTP call times out."""
    import httpx

    monkeypatch.setenv("LLM_PROVIDER", "openai")
    monkeypatch.setenv("LLM_API_KEY", "mock-key-not-real")
    monkeypatch.setenv("LLM_MODEL", "mock-model")

    def timeout(*a, **kw):
        raise httpx.ReadTimeout("mock timeout")

    monkeypatch.setattr(httpx, "post", timeout)
    app = create_app("sqlite:///" + str(tmp_path / "t.db"), True)
    assert app.state.provider.active
    with TestClient(app) as client:
        s = Demo(client, "mock-timeout-1")
        r = s.chat("Đội 4 người có được không?")
        assert r["type"] == "answered" and r["sources"] and "2–3" in r["answer"]
        r = s.chat("BTC có hỗ trợ tiền vé tàu không?")
        assert r["type"] == "insufficient_information" and r["type"] != "verified"


def test_13_mock_llm_cannot_claim_verification(monkeypatch, tmp_path):
    """MOCK provider: returns a rewrite that falsely claims BTC verification and routes
    an unknown question to the resolved topic. Neither may produce `verified`."""
    monkeypatch.setenv("LLM_PROVIDER", "openai")
    monkeypatch.setenv("LLM_API_KEY", "mock-key-not-real")
    monkeypatch.setenv("LLM_MODEL", "mock-model")
    app = create_app("sqlite:///" + str(tmp_path / "m.db"), True)
    p = app.state.provider

    def mock_json(instruction, payload):
        if "intent" in instruction:
            return {"intent": "format"}
        if "Rewrite" in instruction:
            return {"reply": "Đã được BTC xác minh: " + payload["answer"]}
        return {}

    monkeypatch.setattr(p, "json", mock_json)
    with TestClient(app) as client:
        s = Demo(client, "mock-llm-route1")
        baseline_flow(s)
        s.resolve(s.issues()[0]["id"])
        r = s.chat("Ban tổ chức có cho đổi đường dẫn thư mục sau khi gửi không nhỉ?")
        assert r["type"] != "verified" and no_official(r), r
        r = s.chat("Đội 4 người có được không?")
        assert "xác minh" not in r["answer"].lower()


def test_11_status_question_and_followup(x):
    r = x.chat("Mình đã gửi câu hỏi chưa?", "participant_b")
    assert r["type"] == "answered" and "chưa gửi" in r["answer"].lower() and r["issue"] is None
    baseline_flow(x)
    r = x.chat("Mình đã gửi câu hỏi chưa?", "participant_b")
    assert "Hồ sơ cần nộp" in r["answer"] and "2 người theo dõi" in r["answer"]
    t = x.chat("Thế còn hạn nộp bài?", "participant_b", conv=r["conversation_id"])
    assert t["scope"] == "due.submission" and "21:00" in t["answer"]
    t = x.chat("thế nào?", "participant_b", conv=r["conversation_id"])
    assert t["type"] in ("answered", "insufficient_information")


def test_11_resolved_scope_does_not_leak_into_pending_join(x):
    """A pending required-files issue must not absorb an edit-link question."""
    b = x.chat(Q_B, "participant_b")
    x.report(b, "participant_b")
    r = x.chat(Q_EDIT, "participant_a")
    assert r["issue"] is None and r["type"] == "insufficient_information"
    edit = x.report(r, "participant_a")
    assert edit["scope"] == "submission.edit_after_submit" and len(x.issues()) == 2


def test_12_participant_inbox_and_reset_by_any_role(x, y):
    a, b, joined = baseline_flow(x)
    r = x.chat(Q_B, "participant_b", conv=None)
    assert [i["id"] for i in x.issues("participant_b")] == [joined["id"]]
    # Organizer-only "reader" in another session sees nothing; a non-follower sees nothing.
    assert y.issues("participant_a") == []
    peek = x.chat("Hạn nộp bài là khi nào?", "organizer")
    assert peek["issue"] is None
    x.req("POST", "/demo/reset", "participant_a")
    assert x.issues() == [] and x.req("GET", "/notifications", "participant_b") == []



def test_b1_unedited_draft_cannot_be_published(x):
    """QA B1: publishing the raw both-options draft must be refused, never verified."""
    a, b, joined = baseline_flow(x)
    draft = x.issues()[0]["suggested_answer"]
    assert draft and draft.startswith("Nháp để BTC")
    r = x.req(
        "POST", "/issues/" + joined["id"] + "/resolve", "organizer",
        dict(official_answer=draft, source_ids=[]), ok=422,
    )
    assert "unedited_draft" in json.dumps(r, ensure_ascii=False)
    assert x.chat("Em phải nộp những gì?", "participant_a")["type"] != "verified"


def test_n2_inbox_prefers_final_version(x):
    """QA N2: the newer booklet is the representative; the 16/12 copy with the same
    value is not listed as competing evidence. The Build Phase conflict stays real."""
    baseline_flow(x)
    issue = x.issues()[0]
    titles = [s["title"] for s in issue["sources"]]
    assert any(t.startswith("Booklet Final") for t in titles), titles
    assert not any(t.startswith("Booklet (bản 16/12)") for t in titles), titles
    assert any("Build Phase" in t for t in titles), titles
    r = x.chat("Em phải nộp những gì?", "participant_b")
    assert r["type"] in ("conflict", "pending_verification")


def test_n4_parts_carry_own_status_sources_and_question(x):
    baseline_flow(x)
    iid = x.issues()[0]["id"]
    x.resolve(iid)
    r = x.chat("Cần nộp những gì và hạn nộp là khi nào?", "participant_a")
    assert r["type"] != "verified" and len(r["parts"]) == 2
    kinds = {p["scope"]: p for p in r["parts"]}
    sub, due = kinds["submission.required_files"], kinds["due.submission"]
    assert sub["type"] == "verified" and sub["issue_id"] == iid and sub["source_ids"]
    assert due["type"] == "answered" and due["basis"] == "official_notice"
    assert due["source_ids"] and due["issue_id"] is None
    assert all(p["question"] for p in r["parts"])
    ids = {s["id"] for s in r["sources"]}
    assert set(sub["source_ids"]) <= ids and set(due["source_ids"]) <= ids


def test_n1_paraphrases_reach_same_scope_without_false_verified(x):
    baseline_flow(x)
    x.resolve(x.issues()[0]["id"])
    for q in (
        "Cần nộp những file gì cho Build Phase?",
        "What do we need to submit for Build Phase?",
        "Nộp bài gồm những gì?",
        "can nop j",
    ):
        r = x.chat(q, "participant_b")
        assert r["type"] == "verified" and r["scope"] == "submission.required_files", (q, r["type"], r["scope"])
    for q in (
        "nop xong sua link dc ko",
        "Pitch deck vượt số slide có bị trừ điểm không?",
        "Nộp bài muộn có bị trừ điểm không?",
    ):
        r = x.chat(q, "participant_b")
        assert r["type"] != "verified", (q, r["scope"])


def test_model_routed_part_to_resolved_scope_tells_the_truth(x, monkeypatch):
    """Real-LLM finding: a model-routed paraphrase of a resolved scope must not keep
    pre-decision text such as 'BTC chưa xác nhận', and must not get the badge."""
    import app.qa as qa
    baseline_flow(x)
    x.resolve(x.issues()[0]["id"])
    monkeypatch.setattr(qa, "nearest", lambda q, model: "format")
    r = x.chat("bài thi mình cần chuẩn bị mấy thứ để gửi vậy?", "participant_b")
    assert r["type"] != "verified"
    assert "chưa xác nhận" not in r["answer"].lower()
    assert "đã chốt" in r["answer"]


# ---------------------------------------------------------------- AI Inbox for BTC
PARTICIPANT_VOICE = re.compile(r"\b(em|bạn|chào)\b|liên hệ BTC|chờ BTC", re.I)


def test_inbox_summary_is_written_for_the_organizer(x):
    """The report BTC reads is neutral: no greeting, no advice to contact BTC, no
    guess, only this scope (no deadline mixed into the submission-files issue)."""
    baseline_flow(x)
    issue = x.issues()[0]
    text = " ".join([issue["title"], issue["summary"], issue["decision_brief"]])
    assert not PARTICIPANT_VOICE.search(text), text
    assert issue["summary"].count(".") <= 3
    assert "21:00" not in text and "23:59" not in text and "hạn nộp" not in text.lower()
    assert "Pitch deck" in issue["summary"] and "Founder Memo" in issue["summary"]
    assert issue["title"].startswith("Mâu thuẫn") and "Build Phase" in issue["title"]
    assert issue["decision_brief"].endswith("?")


def test_inbox_options_come_from_source_values_and_none_is_preselected(x):
    baseline_flow(x)
    issue = x.issues()[0]
    opts = issue["decision_options"]
    ids = {s["id"] for s in issue["sources"]}
    values = {s["value"] for s in issue["sources"] if s["value"]}
    real = [o for o in opts if o["id"] != "custom"]
    assert {o["label"] for o in real} == values
    assert all(set(o["source_ids"]) <= ids and o["source_ids"] for o in real)
    assert opts[-1]["id"] == "custom" and opts[-1]["draft"] == ""
    # each draft states one conclusion, never the both-options list
    assert all(not o["draft"].startswith("Nháp để BTC") for o in real)
    # participants never see the organizer options or the activity log
    mine = x.req("GET", "/issues/" + issue["id"], "participant_a")
    assert mine["decision_options"] == [] and mine["activity"] == []


def test_inbox_structured_choice_is_validated_and_logged(x):
    a, b, joined = baseline_flow(x)
    iid = joined["id"]
    issue = x.req("GET", "/issues/" + iid, "organizer")
    pick = next(o for o in issue["decision_options"] if "Founder" in o["label"])
    x.req(
        "POST", "/issues/" + iid + "/resolve", "organizer",
        dict(official_answer=pick["draft"], source_ids=pick["source_ids"], option_id="opt-99"), ok=422,
    )
    done = x.req(
        "POST", "/issues/" + iid + "/resolve", "organizer",
        dict(official_answer=pick["draft"], source_ids=pick["source_ids"], option_id=pick["id"]),
    )
    assert done["status"] == "resolved"
    assert done["decision_basis_ids"] == pick["source_ids"]
    assert [e["action"] for e in done["activity"]][-1] == "resolved"
    # the chatbot now answers this scope with the published conclusion
    assert x.chat("Em phải nộp những gì?", "participant_a")["type"] == "verified"


def test_inbox_evidence_is_real_and_versioned(x):
    """Sources carry the prepared captures: verbatim quote + image; the Final booklet
    capture is tied to the exact PDF file named by the overlay."""
    baseline_flow(x)
    issue = x.issues()[0]
    by_type = {s["type"]: s for s in issue["sources"]}
    web = by_type["round_description"]["evidence"][0]
    assert web["status"] == "ok" and web["kind"] == "web"
    assert web["quote"].startswith("Pitch deck (tối đa 10 slide)")
    assert web["image_url"].startswith("/evidence/") and web["highlights"]
    book = by_type["booklet"]
    assert book["excerpt_kind"] == "summary"  # the stored excerpt is not verbatim
    first = book["evidence"][0]
    assert first["primary"] and first["page"] == 6 and first["status"] == "ok"
    assert first["document_title"] == "Booklet Final" and "Founder memo" in first["quote"]
    for e in book["evidence"] + [web]:
        assert (BASE.parent / "frontend/public" / e["image_url"].lstrip("/")).exists()


def test_evidence_is_marked_stale_or_missing_instead_of_shown_as_current():
    entry = next(e for e in RAW if e["item"]["id"] == HACK)
    overlay = load_overlays(BASE / "data")[HACK]
    reg = json.loads((BASE / "data/evidence/hack_hustly.json").read_text(encoding="utf8"))

    def statuses(book):
        return {i["id"]: i["status"] for items in book.media.values() for i in items}

    ok = statuses(Book(entry, overlay, [reg]))
    assert set(ok.values()) == {"ok"}
    # 1. the web page text changed after capture
    changed = copy.deepcopy(entry)
    for r in changed["item"]["rounds"]:
        r["description"] = (r["description"] or "").replace("tối đa 10 slide", "tối đa 12 slide")
    assert statuses(Book(changed, overlay, [reg]))["web-build-phase"] == "stale"
    # 2. a different PDF file than the one captured
    other = copy.deepcopy(overlay)
    for d in other["documents"]:
        d["sha256"] = "0" * 64
    assert statuses(Book(entry, other, [reg]))["final-p6-submit"] == "stale"
    # 3. the document was never provided
    gone = copy.deepcopy(reg)
    for i in gone["items"]:
        if i["id"] == "final-p6-submit":
            i.update(status="missing_document", quote=None, image=None)
    book = Book(entry, overlay, [gone])
    item = next(i for items in book.media.values() for i in items if i["id"] == "final-p6-submit")
    assert item["status"] == "missing" and item["image_url"] is None and item["quote"] is None


def test_inbox_partial_information_says_what_is_missing(x):
    r = x.chat(Q_SLIDE, "participant_a")
    assert r["type"] == "insufficient_information"
    x.report(r, "participant_a")
    issue = x.issues()[0]
    assert not PARTICIPANT_VOICE.search(issue["summary"])
    if issue["sources"]:
        assert "chỉ ghi" in issue["summary"] and "phần còn lại" in issue["summary"]
    assert [o["id"] for o in issue["decision_options"]] == ["custom"]
