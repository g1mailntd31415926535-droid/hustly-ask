import os

from fastapi import HTTPException

from . import db as d
from .common import HACK, norm, now, redact, show, sig
from .index import scope_of
from .qa import TITLES, main_part, merge, version

ORGANIZER_LABEL = "BTC (vai mô phỏng)"
# Events whose organizer handles Hustly Ask in this demo. Others: never claim "sent".
CONNECTED = set(filter(None, os.getenv("CONNECTED_COMPETITIONS", HACK).split(",")))
NO_OPEN = " Chưa có yêu cầu xác minh đang mở cho câu hỏi này."
# source id -> (excerpt kind, prepared evidence items); filled at startup from the catalog.
SOURCES = {}
CUSTOM = "custom"


def fail(status, code, msg):
    raise HTTPException(status, detail={"code": code, "message": msg})


def must(x):
    if x is None:
        fail(404, "not_found", "Không tìm thấy dữ liệu.")
    return x


def organizer(u):
    if u != "organizer":
        fail(403, "organizer_only", "Chỉ BTC được thực hiện thao tác này.")


def active(sess, cid, topic):
    # Legacy rows keep their original key so old open/resolved issues stay reachable.
    if sess == d.LEGACY:
        return sig([cid, topic])
    return sig([sess, cid, topic])


def live(c, sess, b, k):
    row = d.one(c, d.issues, active_key=active(sess, b.cid, k))
    if not row or row["session_id"] != sess:
        return None
    return row if row["version"] == version(b, k) else None


def get_issue(c, sess, u, id):
    r = must(d.one(c, d.issues, id=id, session_id=sess))
    if u != "organizer" and not d.one(c, d.followers, issue_id=id, user_id=u):
        fail(403, "private", "Chỉ người theo dõi và BTC được mở yêu cầu.")
    return r


def enrich(src):
    kind, media = SOURCES.get(src["id"], (None, []))
    excerpt = src.get("excerpt") or ""
    if kind is None and excerpt.startswith("[Dữ kiện đối chiếu thủ công"):
        kind = "summary"
    return dict(src, excerpt_kind=kind or "source_text", evidence=media)


ACTIONS = {
    "created": "Tạo yêu cầu từ câu hỏi của thí sinh",
    "question_added": "Gom thêm một câu hỏi vào nhóm",
    "follow": "Thêm người theo dõi",
    "under_review": "BTC chuyển sang Đang xem xét",
    "resolved": "BTC phê duyệt và công bố",
    "rejected": "BTC từ chối yêu cầu",
}


def activity(c, sess, id):
    rows = c.execute(
        d.sa.select(d.audit).where(d.audit.c.entity == id, d.audit.c.session_id == sess)
    ).mappings().all()
    out = []
    for x in sorted(rows, key=lambda x: x["created_at"]):
        if x["action"] not in ACTIONS:
            continue
        who = "BTC" if x["user_id"] == "organizer" else "Thí sinh"
        out.append(dict(action=x["action"], label=ACTIONS[x["action"]], actor=who, at=x["created_at"]))
    return out


def view(c, r, u):
    qs = d.rows(c, d.questions, issue_id=r["id"])
    fs = d.rows(c, d.followers, issue_id=r["id"])
    scope, label = scope_of(r["topic"])
    staff = u == "organizer"
    off = d.one(c, d.official, issue_id=r["id"]) if staff else None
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
        question_count=len(qs),
        follower_count=len(fs),
        viewer_has_joined=any(q["user_id"] == u for q in qs),
        viewer_is_following=any(f["user_id"] == u for f in fs),
        related_questions=[redact(q["question"]) for q in qs]
        if u == "organizer"
        else [],
        sources=[enrich(x) for x in r["evidence"]],
        suggested_answer=r["suggestion"] if u == "organizer" else None,
        decision_options=(r.get("options") or []) if staff else [],
        decision_basis_ids=(off["source_ids"] if off else []),
        activity=activity(c, r["session_id"], r["id"]) if staff else [],
        official_answer=r["decision"],
        scope=r.get("scope") or scope,
        scope_label=r.get("scope_label") or label,
        decision_brief=r.get("brief") if u == "organizer" else None,
        created_at=r["created_at"],
        updated_at=r["updated_at"],
        resolved_at=r["resolved_at"],
    )


