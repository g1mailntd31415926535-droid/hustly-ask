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


LEGACY = "legacy"


def session():
    # Demo session namespace. Rows written before sessions existed stay in "legacy".
    return sa.Column(
        "session_id", sa.String, nullable=False, server_default=LEGACY, index=True
    )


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
    session(),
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
    session(),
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
    col("scope", nullable=True),
    col("scope_label", nullable=True),
    col("brief", nullable=True),
    col("options", sa.JSON, True),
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
    session(),
    issue(),
    user(),
    ref("conversation_id", "conversations", True),
    col("title"),
    col("body"),
    col("is_read", sa.Boolean),
    created(),
    sa.UniqueConstraint("issue_id", "user_id"),
)
audit = table(
    "audit_logs", session(), user(), col("action"), col("entity"), data(), created()
)
# Events an organizer added inside one demo session (never written to Hustly itself).
hosted = table("hosted_events", session(), col("created_by"), data(), created())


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


def log(c, u, action, entity, sess=LEGACY, **kw):
    add(
        c,
        audit,
        session_id=sess,
        user_id=u,
        action=action,
        entity=entity,
        payload=kw,
        created_at=now(),
    )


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


def migrate(e):
    """Additive, idempotent upgrade of an existing DB created by an older build:
    add missing columns (session_id defaults to 'legacy'). Never drops or rewrites data.
    Undo: restore the DB file backup; old builds ignore the extra columns."""
    insp = sa.inspect(e)
    names = set(insp.get_table_names())
    with e.begin() as c:
        for t in meta.sorted_tables:
            if t.name not in names:
                continue
            have = {x["name"] for x in insp.get_columns(t.name)}
            for column in t.columns:
                if column.name in have:
                    continue
                ddl = "ALTER TABLE %s ADD COLUMN %s %s" % (
                    t.name,
                    column.name,
                    column.type.compile(e.dialect),
                )
                if column.server_default is not None:
                    ddl += " NOT NULL DEFAULT '%s'" % column.server_default.arg
                c.exec_driver_sql(ddl)
                if column.index:
                    c.exec_driver_sql(
                        "CREATE INDEX IF NOT EXISTS ix_%s_%s ON %s (%s)"
                        % (t.name, column.name, t.name, column.name)
                    )


FACT_COLUMNS = {"topic", "scope", "value", "source_id"}


def seed(e, catalog):
    meta.create_all(e)
    migrate(e)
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
                    keep = FACT_COLUMNS if t is facts else {"source_id", "text"}
                    c.execute(
                        t.insert(),
                        [
                            dict(id=uid(), **{k: v for k, v in obj.items() if k in keep})
                            for obj in content
                        ],
                    )


def clear(c, sess):
    """Delete demo data of exactly one session. Never touches another session."""
    issue_ids = sa.select(issues.c.id).where(issues.c.session_id == sess)
    conv_ids = sa.select(conv.c.id).where(conv.c.session_id == sess)
    c.execute(audit.delete().where(audit.c.session_id == sess))
    c.execute(notifications.delete().where(notifications.c.issue_id.in_(issue_ids)))
    c.execute(notifications.delete().where(notifications.c.session_id == sess))
    for t in (official, followers, questions):
        c.execute(t.delete().where(t.c.issue_id.in_(issue_ids)))
    c.execute(questions.delete().where(questions.c.message_id.in_(
        sa.select(msgs.c.id).where(msgs.c.conversation_id.in_(conv_ids))
    )))
    c.execute(followers.delete().where(followers.c.conversation_id.in_(conv_ids)))
    c.execute(issues.delete().where(issues.c.session_id == sess))
    c.execute(msgs.delete().where(msgs.c.conversation_id.in_(conv_ids)))
    c.execute(conv.delete().where(conv.c.session_id == sess))
    added = [r["id"] for r in rows(c, hosted, session_id=sess)]
    c.execute(hosted.delete().where(hosted.c.session_id == sess))
    if added:
        c.execute(competitions.delete().where(competitions.c.id.in_(added)))
