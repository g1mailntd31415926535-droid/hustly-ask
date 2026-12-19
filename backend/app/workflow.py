from fastapi import HTTPException

from . import db as d
from .common import now, redact, sig
from .qa import TITLES, version


def fail(status, code, msg):
    raise HTTPException(status, detail={"code": code, "message": msg})


def must(x):
    if x is None:
        fail(404, "not_found", "Không tìm thấy dữ liệu.")
    return x


def organizer(u):
    if u != "organizer":
        fail(403, "organizer_only", "Chỉ BTC được thực hiện thao tác này.")


def active(cid, topic):
    return sig([cid, topic])


def live(c, b, k):
    row = d.one(c, d.issues, active_key=active(b.cid, k))
    return row if row and row["version"] == version(b, k) else None


def get_issue(c, u, id):
    r = must(d.one(c, d.issues, id=id))
    if u != "organizer" and not d.one(c, d.followers, issue_id=id, user_id=u):
        fail(403, "private", "Chỉ người theo dõi và BTC được mở yêu cầu.")
    return r


def view(c, r, u):
    qs = d.rows(c, d.questions, issue_id=r["id"])
    fs = d.rows(c, d.followers, issue_id=r["id"])
    return dict(
        id=r["id"],
        competition_id=r["competition_id"],
        title=r["title"],
        summary=r["summary"],
        category=r["topic"].split(":")[0],
        status=r["status"],
        priority=r["priority"],
        unique_user_count=len({q["user_id"] for q in qs} | {f["user_id"] for f in fs}),
        message_count=len(qs),
        follower_count=len(fs),
        related_questions=[redact(q["question"]) for q in qs]
        if u == "organizer"
        else [],
        sources=r["evidence"],
        suggested_answer=r["suggestion"] if u == "organizer" else None,
        official_answer=r["decision"],
        created_at=r["created_at"],
        updated_at=r["updated_at"],
        resolved_at=r["resolved_at"],
    )


def answer(c, b, k, u, item, mid, cid, conversation_id):
    kind, ans, refs, tip = item
    r = live(c, b, k) if b else None
    if r and r["status"] == "resolved":
        kind = "verified"
        ans = r["decision"]
        tip = None
        src = d.one(c, d.official, issue_id=r["id"])
        refs = [
            dict(
                id=src["id"],
                title="BTC • Xác nhận trong hệ thống thử nghiệm",
                type="official_answer",
                page=None,
                url=None,
                excerpt=ans,
                value=ans,
                updated_at=r["resolved_at"],
            )
        ] + [s for s in r["evidence"] if s["id"] in src["source_ids"]]
    elif r:
        kind = "pending_verification"
        if k.split(":")[0] not in ("due", "registration"):
            tip = "Theo dõi phản hồi chính thức trong mục Thông báo."
        info = view(c, r, u)
        following = d.one(c, d.followers, issue_id=r["id"], user_id=u)
        ans = ans.replace(" Chưa có yêu cầu xác minh đang mở cho câu hỏi này.", "")
        ans = (
            ("%s người đang quan tâm. " % info["unique_user_count"])
            + (
                "BTC đang kiểm tra."
                if r["status"] == "under_review"
                else "Đã chuyển BTC, đang chờ xác nhận."
            )
            + (
                " Bạn đang theo dõi và sẽ nhận thông báo."
                if following
                else " Chọn theo dõi để nhận thông báo."
            )
            + "\n"
            + ans
        )
    elif kind in ("conflict", "insufficient_information") and cid:
        ans += " Chưa có yêu cầu xác minh đang mở cho câu hỏi này."
    return dict(
        message_id=mid,
        conversation_id=conversation_id,
        competition_id=cid,
        type=kind,
        answer=ans,
        sources=refs,
        recommended_action=tip,
        issue=view(c, r, u) if r else None,
    )


def follow(c, r, u, conversation_id=None):
    f = d.one(c, d.followers, issue_id=r["id"], user_id=u)
    if not f:
        d.add(
            c, d.followers, issue_id=r["id"], user_id=u, conversation_id=conversation_id
        )
        d.edit(c, d.issues, r["id"], updated_at=now())
        d.log(c, u, "follow", r["id"])
    elif not f["conversation_id"] and conversation_id:
        d.edit(c, d.followers, f["id"], conversation_id=conversation_id)


def conversation(c, u, id):
    return must(d.one(c, d.conv, id=id, user_id=u))