def finalize(c, sess, b, parts, q):
    """A BTC decision is reused only for a part whose scope was set by deterministic
    rules. A part routed by similarity or by the model to a resolved scope becomes its
    own question (other:*) so it can be asked separately instead of inheriting it."""
    if not b:
        return parts
    out = []
    for p in parts:
        p = dict(p)
        if p["how"] in ("similar", "model") and not p["k"].startswith(("other:", "chat:")):
            r = live(c, sess, b, p["k"])
            if r and r["status"] == "resolved":
                p["related"] = p["label"]
                p["k"] = "other:" + sig(norm(q) or q)
                # Never keep text written before the decision was known (it may say the
                # organizer has not confirmed yet): state the truth, without the badge.
                p["kind"] = "insufficient_information"
                p["basis"] = "none"
                p["history"] = []
                p["refs"] = []
                p["ans"] = (
                    "BTC đã chốt một kết luận cho “" + p["label"] + "” trong lượt demo này. "
                    "Câu hỏi của bạn có thể cùng ý nhưng mình chưa chắc, nên chưa gắn nhãn xác minh. "
                    "Bạn hỏi lại rõ hơn (ví dụ: “Cần nộp những gì?”) để xem kết luận đó."
                )
                p["tip"] = (
                    "BTC đã có kết luận về “" + p["label"] + "”, nhưng chưa chắc trả lời đúng ý bạn. "
                    "Hãy hỏi rõ hơn hoặc gửi câu hỏi này cho BTC."
                )
        out.append(p)
    return out


def _status(c, sess, b, p, u):
    """Attach the live session state (pending / verified) to one part."""
    p = dict(p)
    p["issue"] = None
    if not b or p["k"].startswith(("chat:", "discovery")):
        return p
    r = live(c, sess, b, p["k"])
    if not r:
        return p
    p["issue"] = r
    if r["status"] == "resolved":
        src = d.one(c, d.official, issue_id=r["id"])
        p.update(
            kind="verified",
            ans=r["decision"],
            tip=None,
            basis="btc_verified",
            history=[],
            refs=[
                dict(
                    id=src["id"],
                    title="BTC • Xác nhận trong hệ thống thử nghiệm",
                    type="official_answer",
                    page=None,
                    url=None,
                    excerpt=r["decision"],
                    value=r["decision"],
                    updated_at=r["resolved_at"],
                )
            ]
            + [s for s in r["evidence"] if s["id"] in src["source_ids"]],
        )
        return p
    info = view(c, r, u)
    following = d.one(c, d.followers, issue_id=r["id"], user_id=u)
    ans = p["ans"].replace(NO_OPEN, "")
    p["kind"] = "pending_verification"
    if p["k"].split(":")[0] not in ("due", "registration"):
        p["tip"] = "Theo dõi phản hồi chính thức trong mục Thông báo."
    p["ans"] = (
        ("%s người đang quan tâm. " % info["unique_user_count"])
        + (
            "BTC đang kiểm tra."
            if r["status"] == "under_review"
            else "Đã chuyển BTC, đang chờ xác nhận."
            if b.cid in CONNECTED
            else "Đã ghi nhận trong bản demo; BTC của sự kiện này chưa kết nối Hustly Ask nên chưa được gửi đi."
        )
        + (
            " Bạn đang theo dõi và sẽ nhận thông báo."
            if following
            else " Bạn chưa tham gia nhóm này; chọn theo dõi để thêm câu hỏi của bạn và nhận thông báo."
        )
        + "\n"
        + ans
    )
    return p


def answer(c, sess, b, parts, u, mid, cid, conversation_id):
    shown = [_status(c, sess, b, p, u) for p in parts]
    kind, ans, refs, tip = merge(shown)
    main = main_part(shown)
    if kind in ("conflict", "insufficient_information") and cid and not main["issue"]:
        ans += NO_OPEN
    verified = [p for p in shown if p["kind"] == "verified"]
    bases = {p["basis"] for p in shown}
    basis = (
        "btc_verified"
        if kind == "verified"
        else "official_notice"
        if "official_notice" in bases
        else "source"
        if refs
        else "none"
    )
    history = list({h["note"] + h["label"]: h for p in shown for h in p.get("history", [])}.values())
    return dict(
        message_id=mid,
        conversation_id=conversation_id,
        competition_id=cid,
        type=kind,
        answer=ans,
        sources=refs,
        recommended_action=tip,
        issue=view(c, main["issue"], u) if main["issue"] else None,
        basis=basis,
        scope=main["scope"],
        scope_label=main["label"] if main["scope"] else None,
        verified_scope_label=", ".join(p["label"] for p in verified) if kind == "verified" else None,
        history=[{k: v for k, v in h.items() if k != "field"} for h in history],
        unanswered_parts=[p["label"] for p in shown if p["kind"] == "insufficient_information"]
        if len(shown) > 1
        else [],
        parts=[
            dict(
                scope=p["scope"],
                scope_label=p["label"],
                type=p["kind"],
                answer=p["ans"],
                basis=p.get("basis") or ("source" if p["refs"] else "none"),
                source_ids=[r["id"] for r in p["refs"]],
                issue_id=p["issue"]["id"] if p["issue"] else None,
                issue_status=p["issue"]["status"] if p["issue"] else None,
                question=p.get("q"),
            )
            for p in shown
        ],
    )


