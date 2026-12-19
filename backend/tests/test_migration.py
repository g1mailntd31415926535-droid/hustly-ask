"""An existing DB created by the previous build (no session columns) must start
without errors, keep its rows in the `legacy` namespace and stay isolated from new
demo sessions. Uses a temporary DB only."""

import sqlalchemy as sa
from fastapi.testclient import TestClient

from app import db as d
from app.common import HACK, now, sig
from app.main import create_app

NEW = {"session_id", "scope", "scope_label", "brief"}
API = "/api/v1"


def old_schema(url):
    meta = sa.MetaData()
    for t in d.meta.sorted_tables:
        sa.Table(t.name, meta, *[c._copy() for c in t.columns if c.name not in NEW])
    e = sa.create_engine(url)
    meta.create_all(e)
    with e.begin() as c:
        c.execute(meta.tables["demo_users"].insert().values(id="participant_a", role="participant"))
        c.execute(
            meta.tables["conversations"].insert().values(
                id="old-conv", user_id="participant_a", competition_id=None, title="cũ", updated_at=now()
            )
        )
    e.dispose()


def test_old_db_upgrades_into_legacy(tmp_path):
    url = "sqlite:///" + str(tmp_path / "old.db")
    old_schema(url)
    with TestClient(create_app(url, True)) as c:
        cols = {x["name"] for x in sa.inspect(c.app.state.engine).get_columns("issues")}
        assert NEW <= cols
        legacy = {"X-Demo-User": "participant_a"}
        session = {**legacy, "X-Demo-Session": "fresh-session-01"}
        assert [x["id"] for x in c.get(API + "/conversations", headers=legacy).json()] == ["old-conv"]
        assert c.get(API + "/conversations", headers=session).json() == []
        org = {"X-Demo-User": "organizer", "X-Demo-Session": "fresh-session-01"}
        assert c.post(API + "/demo/reset", headers=org).status_code == 200
        assert len(c.get(API + "/conversations", headers=legacy).json()) == 1
        # Legacy issues keep their original active key formula.
        from app.workflow import active

        assert active("legacy", HACK, "due") == sig([HACK, "due"])
    # Second start on the upgraded DB is a no-op.
    with TestClient(create_app(url, True)) as c:
        assert c.get(API + "/health").json()["status"] == "ok"
