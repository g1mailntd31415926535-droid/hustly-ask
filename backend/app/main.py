import json
import os
import re
import secrets
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Annotated

from dotenv import load_dotenv
from fastapi import APIRouter, Depends, FastAPI, Header, Query
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import db as d
from . import schema as s
from . import workflow as w
from .common import TZ, norm, now, redact, uid
from .index import Book, load_evidence, load_overlays
from .provider import Provider
from .qa import analyze, choose, guide, main_part, match_open_other_topic, version

SESSION = re.compile(r"^[A-Za-z0-9_-]{8,64}$")
STATUS_Q = re.compile(
    r"\b(da gui|gui chua|gui duoc chua|xac nhan chua|tra loi chua|cap nhat chua|dang theo doi|cau hoi cua (minh|em|toi)|yeu cau cua (minh|em|toi)|did i (send|submit)|my (question|request)s?)\b"
)
STATUS_VN = {
    "pending": "Đã gửi, chờ BTC",
    "under_review": "BTC đang xem",
    "resolved": "Đã xác minh",
    "rejected": "BTC đã từ chối",
}


def status_part(c, ns, u, cid):
    """Answer "Mình đã gửi câu hỏi chưa?" from this session's real state."""
    mine = {f["issue_id"] for f in d.rows(c, d.followers, user_id=u)}
    rows = [
        r
        for r in d.rows(c, d.issues, session_id=ns, competition_id=cid)
        if r["id"] in mine
    ]
    if not rows:
        ans = (
            "Bạn chưa gửi yêu cầu nào cho BTC trong lượt demo này (chưa có yêu cầu đang mở). "
            "Khi câu trả lời ghi chưa có nguồn hoặc các nguồn chưa khớp, bấm gửi BTC để tạo yêu cầu."
        )
    else:
        ans = "Các yêu cầu bạn đang theo dõi:\n" + "\n".join(
            "• %s: %s • %d người theo dõi"
            % (
                r["scope_label"] or r["title"],
                STATUS_VN.get(r["status"], r["status"]),
                len(d.rows(c, d.followers, issue_id=r["id"])),
            )
            for r in rows
        )
    return dict(
        k="chat:status", kind="answered", ans=ans, refs=[], tip=None, how="rule",
        scope=None, label="Trạng thái yêu cầu", history=[], basis="none",
    )

BASE = Path(__file__).resolve().parents[1]
load_dotenv(BASE / ".env")