def follow(c, sess, r, u, conversation_id=None):
    f = d.one(c, d.followers, issue_id=r["id"], user_id=u)
    if not f:
        d.add(
            c, d.followers, issue_id=r["id"], user_id=u, conversation_id=conversation_id
        )
        d.edit(c, d.issues, r["id"], updated_at=now())
        d.log(c, u, "follow", r["id"], sess)
    elif not f["conversation_id"] and conversation_id:
        d.edit(c, d.followers, f["id"], conversation_id=conversation_id)


def conversation(c, sess, u, id):
    return must(d.one(c, d.conv, id=id, user_id=u, session_id=sess))


def stored_parts(m):
    """Raw answer parts saved with an assistant message (older rows: one part)."""
    rec = m["response"] or {}
    if rec.get("_parts"):
        return rec["_parts"]
    scope, label = scope_of(m["topic"])
    return [
        dict(
            k=m["topic"],
            kind=rec.get("type", "answered") if rec.get("type") not in ("verified", "pending_verification") else "insufficient_information",
            ans=(rec.get("answer") or "").replace(NO_OPEN, ""),
            refs=[s for s in rec.get("sources", []) if s.get("type") != "official_answer"],
            tip=rec.get("recommended_action"),
            how="rule",
            scope=scope,
            label=label or "Câu hỏi khác",
            history=rec.get("history", []),
            basis=rec.get("basis", "source"),
            version=m["version"],
        )
    ]


def brief(p, b):
    label = p["label"]
    if p["kind"] == "conflict":
        seen = {}
        for s in p["refs"]:
            if s.get("value"):
                v = s["value"]
                try:
                    v = show(v)
                except ValueError:
                    pass
                seen.setdefault(v, []).append(s["title"])
        pairs = "; ".join("“%s” (%s)" % (v, ", ".join(dict.fromkeys(t))) for v, t in seen.items())
        return "Các nguồn chưa khớp về %s: %s. BTC cần chốt một kết luận cho đúng phạm vi này." % (
            label[0].lower() + label[1:],
            pairs,
        )
    if p["kind"] == "insufficient_information":
        return "Chưa có nguồn nào trả lời: %s. BTC cần trả lời trực tiếp cho phạm vi này." % label
    return "Thí sinh muốn BTC xác nhận lại: %s." % label


def _plain(label):
    """'Hồ sơ cần nộp (Build Phase)' -> 'hồ sơ cần nộp'."""
    base = (label or "").split(" (")[0].strip()
    return base[:1].lower() + base[1:]


def _value(v):
    try:
        return show(v)
    except (ValueError, TypeError):
        return str(v)


def _name(s):
    """How a source is called in an organizer report."""
    head = s["title"].split(" • ")[0]
    return {
        "round_description": "Mô tả vòng " + head + " trên Hustly",
        "settings": "Cấu hình vòng " + head + " trên Hustly",
        "round": "Lịch vòng " + head + " trên Hustly",
        "rule": "Thể lệ vòng " + head + " trên Hustly",
        "metadata": s["title"] + " (trang cuộc thi)",
        "update": "Thông báo “" + s["title"] + "”",
    }.get(s["type"], s["title"].replace(" • ", " (", 1) + ")" if " • " in s["title"] else s["title"])


QUESTION = {
    "format": "Hồ sơ nộp bài{where} gồm những gì?",
    "due": "Hạn nộp bài áp dụng{where} là mốc nào?",
    "registration": "Hạn đăng ký áp dụng{where} là mốc nào?",
    "team": "Quy mô đội hợp lệ{where} là bao nhiêu người?",
    "video": "Thời lượng video tối đa{where} là bao nhiêu?",
}


