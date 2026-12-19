"""Demo sign-in, organizer-added events and the greeting / discovery fixes.
No real LLM: the provider stays local (see conftest)."""

import hashlib

from app import main as m
from app.qa import discovery

from test_p0_regressions import API, Demo, app_client, shared, x, y  # noqa: F401

EVENT = dict(
    name="DevFest Thử Nghiệm 2026 - GDG Test",
    host_name="GDG Test",
    type="Conference",
    description="Sự kiện công nghệ cộng đồng với các phiên chia sẻ về AI, Web và Cloud.",
    location="Đà Nẵng",
    start_date="2026-12-27T08:00",
    end_date="2026-12-27T17:30",
    registration_deadline="2026-12-25T23:59",
    prizes=[dict(name="Quyền lợi", description="Áo và sticker cho người tham dự.")],
)


def test_login_maps_accounts_to_roles_and_rejects_wrong_passwords(app_client, monkeypatch):
    salt = "00" * 16
    digest = hashlib.pbkdf2_hmac("sha256", b"test-pass", bytes.fromhex(salt), 200_000).hex()
    monkeypatch.setitem(m.ACCOUNTS, "tester@example.com", ("organizer", "Ban tổ chức", salt, digest))
    ok = app_client.post(API + "/auth/login", json=dict(email=" Tester@Example.com ", password="test-pass"))
    assert ok.status_code == 200 and ok.json()["role"] == "organizer"
    for email, pw in [("tester@example.com", "wrong"), ("nobody@example.com", "test-pass")]:
        bad = app_client.post(API + "/auth/login", json=dict(email=email, password=pw))
        assert bad.status_code == 401 and bad.json()["error"]["code"] == "invalid_credentials"
    # The two demo accounts exist; their passwords are stored only as hashes.
    assert m.ACCOUNTS["thisinh@gmail.com"][0] == "participant_a"
    assert m.ACCOUNTS["btc@gmail.com"][0] == "organizer"
    assert all(len(v[3]) == 64 for v in m.ACCOUNTS.values())


def test_only_the_organizer_adds_events_and_only_in_their_session(x, y):
    x.req("POST", "/competitions", "participant_a", EVENT, ok=403)
    made = x.req("POST", "/competitions", "organizer", EVENT, ok=201)
    assert made["added_at"] and made["name"] == EVENT["name"]
    assert x.req("GET", "/competitions?q=devfest")["total"] == 1
    assert y.req("GET", "/competitions?q=devfest")["total"] == 0
    assert x.req("GET", "/competitions/" + made["id"])["location"] == "Đà Nẵng"
    y.req("GET", "/competitions/" + made["id"], ok=404)
    bad = dict(EVENT, min_team_size=5, max_team_size=2)
    x.req("POST", "/competitions", "organizer", bad, ok=422)


def test_assistant_reads_a_newly_added_event_in_the_same_conversation(x):
    before = x.chat("Cho mình thông tin về DevFest GDG", cid=None)
    assert "DevFest" not in "".join(r["title"] for r in before["sources"])
    conv = before["conversation_id"]
    x.req("POST", "/competitions", "organizer", EVENT, ok=201)
    after = x.chat("DevFest diễn ra khi nào, ở đâu?", conv=conv, cid=None)
    assert after["conversation_id"] == conv
    assert "lúc nãy mình chưa có dữ liệu" in after["answer"] and "vừa thêm" in after["answer"]
    assert "27/12/2026" in after["answer"] and "Đà Nẵng" in after["answer"]
    again = x.chat("Hạn đăng ký là khi nào?", conv=conv, cid=None)
    assert "vừa thêm" not in again["answer"]  # said once, not on every reply
    assert "25/12/2026" in again["answer"]


def test_reset_removes_added_events(x):
    x.req("POST", "/competitions", "organizer", EVENT, ok=201)
    x.req("POST", "/demo/reset", "organizer")
    assert x.req("GET", "/competitions?q=devfest")["total"] == 0


def test_greetings_never_list_competitions_by_substring(app_client):
    catalog = {}
    for e in m.json.loads((m.BASE / "data/public.json").read_text(encoding="utf8")):
        b = m.Book(e)
        catalog[b.cid] = b
    for q in ["alo", "Alo ad", "chào bạn", "hi"]:
        kind, ans, refs, _ = discovery(catalog, q)
        assert refs == [] and ans.startswith("Chào bạn"), q
    # whole-word matching: "alo" alone must not hit "Zalo" / "Buffalo"
    assert all(
        "alo" not in r["title"].lower() or "zalo" in r["title"].lower()
        for r in discovery(catalog, "zalo")[2]
    )


def test_short_follow_up_reasks_the_question_about_a_just_added_event(x):
    before = x.chat("DevFest Hà Nội 2026 tổ chức ở đâu?", cid=None)
    conv = before["conversation_id"]
    x.req("POST", "/competitions", "organizer", EVENT, ok=201)
    after = x.chat("Giờ có chưa?", conv=conv, cid=None)
    assert "vừa thêm" in after["answer"] and "Đà Nẵng" in after["answer"]


def test_added_event_status_follows_its_dates(x):
    past = dict(EVENT, start_date="2026-11-21T08:00", end_date="2026-11-21T17:00")
    past.pop("registration_deadline", None)
    made = x.req("POST", "/competitions", "organizer", past, ok=201)
    assert made["status"] == "Completed"


def test_memo_and_video_enough_is_a_submission_files_question():
    from app.qa import intent

    assert intent("Vòng Build Phase của HACK@HUSTLY nộp memo với video là đủ chưa?") == "format"
    assert intent("Video tối đa bao lâu?") == "video"
