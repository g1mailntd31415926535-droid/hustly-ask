from contextlib import contextmanager

import sqlalchemy as sa

from .common import now, sig, uid

meta = sa.MetaData()


def key():
    return sa.Column("id", sa.String, primary_key=True)


def col(n, t=sa.String, nullable=False):
    return sa.Column(n, t, nullable=nullable)


def ref(n, target, nullable=False):
    return sa.Column(
        n,
        sa.String,
        sa.ForeignKey(target + ".id", ondelete="CASCADE"),
        nullable=nullable,
        index=True,
    )


def table(name, *fields):
    return sa.Table(name, meta, key(), *fields)


def event():
    return ref("competition_id", "competitions")


def user():
    return ref("user_id", "demo_users")


def issue():
    return ref("issue_id", "issues")


def data():
    return col("payload", sa.JSON)


def created():
    return col("created_at")


competitions = table("competitions", data(), col("version"))
rounds = table("rounds", event(), data())
prizes = table("prizes", event(), data())
updates = table("competition_updates", event(), data())
sources = table("sources", event(), col("authority"), col("version"), data())
chunks = table("document_chunks", ref("source_id", "sources"), col("text"))
facts = table(
    "extracted_facts",
    ref("source_id", "sources"),
    col("topic"),
    col("scope"),
    col("value"),
)
users = table("demo_users", col("role"))
conv = table(
    "conversations",
    user(),
    ref("competition_id", "competitions", True),
    col("title"),
    col("updated_at"),
)
msgs = table(
    "messages",
    ref("conversation_id", "conversations"),
    col("role"),
    col("content"),
    col("topic"),
    col("version"),
    col("response", sa.JSON, True),
    created(),
)
issues = table(
    "issues",
    event(),
    col("topic"),
    col("version"),
    col("status"),
    col("active_key", nullable=True),
    col("title"),
    col("summary"),
    col("priority"),
    col("evidence", sa.JSON),
    col("suggestion", nullable=True),
    col("decision", nullable=True),
    created(),
    col("updated_at"),
    col("resolved_at", nullable=True),
    sa.UniqueConstraint("active_key"),
)
questions = table(
    "issue_questions",
    issue(),
    user(),
    ref("message_id", "messages"),
    col("question"),
    created(),
    sa.UniqueConstraint("message_id"),
)
followers = table(
    "issue_followers",
    issue(),
    user(),
    ref("conversation_id", "conversations", True),
    sa.UniqueConstraint("issue_id", "user_id"),
)
official = table(
    "official_answers",
    issue(),
    col("answer"),
    col("source_ids", sa.JSON),
    user(),
    created(),
    sa.UniqueConstraint("issue_id"),
)
notifications = table(
    "notifications",
    issue(),
    user(),
    ref("conversation_id", "conversations", True),
    col("title"),
    col("body"),
    col("is_read", sa.Boolean),
    created(),
    sa.UniqueConstraint("issue_id", "user_id"),
)
audit = table("audit_logs", user(), col("action"), col("entity"), data(), created())


def add(c, t, **kw):
    kw.setdefault("id", uid())
    c.execute(t.insert().values(**kw))
    return kw


def one(c, t, **kw):
    return c.execute(sa.select(t).filter_by(**kw)).mappings().first()


def rows(c, t, **kw):
    return c.execute(sa.select(t).filter_by(**kw)).mappings().all()


def edit(c, t, id, **kw):
    c.execute(t.update().where(t.c.id == id).values(**kw))


def log(c, u, action, entity, **kw):
    add(c, audit, user_id=u, action=action, entity=entity, payload=kw, created_at=now())


def engine(url):
    if url.startswith("sqlite"):
        e = sa.create_engine(
            url,
            connect_args={"check_same_thread": False, "timeout": 25},
            **({"poolclass": sa.pool.StaticPool} if ":memory:" in url else {}),
        )

        @sa.event.listens_for(e, "connect")
        def setup(db, _):
            db.execute("PRAGMA foreign_keys=ON")
            db.execute("PRAGMA busy_timeout=25000")
    else:
        e = sa.create_engine(url, pool_pre_ping=True)
    return e


@contextmanager
def transaction(e, write=False):
    with e.begin() as c:
        if write:
            if e.dialect.name == "sqlite":
                c.exec_driver_sql("BEGIN IMMEDIATE")
            elif e.dialect.name == "postgresql":
                c.exec_driver_sql("SELECT pg_advisory_xact_lock(4185009)")
        yield c


def seed(e, catalog):
    meta.create_all(e)
    with transaction(e, True) as c:
        for u in ["participant_a", "participant_b", "organizer"]:
            if not one(c, users, id=u):
                add(c, users, id=u, role=u.split("_")[0])
        for cid, b in catalog.items():
            item = b.item
            version = sig([item, b.evidence, b.facts])
            old = one(c, competitions, id=cid)
            if old and old["version"] == version:
                continue
            header = {
                k: v
                for k, v in item.items()
                if k not in ("rounds", "prizes", "updates")
            }
            if old:
                edit(c, competitions, cid, payload=header, version=version)
                for t in (rounds, prizes, updates, sources):
                    c.execute(t.delete().where(t.c.competition_id == cid))
            else:
                add(c, competitions, id=cid, payload=header, version=version)
            for t, field in [
                (rounds, "rounds"),
                (prizes, "prizes"),
                (updates, "updates"),
            ]:
                for obj in item[field]:
                    add(c, t, id=obj.get("id", uid()), competition_id=cid, payload=obj)
            for sid, s in b.evidence.items():
                add(
                    c,
                    sources,
                    id=sid,
                    competition_id=cid,
                    authority=s["type"],
                    version=sig(s),
                    payload=s,
                )
            for t, content in [(chunks, b.chunks), (facts, b.facts)]:
                if content:
                    c.execute(t.insert(), [dict(id=uid(), **obj) for obj in content])


def clear(c):
    for t in (audit, notifications, official, followers, questions, issues, msgs, conv):
        c.execute(t.delete())