def organizer_report(p, b, label, prompt):
    """What the organizer reads first: neutral, no greeting, no advice to the
    participant, no guess about which source is right, only this scope's sources.
    Options are built from the values the sources actually state; drafts are only
    shown after the organizer picks one."""
    k = p["k"]
    topic, _, rnd = k.partition(":")
    round_name = b.scopes.get(rnd) if rnd else None
    where = " vòng " + round_name if round_name else ""
    plain = _plain(label) if label else ""
    who = "Ban Tổ chức " + b.item["name"]
    groups = {}
    for s in p["refs"]:
        if s.get("value"):
            g = groups.setdefault(norm(str(s["value"])), dict(value=_value(s["value"]), refs=[]))
            if s["id"] not in [x["id"] for x in g["refs"]]:
                g["refs"].append(s)
    groups = list(groups.values())
    question = QUESTION.get(topic, (plain[:1].upper() + plain[1:] if plain else "Câu trả lời") + "{where} là gì?")
    question = question.format(where=where)
    options = []

    def option(i, g, others):
        names = ", ".join(_name(x) for x in g["refs"])
        draft = "%s xác nhận %s%s: %s." % (who, plain or "nội dung", where, g["value"])
        if others:
            draft += " " + "; ".join(
                "Nội dung “%s” trong %s không áp dụng%s" % (o["value"], ", ".join(_name(x) for x in o["refs"]), " cho" + where if where else "")
                for o in others
            ) + "."
        return dict(
            id="opt-%d" % (i + 1),
            label=g["value"],
            detail="Theo " + names,
            source_ids=[x["id"] for x in g["refs"]],
            draft=draft,
        )

    if p["kind"] == "conflict" and len(groups) > 1:
        title = "Mâu thuẫn %s%s" % (plain or "thông tin", " tại" + where if where else " giữa các nguồn")
        said = [
            "%s ghi “%s”" % (" và ".join(_name(x) for x in g["refs"]), g["value"]) for g in groups
        ]
        summary = (
            (", trong khi ".join(said) if len(said) == 2 else "; ".join(said))
            + ". Thí sinh chưa xác định được %s nào đang áp dụng%s." % (plain or "thông tin", " cho" + where if where else "")
        )
        for i, g in enumerate(groups):
            options.append(option(i, g, [o for o in groups if o is not g]))
    elif p["kind"] == "insufficient_information" or not p["refs"]:
        title = (plain[:1].upper() + plain[1:] + " · cần BTC trả lời" + (" ·" + where if where else "")) if plain else "Câu hỏi chưa có trong tài liệu"
        if p["refs"]:
            s0 = p["refs"][0]
            stated = groups[0]["value"] if groups else (s0.get("excerpt") or "")[:160]
            summary = (
                "%s chỉ ghi “%s”. Chưa có nguồn nào trả lời phần còn lại của câu hỏi; cần BTC trả lời trực tiếp."
                % (_name(s0), stated)
            )
        else:
            summary = "Dữ liệu hiện có chưa có thông tin trả lời câu hỏi này. Cần BTC trả lời trực tiếp."
        question = "Trả lời câu hỏi: “%s”" % redact(prompt)[:160]
    else:
        title = "Đề nghị xác nhận lại %s%s" % (plain or "thông tin", where)
        s0 = p["refs"][0]
        stated = groups[0]["value"] if groups else (s0.get("excerpt") or "")[:160]
        summary = "%s ghi “%s”. Thí sinh vẫn đề nghị BTC xác nhận lại thông tin này." % (_name(s0), stated)
        if groups:
            options.append(option(0, groups[0], []))
    options.append(dict(id=CUSTOM, label="Phương án khác", detail="BTC tự nhập kết luận", source_ids=[], draft=""))
    return dict(title=title, summary=summary, question=question, options=options)


def suggest(p):
    if p["kind"] == "answered":
        return p["ans"]
    if p["kind"] == "conflict":
        if p["k"].startswith("due"):
            settings = [s for s in p["refs"] if s["type"] == "settings"]
            if settings:
                return (
                    "Mốc đóng cổng theo cấu hình hiện tại là "
                    + show(settings[0]["value"])
                    + " (giờ Việt Nam). Vui lòng nộp trước mốc này."
                )
        opts = {}
        for s in p["refs"]:
            if s.get("value"):
                opts.setdefault(s["value"], s["title"])
        return (
            DRAFT_PREFIX
            + " | ".join("Theo %s: %s" % (t, v) for v, t in opts.items())
        )
    return None