def create_app(database_url=None, demo=None, dataset=None, clock=None, overlays=None):
    if demo is None:
        demo = os.getenv("DEMO_MODE", "false").lower() == "true"
    store = d.engine(database_url or os.getenv("DATABASE_URL", "sqlite:///./hustly.db"))

    @asynccontextmanager
    async def lifespan(app):
        raw = (
            dataset
            if dataset is not None
            else json.loads((BASE / "data/public.json").read_text(encoding="utf8"))
        )
        extra = load_overlays(BASE / "data") if overlays is None else overlays
        media = load_evidence(BASE / "data/evidence")
        for e in raw:
            s.Competition.model_validate(e["item"])
            b = Book(e, extra.get(e["item"]["id"]), media.get(e["item"]["id"]))
            catalog[b.cid] = b
            w.SOURCES.update({k: (b.kinds.get(k), b.media.get(k, [])) for k in b.kinds})
        d.seed(store, catalog)
        yield
        store.dispose()

    catalog = {}
    provider = Provider()
    app = FastAPI(
        title="Hustly Ask",
        version="1.0.0",
        lifespan=lifespan,
        description="Prototype • Dữ liệu lưu 17–18/12/2026. Bật DEMO_MODE=true để dùng X-Demo-User. Mọi phê duyệt và thông báo chỉ tồn tại trong bản thử nghiệm.",
    )
    app.state.catalog = catalog
    app.state.engine = store
    app.state.provider = provider
    # Injectable clock (tests set fixed times before/after a deadline).
    app.state.clock = clock or (lambda: datetime.now(timezone.utc))
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[
            o.strip()
            for o in os.getenv(
                "CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000"
            ).split(",")
        ],
        allow_methods=["GET", "POST", "PATCH", "OPTIONS"],
        allow_headers=["Content-Type", "X-Demo-User", "X-Demo-Session", "Authorization"],
    )

    def error(code, msg, status):
        return JSONResponse(
            {"error": {"code": code, "message": msg}}, status_code=status
        )

    @app.exception_handler(StarletteHTTPException)
    async def handle(request, exc):
        info = (
            exc.detail
            if isinstance(exc.detail, dict)
            else {"code": "http_error", "message": str(exc.detail)}
        )
        return error(info["code"], info["message"], exc.status_code)

    @app.exception_handler(RequestValidationError)
    async def invalid(request, exc):
        return error(
            "validation",
            "Tham số không hợp lệ: "
            + ", ".join(str(x) for x in exc.errors()[0]["loc"]),
            422,
        )

    @app.exception_handler(Exception)
    async def internal(request, exc):
        return error("internal", "Không thể xử lý. Vui lòng thử lại.", 500)

    def who(
        x_demo_user: Annotated[str | None, Header()] = None,
        authorization: Annotated[str | None, Header()] = None,
    ):
        known = ["participant_a", "participant_b", "organizer"]
        if demo and x_demo_user in known:
            return x_demo_user
        if not demo:
            keys = [os.getenv(k.upper() + "_TOKEN", "") for k in known]
            if len(set(keys)) == 3 and all(len(k) >= 24 for k in keys):
                for name, t in zip(known, keys):
                    if secrets.compare_digest(
                        (authorization or "").encode(), ("Bearer " + t).encode()
                    ):
                        return name
        w.fail(401, "identity_required", "Thiếu hoặc sai danh tính.")

    def sess(x_demo_session: Annotated[str | None, Header()] = None):
        """Demo session namespace. No header = legacy namespace (older clients)."""
        if not x_demo_session:
            return d.LEGACY
        if not SESSION.match(x_demo_session):
            w.fail(400, "invalid_session", "Mã phiên demo không hợp lệ.")
        return x_demo_session

    api = APIRouter(
        prefix="/api/v1",
        responses={i: {"model": s.Failure} for i in [400, 401, 403, 404, 409, 422]},
    )

    @api.get("/health")
    def health():
        # `overlays` lets a deploy check prove the Booklet Final correction is loaded.
        return {
            "status": "ok",
            "overlays": sorted(cid for cid, b in catalog.items() if b.overlay),
        }

    @api.get("/competitions", response_model=s.Page)
    def listing(
        q: str = Query("", max_length=200),
        page: int = Query(1, ge=1),
        page_size: int = Query(10, ge=1, le=250),
    ):
        words = norm(q).split()
        found = [
            b.item for b in catalog.values() if all(a in b.search_text for a in words)
        ]
        return dict(
            items=found[(page - 1) * page_size : page * page_size],
            page=page,
            page_size=page_size,
            total=len(found),
        )

    @api.get("/competitions/{competition_id}", response_model=s.Competition)
    def detail(competition_id: str):
        return w.must(catalog.get(competition_id)).item

    @api.post("/chat", response_model=s.ChatResponse)
    def chat(body: s.ChatIn, u: str = Depends(who), ns: str = Depends(sess)):
        q = redact(body.message)
        cid = body.competition_id
        conv = body.conversation_id
        last = None
        history = []
        if conv:
            with d.transaction(store) as c:
                existing = w.conversation(c, ns, u, conv)
                if cid and cid != existing["competition_id"]:
                    w.fail(409, "context_mismatch", "Đổi cuộc thi bằng hội thoại mới.")
                cid = existing["competition_id"]
                last = (
                    c.execute(
                        d.sa.select(d.msgs.c.topic)
                        .filter_by(conversation_id=conv, role="assistant")
                        .order_by(d.msgs.c.created_at.desc())
                    )
                    .scalars()
                    .first()
                )
                history = list(
                    reversed(
                        c.execute(
                            d.sa.select(d.msgs.c.content)
                            .filter_by(conversation_id=conv, role="user")
                            .order_by(d.msgs.c.created_at.desc())
                            .limit(3)
                        )
                        .scalars()
                        .all()
                    )
                )
        named = choose(catalog, q)
        if cid and named and named != cid:
            w.fail(
                409,
                "context_mismatch",
                "Câu hỏi nhắc tới cuộc thi khác. Hãy mở hội thoại mới.",
            )
        cid = cid or named
        b = w.must(catalog.get(cid)) if cid else None
        clock = app.state.clock().astimezone(TZ)
        if b:
            parts = analyze(b, q, last, provider, history=history, now=clock)
            if parts[0]["k"].startswith(("other:", "chat:")) and STATUS_Q.search(norm(q)):
                with d.transaction(store) as c:
                    parts = [status_part(c, ns, u, b.cid)]
        else:
            kind, ans, refs, tip = guide(catalog, q, provider, history=history)
            parts = [
                dict(
                    k="discovery", kind=kind, ans=ans, refs=refs, tip=tip, how=None,
                    scope=None, label="Tìm cuộc thi", history=[],
                    basis="source" if refs else "none",
                )
            ]
        # Unclassified questions may join an OPEN `other:*` issue with the same meaning
        # (a candidate the user still confirms by following). A resolved one is reused
        # only for the exact same question, never for a merely similar one.
        if b and len(parts) == 1 and parts[0]["k"].startswith("other:"):
            with d.transaction(store) as c:
                open_others = [
                    dict(
                        row,
                        questions=[
                            qr["question"]
                            for qr in d.rows(c, d.questions, issue_id=row["id"])
                        ],
                    )
                    for row in d.rows(c, d.issues, competition_id=cid, session_id=ns)
                    if row["active_key"]
                    and row["topic"].startswith("other:")
                    and row["status"] in ("pending", "under_review")
                ]
            matched_k = match_open_other_topic(open_others, q, provider)
            if matched_k:
                parts = [dict(parts[0], k=matched_k, how="similar")]
        with d.transaction(store, True) as c:
            if conv:
                w.conversation(c, ns, u, conv)
                d.edit(c, d.conv, conv, competition_id=cid, updated_at=now())
            else:
                conv = d.add(
                    c,
                    d.conv,
                    session_id=ns,
                    user_id=u,
                    title=q[:80],
                    competition_id=cid,
                    updated_at=now(),
                )["id"]
            parts = w.finalize(c, ns, b, parts, q)
            for p in parts:
                p["version"] = version(b, p["k"]) if b else ""
            mid = uid()
            result = w.answer(c, ns, b, parts, u, mid, cid, conv)
            k = main_part(parts)["k"]
            for role, text, record in [
                ("user", q, None),
                ("assistant", result["answer"], dict(result, question=q, _parts=parts)),
            ]:
                d.add(
                    c,
                    d.msgs,
                    id=mid if record else uid(),
                    conversation_id=conv,
                    role=role,
                    content=text,
                    topic=k,
                    version=version(b, k) if b else "",
                    response=record,
                    created_at=now(),
                )
            return result

    @api.get("/conversations", response_model=list[s.Conversation])
    def conversations(u: str = Depends(who), ns: str = Depends(sess)):
        with d.transaction(store) as c:
            return sorted(
                d.rows(c, d.conv, user_id=u, session_id=ns),
                key=lambda x: x["updated_at"],
                reverse=True,
            )

    @api.get("/conversations/{conversation_id}", response_model=list[s.Message])
    def messages(conversation_id: str, u: str = Depends(who), ns: str = Depends(sess)):
        with d.transaction(store) as c:
            v = w.conversation(c, ns, u, conversation_id)
            b = catalog.get(v["competition_id"])
            out = []
            for row in sorted(
                d.rows(c, d.msgs, conversation_id=conversation_id),
                key=lambda r: r["created_at"],
            ):
                m = dict(row)
                if m["response"] and b and m["topic"] != "discovery":
                    parts = w.stored_parts(m)
                    link = d.one(c, d.questions, message_id=m["id"])
                    prev = d.one(c, d.issues, id=link["issue_id"]) if link else None
                    stale = any(
                        p.get("version", m["version"]) != version(b, p["k"])
                        for p in parts
                    )
                    if prev and prev["status"] == "rejected":
                        m["content"] = "BTC từ chối yêu cầu: " + prev["decision"]
                        m["response"] = dict(
                            m["response"],
                            issue=w.view(c, prev, u),
                            type="insufficient_information",
                            basis="none",
                            verified_scope_label=None,
                            answer=m["content"],
                            recommended_action="Đặt câu hỏi mới để làm rõ.",
                        )
                    elif stale and not w.live(c, ns, b, m["topic"]):
                        m["content"] = (
                            "Dữ liệu nguồn đã thay đổi. Hãy hỏi lại trước khi sử dụng câu trả lời cũ."
                        )
                        m["response"] = dict(
                            m["response"],
                            type="insufficient_information",
                            basis="none",
                            verified_scope_label=None,
                            answer=m["content"],
                            issue=None,
                            sources=[],
                            recommended_action="Hỏi lại với nguồn mới.",
                        )
                    else:
                        m["response"] = w.answer(
                            c, ns, b, parts, u, m["id"], b.cid, conversation_id
                        )
                        m["content"] = m["response"]["answer"]
                out.append(m)
            return out

    @api.post("/issues", response_model=s.Issue)
    def report(body: s.Report, u: str = Depends(who), ns: str = Depends(sess)):
        with d.transaction(store, True) as c:
            return w.report(c, ns, catalog, u, body.message_id)

    @api.get("/issues", response_model=list[s.Issue])
    def issues(
        competition_id: str | None = None,
        status: s.Status | None = None,
        u: str = Depends(who),
        ns: str = Depends(sess),
    ):
        with d.transaction(store) as c:
            ids = (
                {r["issue_id"] for r in d.rows(c, d.followers, user_id=u)}
                if u != "organizer"
                else None
            )
            results = [
                w.view(c, r, u)
                for r in d.rows(c, d.issues, session_id=ns)
                if (ids is None or r["id"] in ids)
                and (not competition_id or r["competition_id"] == competition_id)
                and (not status or r["status"] == status)
            ]
            return sorted(results, key=lambda x: x["updated_at"], reverse=True)

    @api.get("/issues/{issue_id}", response_model=s.Issue)
    def detail_issue(issue_id: str, u: str = Depends(who), ns: str = Depends(sess)):
        with d.transaction(store) as c:
            return w.view(c, w.get_issue(c, ns, u, issue_id), u)

    @api.post("/issues/{issue_id}/follow", response_model=s.Issue)
    def follow(issue_id: str, u: str = Depends(who), ns: str = Depends(sess)):
        with d.transaction(store, True) as c:
            r = w.must(d.one(c, d.issues, id=issue_id, session_id=ns))
            if r["status"] not in ("pending", "under_review"):
                w.fail(409, "closed", "Yêu cầu đã đóng.")
            found = (
                c.execute(
                    d.sa.select(d.msgs)
                    .join(d.conv)
                    .where(
                        d.conv.c.user_id == u,
                        d.conv.c.session_id == ns,
                        d.conv.c.competition_id == r["competition_id"],
                        d.msgs.c.topic == r["topic"],
                        d.msgs.c.role == "assistant",
                    )
                    .order_by(d.msgs.c.created_at.desc())
                )
                .mappings()
                .first()
            )
            if not found:
                w.fail(403, "ask_first", "Hãy hỏi về vấn đề trước khi theo dõi.")
            if not r["active_key"] or found["version"] != r["version"]:
                w.fail(409, "outdated", "Cần hỏi lại.")
            if d.one(c, d.followers, issue_id=issue_id, user_id=u):
                return w.view(c, r, u)
            return w.report(c, ns, catalog, u, found["id"])

    @api.patch("/issues/{issue_id}/status", response_model=s.Issue)
    def review(issue_id: str, body: s.Review, u: str = Depends(who), ns: str = Depends(sess)):
        w.organizer(u)
        with d.transaction(store, True) as c:
            r = w.get_issue(c, ns, u, issue_id)
            if r["status"] not in ("pending", "under_review"):
                w.fail(409, "closed", "Yêu cầu đã đóng.")
            d.edit(c, d.issues, issue_id, status=body.status, updated_at=now())
            d.log(c, u, "under_review", issue_id, ns)
            return w.view(c, w.get_issue(c, ns, u, issue_id), u)

    @api.post("/issues/{issue_id}/resolve", response_model=s.Issue)
    def resolve(issue_id: str, body: s.Resolve, u: str = Depends(who), ns: str = Depends(sess)):
        with d.transaction(store, True) as c:
            return w.close(
                c,
                ns,
                catalog,
                u,
                issue_id,
                body.official_answer,
                body.source_ids,
                option_id=body.option_id,
            )

    @api.post("/issues/{issue_id}/reject", response_model=s.Issue)
    def reject(issue_id: str, body: s.Reject, u: str = Depends(who), ns: str = Depends(sess)):
        with d.transaction(store, True) as c:
            return w.close(c, ns, catalog, u, issue_id, body.reason, [], True)

    @api.get("/notifications", response_model=list[s.Notification])
    def notices(u: str = Depends(who), ns: str = Depends(sess)):
        with d.transaction(store) as c:
            return sorted(
                d.rows(c, d.notifications, user_id=u, session_id=ns),
                key=lambda x: x["created_at"],
                reverse=True,
            )

    @api.patch("/notifications/{notification_id}/read", response_model=s.Notification)
    def read(notification_id: str, u: str = Depends(who), ns: str = Depends(sess)):
        with d.transaction(store, True) as c:
            n = w.must(
                d.one(c, d.notifications, id=notification_id, user_id=u, session_id=ns)
            )
            d.edit(c, d.notifications, notification_id, is_read=True)
            return dict(n, is_read=True)

    @api.get(
        "/competitions/{competition_id}/corrections", response_model=list[s.Correction]
    )
    def corrections(competition_id: str, ns: str = Depends(sess)):
        b = w.must(catalog.get(competition_id))
        with d.transaction(store) as c:
            return w.corrections(c, ns, b)

    @api.post("/demo/session", response_model=s.DemoSession)
    def new_session():
        if not demo:
            w.fail(403, "demo_only", "Đã tắt chế độ thử nghiệm.")
        return {"session_id": secrets.token_urlsafe(18)}

    @api.post("/demo/reset")
    def reset(u: str = Depends(who), ns: str = Depends(sess)):
        if not demo:
            w.fail(403, "demo_only", "Đã tắt chế độ thử nghiệm.")
        if ns == d.LEGACY:
            w.fail(400, "session_required", "Chỉ reset được phiên demo hiện tại (thiếu X-Demo-Session).")
        # Any demo role of THIS session may reset it: the scope is the session itself.
        with d.transaction(store, True) as c:
            d.clear(c, ns)
        return {"ok": True, "session_id": ns}

    app.include_router(api)
    return app


app = create_app()