def report(c, catalog, u, mid):
    m = must(d.one(c, d.msgs, id=mid, role="assistant"))
    conv = conversation(c, u, m["conversation_id"])
    cid = conv["competition_id"]
    if not cid:
        fail(422, "select_competition", "Cần chọn cuộc thi trước khi hỏi BTC.")
    rel = d.one(c, d.questions, message_id=mid)
    if rel:
        return view(c, d.one(c, d.issues, id=rel["issue_id"]), u)
    b = catalog[cid]
    k = m["topic"]
    v = version(b, k)
    if v != m["version"]:
        fail(409, "outdated", "Nguồn đã thay đổi. Hãy hỏi lại.")
    r = live(c, b, k)
    if r and r["status"] == "resolved":
        return view(c, r, u)
    record = m["response"]
    prompt = record["question"]
    record["answer"] = record["answer"].replace(
        " Chưa có yêu cầu xác minh đang mở cho câu hỏi này.", ""
    )
    if not r:
        prev = d.one(c, d.issues, active_key=active(cid, k))
        if prev:
            d.edit(c, d.issues, prev["id"], active_key=None)
        topic = k.split(":")[0]
        title = TITLES.get(topic, prompt[:160])
        if ":" in k and topic != "other":
            title += " · " + b.scopes.get(k.split(":", 1)[1], "")
        pri = (
            "critical"
            if topic in ["due", "registration"]
            else "high"
            if record["type"] == "conflict"
            else "medium"
        )
        suggestion = record["answer"] if record["type"] == "answered" else None
        if record["type"] == "conflict":
            candidates = [s for s in record["sources"] if s["type"] == "settings"]
            if candidates:
                from .common import show

                suggestion = (
                    "Mốc đóng cổng theo cấu hình hiện tại là "
                    + show(candidates[0]["value"])
                    + " (giờ Việt Nam). Vui lòng nộp trước mốc này."
                )
        r = d.add(
            c,
            d.issues,
            competition_id=cid,
            topic=k,
            version=v,
            status="pending",
            active_key=active(cid, k),
            title=title,
            summary=record["answer"]
            if topic != "other"
            else "Chưa có dữ liệu xác minh. " + prompt[:150],
            priority=pri,
            evidence=record["sources"],
            suggestion=suggestion,
            decision=None,
            created_at=now(),
            updated_at=now(),
            resolved_at=None,
        )
        d.log(c, u, "created", r["id"])
    d.add(
        c,
        d.questions,
        issue_id=r["id"],
        message_id=mid,
        user_id=u,
        question=redact(prompt),
        created_at=now(),
    )
    follow(c, r, u, conv["id"])
    d.edit(c, d.issues, r["id"], updated_at=now())
    d.log(c, u, "question_added", r["id"], message=mid)
    return view(c, d.one(c, d.issues, id=r["id"]), u)


def close(c, catalog, u, id, decision, source_ids, reject=False):
    organizer(u)
    r = get_issue(c, u, id)
    target = "rejected" if reject else "resolved"
    if r["status"] in ["resolved", "rejected"]:
        if r["status"] == target and r["decision"] == decision:
            return view(c, r, u)
        fail(409, "closed", "Yêu cầu đã đóng.")
    b = catalog[r["competition_id"]]
    if r["version"] != version(b, r["topic"]) or not r["active_key"]:
        fail(409, "outdated", "Nguồn đã thay đổi. Cần tạo yêu cầu mới.")
    if set(source_ids) - {s["id"] for s in r["evidence"]}:
        fail(422, "invalid_source", "Nguồn không thuộc yêu cầu này.")
    if decision != redact(decision):
        fail(
            422,
            "sensitive_content",
            "Bỏ thông tin liên hệ, liên kết hoặc mã cá nhân khỏi câu trả lời.",
        )
    t = now()
    d.edit(
        c,
        d.issues,
        id,
        decision=decision,
        status=target,
        updated_at=t,
        resolved_at=t,
        active_key=None if reject else r["active_key"],
    )
    if not reject:
        d.add(
            c,
            d.official,
            issue_id=id,
            user_id=u,
            answer=decision,
            source_ids=source_ids,
            created_at=t,
        )
    for f in d.rows(c, d.followers, issue_id=id):
        d.add(
            c,
            d.notifications,
            issue_id=id,
            user_id=f["user_id"],
            conversation_id=f["conversation_id"],
            title=("BTC từ chối yêu cầu • " if reject else "BTC đã xác nhận • ")
            + r["title"],
            body=decision,
            is_read=False,
            created_at=t,
        )
        if f["conversation_id"]:
            d.edit(c, d.conv, f["conversation_id"], updated_at=t)
    d.log(c, u, target, id, source_ids=source_ids)
    return view(c, d.one(c, d.issues, id=id), u)