def report(c, sess, catalog, u, mid):
    m = must(d.one(c, d.msgs, id=mid, role="assistant"))
    conv = conversation(c, sess, u, m["conversation_id"])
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
    r = live(c, sess, b, k)
    if r and r["status"] == "resolved":
        return view(c, r, u)
    record = m["response"]
    prompt = record["question"]
    p = next((x for x in stored_parts(m) if x["k"] == k), stored_parts(m)[0])
    if not r:
        key = active(sess, cid, k)
        prev = d.one(c, d.issues, active_key=key)
        if prev:
            d.edit(c, d.issues, prev["id"], active_key=None)
        topic = k.split(":")[0]
        scope, label = scope_of(k, b)
        rep = organizer_report(p, b, label, prompt)
        pri = (
            "critical"
            if topic in ["due", "registration"]
            else "high"
            if p["kind"] == "conflict"
            else "medium"
        )
        r = d.add(
            c,
            d.issues,
            session_id=sess,
            competition_id=cid,
            topic=k,
            version=v,
            status="pending",
            active_key=key,
            title=rep["title"][:200],
            summary=rep["summary"],
            options=rep["options"],
            priority=pri,
            evidence=p["refs"],
            suggestion=suggest(p),
            decision=None,
            created_at=now(),
            updated_at=now(),
            resolved_at=None,
            scope=scope or "other",
            scope_label=label or redact(prompt)[:120],
            brief=rep["question"],
        )
        d.log(c, u, "created", r["id"], sess)
    d.add(
        c,
        d.questions,
        issue_id=r["id"],
        message_id=mid,
        user_id=u,
        question=redact(prompt),
        created_at=now(),
    )
    follow(c, sess, r, u, conv["id"])
    d.edit(c, d.issues, r["id"], updated_at=now())
    d.log(c, u, "question_added", r["id"], sess, message=mid)
    return view(c, d.one(c, d.issues, id=r["id"]), u)


DRAFT_PREFIX = "Nháp để BTC chọn một và sửa trước khi duyệt: "


def close(c, sess, catalog, u, id, decision, source_ids, reject=False, option_id=None):
    organizer(u)
    r = get_issue(c, sess, u, id)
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
    if option_id is not None and not reject:
        # A structured choice must be one this issue actually offered.
        if option_id not in {o["id"] for o in (r.get("options") or [])} | {CUSTOM}:
            fail(422, "invalid_option", "Phương án không thuộc yêu cầu này.")
    if not reject and (decision or "").strip().startswith(DRAFT_PREFIX.strip()[:20]):
        fail(
            422,
            "unedited_draft",
            "Đây vẫn là bản nháp liệt kê các phương án. Hãy chọn một kết luận và sửa trước khi duyệt.",
        )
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
            session_id=sess,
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
    d.log(c, u, target, id, sess, source_ids=source_ids, option_id=option_id)
    return view(c, d.one(c, d.issues, id=id), u)


def corrections(c, sess, b):
    """Resolved conclusions shown on the competition page, newest first per scope.
    Contains only the organizer's conclusion: never questions or user names."""
    rows = sorted(
        (
            r
            for r in d.rows(c, d.issues, session_id=sess, competition_id=b.cid)
            if r["status"] == "resolved"
        ),
        key=lambda r: r["resolved_at"],
        reverse=True,
    )
    groups = {}
    for r in rows:
        scope, label = scope_of(r["topic"], b)
        groups.setdefault(r.get("scope") or scope or r["topic"], []).append((r, label))
    out = []
    for scope, items in groups.items():
        r, label = items[0]
        rnd = r["topic"].split(":", 1)[1] if ":" in r["topic"] else None
        src = d.one(c, d.official, issue_id=r["id"])
        titles = [s["title"] for s in r["evidence"] if src and s["id"] in src["source_ids"]]

        def state(x):
            ok = x["active_key"] and x["version"] == version(b, x["topic"])
            return "current" if ok else "needs_recheck"

        out.append(
            dict(
                id=r["id"],
                scope=scope,
                scope_label=r.get("scope_label") or label or r["title"],
                round_name=b.scopes.get(rnd) if rnd else None,
                conclusion=r["decision"],
                resolved_at=r["resolved_at"],
                organizer_label=ORGANIZER_LABEL,
                source_titles=titles or list(dict.fromkeys(s["title"] for s in r["evidence"]))[:4],
                status=state(r),
                previous=[
                    dict(conclusion=x["decision"], resolved_at=x["resolved_at"], status=state(x))
                    for x, _ in items[1:]
                ],
            )
        )
    return out


