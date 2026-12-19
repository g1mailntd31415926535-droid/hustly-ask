"""Rebuild the whitelisted public snapshot from the three supplied ZIPs and booklet.

The booklet is passed explicitly with its version label (no glob / file-order
dependence, no hard-coded deadline). Later corrections (e.g. Booklet Final) are NOT
merged here: they live as sourced, structured overlays in data/*_manual.json, which
supersede only the listed fields and keep the old value as history.

    python ingest.py <zip-folder> --booklet "<path to booklet.pdf>" --booklet-label "Booklet (bản 16/12)"
"""

import argparse
import csv
import html
import io
import json
import re
import zipfile
from pathlib import Path
from urllib.parse import urlsplit

import fitz

from app.common import HACK, norm, redact, stamp
from app.index import scrub
from app.schema import Competition


def read_zip(root, stem, suffix):
    choices = sorted(root.glob(stem + "*.zip"))
    file = next((p for p in choices if "(1)" in p.name), choices[0])
    with zipfile.ZipFile(file) as z:
        path = next(n for n in z.namelist() if n.endswith(suffix))
        return z.read(path).decode("utf-8-sig")


def text(s):
    v = html.unescape(re.sub("<[^>]+>", " ", s or ""))
    v = re.split(
        r"(?i)thông tin liên hệ|vui lòng liên hệ|hotline|\b(?:mr|mrs|ms)\.|liên hệ[:：]|\bcontact (?:us|person|information)|PGS[.]|ban liên lạc|điện thoại[:：]|fanpage[:：]|e-?mail[:：]",
        v,
    )[0]
    return " ".join(redact(v).split())


def link(s):
    if not s:
        return None
    u = urlsplit(s)
    if (
        u.scheme != "https"
        or not u.hostname
        or u.username
        or u.password
        or u.query
        or u.fragment
    ):
        return None
    if re.search(r"(?i)token|session|@|%40|/profile/", s):
        return None
    return s


def stage(r):
    if re.search(
        r"\b(registration|application|dang ky|dang ki|nhan don)\b", norm(r["name"])
    ):
        return "registration"
    if re.search(r"\b(submission|nhan bai|nop bai)\b", norm(r["name"])):
        return "submission"
    return "other"


def extract(x):
    regs = [r for r in x["rounds"] if stage(r) == "registration"]
    reg = regs[0]["endDate"] if len(regs) == 1 else None
    rounds = [
        dict(
            id=r["id"],
            name=text(r["name"]),
            description=text(r.get("description")),
            start_date=r["startDate"],
            end_date=r["endDate"],
            submission_deadline=r.get("submissionCloseAt")
            if r.get("submissionEnabled")
            else None,
        )
        for r in x["rounds"]
    ]
    prizes = [
        dict(name=text(p.get("name")), description=text(p.get("description")))
        for p in x["prizeInfo"] or []
    ]
    updates = [
        dict(
            id=u["id"],
            title=text(u["title"]),
            body=text(u["body"]),
            created_at=u["createdAt"],
        )
        for u in x.get("updates") or []
    ]
    cats = [
        c["name"]
        for g in x["categories"]
        for c in [g["parent"], *g.get("child", [])]
        if c
    ]
    obj = Competition(
        id=x["id"],
        name=text(x["name"]),
        description=text(x["description"]),
        host_name=text(x["hostName"]),
        type=x["type"],
        status=x["status"],
        location=(x["location"] or {}).get("name"),
        cover_url=link(x.get("coverImgLink")),
        logo_url=link(x.get("previewImgLink")),
        start_date=x["startDate"],
        end_date=x["endDate"],
        registration_deadline=reg,
        registration_url=link(x.get("registrationUrl")),
        min_team_size=x["minTeamSize"],
        max_team_size=x["maxTeamSize"],
        participant_count=x["totalParticipants"] or 0,
        categories=cats,
        rounds=rounds,
        prizes=prizes,
        updates=updates,
    ).model_dump(mode="json")
    return dict(
        item=obj,
        url="https://www.hustlyspace.com/c/" + x["shortCode"]
        if x.get("shortCode")
        else None,
        participants=x["participantType"],
        pool_deadline=x["poolDeadline"],
        method=x["registrationMethod"],
        updated=x["updatedAt"],
        terms=text(x.get("termAndConditions")),
        rules={
            r["id"]: [text(t) for t in r.get("rules") or [] if isinstance(t, str)]
            for r in x["rounds"]
        },
        pages=[],
    )


def pages(pdf, label=None):
    # scrub(): never keep shared demo-account credentials (booklet p.12) in the snapshot.
    with fitz.open(pdf) as doc:
        return [
            dict(
                {"page": p.number + 1, "text": scrub(text(p.get_text()))},
                **({"title": label} if label else {}),
            )
            for p in doc
            if p.get_text().strip()
        ]


def main(root, booklet=None, label=None):
    ids = {
        r["id"]
        for r in csv.DictReader(
            io.StringIO(read_zip(root, "hustly_crawl", "all/competitions_full.csv"))
        )
    }
    old = json.loads(
        read_zip(root, "hustly_research_phase2", "03_COMPETITIONS_CLEAN.json")
    )["items"]
    fresh = {
        x["id"]: x
        for x in json.loads(
            read_zip(
                root,
                "hustly_research_phase3",
                "live_page0_sanitized_2026-12-18_1355.json",
            )
        )["items"]
    }
    assert len({x["id"] for x in old}) == len(old) == 204 and all(
        x["id"] in ids for x in old
    )
    assert sum(len(x["rounds"]) for x in old) == 895
    assert sum(x["registrationMethod"] == "external_form" for x in old) == 201
    data = []
    for x in sorted(old, key=lambda x: x["id"] != HACK):
        y = fresh.get(x["id"])
        if y and stamp(y["updatedAt"]) >= stamp(x["updatedAt"]):
            for k in [
                "totalParticipants",
                "status",
                "updatedAt",
                "minTeamSize",
                "maxTeamSize",
                "registrationUrl",
                "startDate",
                "endDate",
                "poolDeadline",
            ]:
                if y.get(k) is not None:
                    x[k] = y[k]
            newer = {r["id"]: r for r in y["rounds"]}
            for r in x["rounds"]:
                if r["id"] in newer:
                    r.update({k: v for k, v in newer[r["id"]].items() if v is not None})
        e = extract(x)
        if x["id"] == HACK and booklet:
            e["pages"] = pages(booklet, label)
        data.append(e)
    Path("data").mkdir(exist_ok=True)
    Path("data/public.json").write_text(
        json.dumps(data, ensure_ascii=False, indent=1), encoding="utf8"
    )
    print(
        "Baseline 204 / 895 / 201. Phase III overlap:",
        len(fresh.keys() & {x["id"] for x in old}),
        "PDF pages:",
        len(data[0]["pages"]),
        "| booklet:",
        label or "(none)",
    )


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("folder", type=Path)
    p.add_argument("--booklet", type=Path, help="exact booklet PDF for HACK@HUSTLY")
    p.add_argument("--booklet-label", default=None, help='e.g. "Booklet (bản 16/12)"')
    a = p.parse_args()
    main(a.folder, a.booklet, a.booklet_label)
