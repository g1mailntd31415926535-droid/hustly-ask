"""Keep facts attached to immutable evidence. Never compare different rounds or fact keys."""

import collections
import json
import math
import re
from datetime import datetime
from pathlib import Path

from .common import TZ, norm, show, sig, stamp

TITLES = {
    "due": "Hạn nộp bài chính xác là khi nào?",
    "registration": "Hạn đăng ký tham gia là khi nào?",
    "register": "Cách đăng ký tham gia như thế nào?",
    "format": "Cần nộp những tài liệu gì?",
    "method": "Nộp bài ở đâu và bằng cách nào?",
    "team": "Mỗi đội có bao nhiêu thành viên?",
    "code": "Có bắt buộc lập trình không?",
    "video": "Video được dài tối đa bao lâu?",
    "memo": "Founder Memo có yêu cầu gì?",
    "speaker": "Ai là diễn giả?",
    "host": "Ai là ban tổ chức?",
    "place": "Địa điểm và hình thức tham dự là gì?",
    "fee": "Lệ phí tham gia là bao nhiêu?",
    "prize": "Cơ cấu giải thưởng thế nào?",
    "certificate": "Thí sinh có được cấp chứng nhận tham gia không?",
    "time": "Các vòng thi diễn ra khi nào?",
    "result": "Khi nào công bố kết quả?",
    "demo": "Demo Day diễn ra khi nào?",
    "rubric": "Tiêu chí chấm điểm là gì?",
    "eligibility": "Ai được tham gia?",
    "prototype": "Yêu cầu của prototype là gì?",
    "pool": "Hạn ghép đội là khi nào?",
    "kickoff": "Kickoff diễn ra khi nào?",
    "repo": "Có phải nộp repo không?",
    "about": "Nội dung cuộc thi là gì?",
    "judges": "Ai là giám khảo?",
    "duration": "Thời gian thực hiện bài thi là bao lâu?",
    "presentation": "Thời lượng trình bày ở Demo Day là bao lâu?",
    "ownership": "Quyền sở hữu sản phẩm thuộc về ai?",
    "directions": "Đề bài có những hướng nào?",
    "folder": "Thư mục nộp bài cần đặt tên và chia sẻ thế nào?",
    "edit": "Có được sửa link hoặc thay file sau khi đã nộp không?",
    "slides": "Pitch deck được tối đa bao nhiêu slide?",
    "penalty.slides": "Vượt số slide quy định có bị trừ điểm không?",
    "penalty.late": "Nộp muộn có bị trừ điểm hoặc chế tài không?",
    "penalty": "Trường hợp nào bị trừ điểm hoặc chế tài?",
    "late": "Bài nộp sau hạn có được tiếp nhận không?",
    "late.exception": "Có được xin ngoại lệ nộp muộn không?",
}

# Narrow decision scopes. A BTC decision only ever applies to exactly one of these.
SCOPES = {
    "due": ("due.submission", "Hạn nộp bài"),
    "registration": ("due.registration", "Hạn đăng ký"),
    "late": ("due.late_policy", "Bài nộp sau hạn"),
    "late.exception": ("due.late_exception", "Xin ngoại lệ nộp muộn"),
    "format": ("submission.required_files", "Hồ sơ cần nộp"),
    "method": ("submission.method", "Cách nộp bài"),
    "folder": ("submission.folder", "Đặt tên và chia sẻ thư mục nộp bài"),
    "edit": ("submission.edit_after_submit", "Sửa link/thay file sau khi nộp"),
    "slides": ("pitch.slide_limit", "Số slide của pitch deck"),
    "penalty.slides": ("penalty.slide_limit", "Trừ điểm khi vượt số slide"),
    "penalty.late": ("penalty.late", "Trừ điểm/chế tài khi nộp muộn"),
    "penalty": ("penalty.other", "Trừ điểm/chế tài"),
    "video": ("video.duration", "Thời lượng video"),
    "presentation": ("pitch.duration", "Thời gian trình bày Demo Day"),
    "team": ("team.size", "Số thành viên mỗi đội"),
    "memo": ("submission.memo", "Yêu cầu Founder Memo"),
    "prototype": ("submission.prototype", "Yêu cầu prototype"),
    "repo": ("submission.repo", "Yêu cầu repo"),
}


def scope_of(k, b=None):
    """(scope id, Vietnamese label) for a stored topic key `topic[:round]`."""
    topic, _, rnd = (k or "").partition(":")
    if topic in ("other", "chat", "discovery", ""):
        return None, None
    sid, label = SCOPES.get(topic, (topic, (TITLES.get(topic) or topic).rstrip("?")))
    if rnd and b is not None and rnd in b.scopes:
        label += " (" + b.scopes[rnd] + ")"
    return sid, label


def load_evidence(folder):
    """Prepared evidence registries (data/evidence/*.json, built offline by
    tools/evidence/build-evidence.mjs): real images + verbatim quotes per source."""
    out = {}
    for f in sorted(Path(folder).glob("*.json")):
        r = json.loads(f.read_text(encoding="utf8"))
        out.setdefault(r["competition_id"], []).append(r)
    return out


def _flat(s):
    return re.sub(r"\s+", " ", s or "").strip()


def load_overlays(folder):
    """Structured, sourced corrections per competition (data/*_manual.json)."""
    out = {}
    for f in sorted(Path(folder).glob("*_manual.json")):
        o = json.loads(f.read_text(encoding="utf8"))
        out[o["competition_id"]] = o
    return out


def scrub(text):
    """Never index shared demo-account credentials or login hints from booklets."""
    text = re.sub(
        r"(?is)(?:support\s+)*organizer demo accounts.*?(?=q&a|$)", "[đã lược phần tài khoản demo] ", text
    )
    text = re.sub(r"(?is)\+\s*\[số\].*?@(?=\s|$)", "", text)
    text = re.sub(r"(?i)\b(?:MK|mật khẩu|password|pass)\s*[:：]\s*\S+", "[ẩn]", text)
    return re.sub(r"(?i)\b\w*hustlytest\w*(?:\[số\])?@?", "[ẩn]", text)


def clause(text, pattern, limit=320):
    """Shortest sentence containing `pattern`, cut before an unrelated time phrase."""
    for part in re.split(r"(?<=[.!?])\s+|(?<=\s)(?=\d\s+[A-ZĐ])", text):
        if re.search(pattern, norm(part)):
            part = re.split(r"(?i)\s+(?:trước|before|lúc)\s+\d{1,2}[:h]\d{2}", part)[0]
            part = part.strip()
            return part[:limit] + (" …" if part and not part.endswith((".", "…")) else "")
    return None

STOPWORDS = set(
    "la gi co duoc toi minh em cho hoi a ah ban nao the se tai sao nhung nay "
    "khong cua ve va thi nhu vay de hay mot cac trong den voi is how who what "
    "it a an in to when are do does can we our my the for of on".split()
)


def tokens(s):
    # Distinguish uppercase "AI" (Artificial Intelligence) from Vietnamese pronoun "ai" ("who")
    s_marked = re.sub(r"\bAI\b", " artificial_intelligence ", s)
    n = norm(s_marked)
    for exp, word in [
        ("deadline|han chot|han cuoi|het han|chot bai|dong cong|nua dem", " han "),
        ("submit|submission|gui bai|nop san pham|gui san pham|turn in|nop bai", " nop_bai "),
        ("dang ki|dang ky|registration|register|sign up|nop don|apply", " dang_ky "),
        ("coding|lap trinh|viet code|no code|nocode", " code "),
        ("speaker|dien gia|khach moi", " dien_gia "),
        ("btc|ban to chuc|organizer|organiser|organizes|host", " ban_to_chuc "),
        ("team|nhom|group|thanh vien|solo|ca nhan", " doi "),
        ("award|awards|prize|prizes|giai thuong|phan thuong|tien thuong", " giai_thuong "),
        ("certificate|giay chung nhan|chung nhan", " chung_nhan "),
        ("criteria|rubric|tieu chi|trong so|cham diem|tinh diem|judging", " tieu_chi "),
        ("schedule|timeline|timetable|lich trinh", " lich_trinh "),
        ("deliverable|deliverables|tai lieu|ho so", " ho_so "),
        ("fee|fees|le phi|mat phi|ton tien|mat tien|mien phi|cost", " le_phi "),
        ("online|truc tuyen|offline|truc tiep|location|venue|dia diem", " dia_diem "),
    ]:
        n = re.sub(r"\b(?:" + exp + r")\b", word, n)
    return [t for t in n.split() if t not in STOPWORDS]


def char_ngrams(s, size=3):
    clean = norm(s).replace(" ", "_")
    if len(clean) < size:
        return collections.Counter([clean] if clean else [])
    return collections.Counter(
        clean[i : i + size] for i in range(len(clean) - size + 1)
    )


def semantic_similarity(q1, q2):
    """Lightweight language-agnostic lexical + character-trigram similarity for clustering."""
    t1, t2 = set(tokens(q1)), set(tokens(q2))
    if not t1 or not t2:
        return 0.0
    tok_cos = len(t1 & t2) / math.sqrt(len(t1) * len(t2))
    g1, g2 = char_ngrams(q1), char_ngrams(q2)
    shared = sum(min(g1[k], g2[k]) for k in g1.keys() & g2.keys())
    norm1 = math.sqrt(sum(v * v for v in g1.values()))
    norm2 = math.sqrt(sum(v * v for v in g2.values()))
    g_cos = shared / max(1e-9, norm1 * norm2)
    return 0.65 * tok_cos + 0.35 * g_cos


class Search:
    """Hybrid BM25 + concept cosine + character 3-gram similarity.
    Optional multilingual dense reranking for the same candidate set."""

    def __init__(self, docs):
        self.docs = docs
        self.tf = [collections.Counter(tokens(t)) for t in docs]
        self.grams = [char_ngrams(t) for t in docs]
        self.gram_norms = [
            math.sqrt(sum(v * v for v in g.values())) or 1.0 for g in self.grams
        ]
        self.df = collections.Counter(w for d in self.tf for w in d)
        self.n = len(docs)
        self.avg = sum(sum(d.values()) for d in self.tf) / max(self.n, 1) or 1
        self.vec = None

    def rank(self, q, model=None):
        words = set(tokens(q))
        qg = char_ngrams(q)
        qg_norm = math.sqrt(sum(v * v for v in qg.values())) or 1.0
        rank = []
        if model is not None:
            if self.vec is None:
                self.vec = model.encode(self.docs, normalize_embeddings=True)
            dense = self.vec @ model.encode(q, normalize_embeddings=True)
        for i, d in enumerate(self.tf):
            overlap = words & d.keys()
            bm = sum(
                math.log(1 + (self.n - self.df[w] + 0.5) / (self.df[w] + 0.5))
                * d[w]
                * 2.4
                / (d[w] + 1.4 * (0.25 + 0.75 * sum(d.values()) / self.avg))
                for w in overlap
            )
            cos = len(overlap) / math.sqrt(max(1, len(words) * len(d)))
            dg = self.grams[i]
            g_shared = sum(min(qg[k], dg[k]) for k in qg.keys() & dg.keys())
            g_cos = g_shared / (qg_norm * self.gram_norms[i])
            score = 0.48 * bm / (1 + bm) + 0.36 * cos + 0.16 * g_cos
            if model is not None:
                score = 0.5 * score + 0.5 * float(dense[i])
            rank.append((score, i))
        return sorted(rank, reverse=True)


def dates(s, year):
    # Handles "21:00 ngày 19/12", "19/12 23:59" and ISO timestamps from separate structured fields.
    d = r"(?<!\d)(\d{1,2})/(\d{1,2})(?:/(\d{4}))?"
    t = r"(?<!\d)(\d{1,2})[:h](\d{2})"
    for k, pat in enumerate(
        [t + r"\s*(?:ngày|[-–—,])?\s*" + d, d + r"\s*(?:lúc|[-–—,])?\s*" + t]
    ):
        for m in re.finditer(pat, s, re.I):
            h, mi, day, mo, y = (
                m.groups() if not k else (*m.groups()[3:], *m.groups()[:3])
            )
            try:
                yield datetime(
                    int(y or year), int(mo), int(day), int(h), int(mi), tzinfo=TZ
                ).isoformat()
            except ValueError:
                continue


class Book:
    def __init__(self, entry, overlay=None, evidence=None):
        self.item = e = entry["item"]
        self.overlay = overlay or {}
        self.raw = {}
        self.locator = {}
        self.kinds = {}
        self.media = {}
        self.history = collections.defaultdict(list)
        self.superseded = []
        self.evidence = {}
        self.chunks = []
        self.facts = []
        self.by = collections.defaultdict(list)
        self.url = entry.get("url")
        self.updated = entry.get("updated")
        self.year = stamp(e["end_date"] or e["start_date"] or self.updated).year
        self.cid = e["id"]
        self.scopes = {}
        self.participants = entry.get("participants", [])
        self.search_text = norm(
            " ".join(
                [
                    e["name"],
                    e["host_name"],
                    e["type"],
                    e["location"] or "",
                    *e["categories"],
                    *self.participants,
                ]
            )
        )

        def info(k, label, v, excerpt=None):
            if v is not None and str(v).strip():
                self.put(k, v, self.src("metadata", label, excerpt or str(v)))

        info("host", "Ban tổ chức", e["host_name"])
        info("about", "Giới thiệu", e["description"])
        info("place", "Địa điểm ghi trong danh mục", e["location"])
        info("eligibility", "Nhóm đối tượng", ", ".join(self.participants))
        if e["registration_url"]:
            info("register", "Liên kết đăng ký công khai", e["registration_url"])
        if entry.get("pool_deadline"):
            info(
                "pool",
                "Mốc đóng pool ghép đội",
                stamp(entry["pool_deadline"]).isoformat(),
            )
        lo, hi = e["min_team_size"], e["max_team_size"]
        if lo and hi and hi >= lo:
            info("team", "Quy mô đội", f"{lo}–{hi}")
        if e["prizes"]:
            prize_text = " • ".join(
                p["name"] + " " + p["description"] for p in e["prizes"]
            )
            prize_sid = self.src("metadata", "Giải thưởng", prize_text)
            self.put("prize", prize_text, prize_sid)
            if re.search(
                r"certificate|chứng nhận|chung nhan", norm(prize_text)
            ):
                self.put(
                    "certificate",
                    "Có Certificate of Participation (chứng nhận tham gia) cho tất cả đội thi theo mục Giải thưởng.",
                    prize_sid,
                )
        targets = [r for r in e["rounds"] if r["submission_deadline"]]
        self.default = targets[0]["id"] if len(targets) == 1 else "event"
        for r in e["rounds"]:
            rid = r["id"]
            rn = r["name"]
            n = norm(rn)
            self.scopes[rid] = rn
            span = (
                rn
                + " • "
                + " – ".join(show(r[f]) for f in ["start_date", "end_date"] if r[f])
            )
            sid = self.src("round", rn, span + " (giờ Việt Nam)", identity=rid)
            self.put("time", span, sid, rid)
            if "demo day" in n:
                self.put("demo", span, sid, rid)
            if "kickoff" in n or "kick off" in n:
                self.put("kickoff", span, sid, rid)
            if r["end_date"] and re.search(
                r"\b(registration|application|dang ky|dang ki|nhan don)\b", n
            ):
                self.put("registration", stamp(r["end_date"]).isoformat(), sid, rid)
            if r["submission_deadline"]:
                self.put(
                    "due",
                    stamp(r["submission_deadline"]).isoformat(),
                    self.src(
                        "settings",
                        rn + " • Cấu hình đóng bài",
                        "submissionCloseAt = "
                        + r["submission_deadline"]
                        + " · "
                        + show(r["submission_deadline"])
                        + " (UTC+7)",
                        identity=rid,
                    ),
                    rid,
                )
            elif r["end_date"] and re.search(
                r"\b(submission period|nhan bai|nop bai|submission round)\b", n
            ):
                self.put("due", stamp(r["end_date"]).isoformat(), sid, rid)
            if r["description"]:
                self.parse(
                    r["description"],
                    self.src(
                        "round_description",
                        rn + " • Mô tả",
                        r["description"],
                        identity=rid,
                    ),
                    rid,
                )
            for rule in entry.get("rules", {}).get(rid, []):
                self.parse(rule, self.src("rule", rn + " • Thể lệ", rule), rid)
        if entry.get("terms"):
            self.parse(entry["terms"], self.src("terms", "Điều lệ", entry["terms"]))
        for u in e["updates"]:
            sid = self.src(
                "update",
                u["title"],
                u["body"],
                updated=u["created_at"],
                identity=u["id"],
            )
            self.parse(u["body"], sid)
        base_title = self.overlay.get("base_document", {}).get("title")
        for p in entry["pages"]:
            if p.get("superseded"):
                continue
            body = scrub(p["text"])
            sid = self.src(
                "booklet",
                p.get("title", base_title or "Booklet đã cung cấp") + " • tr. " + str(p["page"]),
                body,
                p["page"],
                p.get("updated_at"),
            )
            self.parse(body, sid, p.get("round_id"))
        self.apply_overlay()
        for reg in evidence or []:
            self.attach_media(reg)
        self.search = Search(
            [
                self.evidence[c["source_id"]]["title"] + " " + c["text"]
                for c in self.chunks
            ]
        )

    def round_id(self, name):
        if not name:
            return "event"
        return next((k for k, v in self.scopes.items() if norm(v) == norm(name)), "event")

    def apply_overlay(self):
        """Apply explicit document versions: only the listed superseded field values of
        the older document are dropped (kept as history); everything else stays."""
        o = self.overlay
        if not o:
            return
        old_title = o.get("base_document", {}).get("title", "")
        for rule in o.get("superseded", []):
            pages = set(rule.get("pages", []))
            for f in list(self.by.get(rule["topic"], [])):
                ev = self.evidence[f["source_id"]]
                if (
                    ev["type"] == "booklet"
                    and ev["page"] in pages
                    and ev["title"].startswith(old_title)
                    and stamp(f["value"]) == stamp(rule["value"])
                ):
                    self.by[rule["topic"]].remove(f)
                    self.facts.remove(f)
                    self.superseded.append(dict(f, field=rule["field"]))
        by_id = {}
        for s in o.get("sources", []):
            by_id[s["id"]] = self.src(
                s.get("type", "booklet"),
                s["title"],
                o.get("excerpt_prefix", "") + s["summary"],
                (s.get("pages") or [None])[0],
                s.get("published"),
                identity=s["id"],
            )
        newer = set()
        for f in o.get("facts", []):
            self.put(f["topic"], f["value"], by_id[f["source"]], self.round_id(f.get("round")))
            newer.add((f["topic"], norm(str(f["value"]))))
        # The newer document version restates these facts: it becomes the only
        # representative; identical values from the older booklet are not shown as
        # separate evidence (changed values are handled by `superseded` above).
        for topic, val in newer:
            for f in list(self.by.get(topic, [])):
                ev = self.evidence[f["source_id"]]
                if (
                    ev["type"] == "booklet"
                    and old_title
                    and ev["title"].startswith(old_title)
                    and norm(str(f["value"])) == val
                ):
                    self.by[topic].remove(f)
                    self.facts.remove(f)
        for h in o.get("history", []):
            self.history[h["topic"]].append({k: v for k, v in h.items() if k != "topic"})

    def attach_media(self, reg):
        """Attach prepared evidence to the live sources it was captured from. Each item
        is re-checked against the data loaded now: a web quote must still appear in the
        source text, a PDF item must come from the exact document file (sha256) that the
        overlay names. Anything else is kept but marked stale, never shown as current."""
        docs = reg.get("documents", {})
        known = {x["id"]: x for x in self.overlay.get("documents", [])}
        for sid, loc in self.locator.items():
            found = []
            for it in reg.get("items", []):
                want = it.get("locator") or {}
                if (want.get("type"), want.get("identity")) != loc:
                    continue
                doc = docs.get(it.get("document") or "", {})
                status = "ok" if it.get("status") == "ok" else "missing"
                if status == "ok" and it["kind"] == "web":
                    if _flat(it["quote"]) not in _flat(self.raw.get(sid)):
                        status = "stale"
                elif status == "ok" and it["kind"] == "pdf":
                    if (known.get(it["document"]) or {}).get("sha256") != it.get("document_sha256"):
                        status = "stale"
                found.append(
                    dict(
                        id=it["id"],
                        kind=it["kind"],
                        label=it.get("label"),
                        primary=bool(it.get("primary", True)),
                        status=status,
                        quote=it.get("quote") if status != "missing" else None,
                        quote_origin=it.get("quote_origin"),
                        page=it.get("page"),
                        image_url=it.get("image") if status != "missing" else None,
                        width=it.get("width"),
                        height=it.get("height"),
                        highlights=it.get("highlights") or [],
                        captured_at=it.get("captured_at"),
                        source_url=it.get("source_url") or doc.get("url"),
                        document_title=doc.get("title"),
                        document_version=doc.get("version"),
                    )
                )
            if found:
                found.sort(key=lambda x: (not x["primary"], x["status"] != "ok"))
                self.media[sid] = found

    def src(self, typ, title, txt, page=None, updated=None, identity=""):
        sid = sig([self.cid, typ, title, txt, page, identity, updated])
        self.raw.setdefault(sid, txt)
        self.locator.setdefault(sid, (typ, identity or None))
        # How far the excerpt can be trusted as the source's wording (kept outside
        # self.evidence so source versions do not change): summary = structured
        # cross-check, pdf_text = text extracted from a PDF, source_text = as published.
        self.kinds.setdefault(
            sid,
            "summary"
            if identity and any(x["id"] == identity for x in self.overlay.get("sources", []))
            else "pdf_text"
            if typ == "booklet"
            else "source_text",
        )
        if sid not in self.evidence:
            self.evidence[sid] = dict(
                id=sid,
                type=typ,
                title=title,
                url=None if typ == "booklet" else self.url,
                page=page,
                excerpt=txt[:1200],
                value=None,
                updated_at=updated or (None if typ == "booklet" else self.updated),
            )
            for pos in range(0, len(txt), 440):
                self.chunks.append(dict(source_id=sid, text=txt[pos : pos + 540]))
        return sid

    def put(self, key, val, sid, scope="event", excerpt=None):
        f = dict(topic=key, value=str(val), source_id=sid, scope=scope)
        if excerpt:
            f["excerpt"] = excerpt
        if f not in self.by[key]:
            self.by[key].append(f)
            self.facts.append(f)

    def parse(self, s, sid, rid=None):
        scope = rid or self.default

        def put(k, v, sc="event", ex=None):
            self.put(k, v, sid, sc, ex)

        # Evaluate short clauses so a registration date cannot become a submission date.
        for part in re.split(
            r"(?<=[.!?])\s+|[;\n]|(?<!\d)(?=\d{1,2}/\d{1,2} \d\d:\d\d )|(?<!\d)(?=\d{1,2}:\d\d [–-] \d{1,2}/)",
            s,
        ):
            n = norm(part)
            for t in dates(part, self.year):
                if re.search(
                    r"\b(han nop|deadline nop|nop tren .{1,25}truoc|submission deadline|submit by|nop bai truoc|hoan thanh .{0,15}buoc .{0,25}truoc)\b",
                    n,
                ):
                    put("due", t, scope)
                elif re.search(r"han dang k[y i]|registration deadline", n):
                    regs = self.by["registration"]
                    put(
                        "registration",
                        t,
                        regs[0]["scope"] if len(regs) == 1 else "event",
                    )
                elif "cong bo ket qua" in n or "cong bo top 8" in n:
                    put("result", t)
        n = norm(s)
        for m in re.finditer(
            r"(?i)(?:đội|team(?: size)?|nhóm)\s*[:]?\s*(\d{1,2})\s*[-–—]\s*(\d{1,2})(?:\s*(?:người|thành viên|members)|\b)",
            s,
        ):
            put("team", "–".join(m.groups()))
        m = re.search(
            r"video(?: demo)? (?:toi da|maximum|up to) (\d+) (phut|giay|minutes?|seconds?)",
            n,
        )
        if m:
            put(
                "video",
                int(m[1]) * (60 if m[2].startswith(("ph", "min")) else 1),
                scope,
            )
        if "pitch deck" in n and "slide" in n:
            ex = clause(s, r"pitch deck")
            limit = re.search(r"(?:toi da|max(?:imum)?|up to) (\d+) slides?", n)
            put(
                "format",
                "Pitch deck" + (" (tối đa %s slide)" % limit[1] if limit else ""),
                scope,
                ex,
            )
            if limit:
                put("slides", "Pitch deck tối đa %s slide" % limit[1], scope, ex)
        if (
            "founder memo" in n
            and "video" in n
            and ("what to submit" in n or "2 file" in n)
        ):
            put(
                "format",
                "Founder Memo + video",
                scope,
                clause(s, r"\b2 file\b") or clause(s, r"what to submit"),
            )
        if re.search(
            r"sau thoi han (se )?khong duoc tiep nhan|khong (nhan|tiep nhan) bai (nop )?(tre|muon)|late submissions? (will )?not be accepted",
            n,
        ):
            put(
                "late",
                "Bài nộp sau thời hạn sẽ không được tiếp nhận.",
                scope,
                clause(s, r"\bsau thoi han\b|late submission|\b(tre|muon)\b"),
            )
        if "google drive" in n and ("thu muc" in n or "folder" in n):
            put(
                "method",
                "Gửi liên kết thư mục Google Drive qua form trên Hustly.",
                scope,
            )
            if "tendoi" in n and "2 file" in n:
                put(
                    "folder",
                    "TÊNĐỘI_HACK@HUSTLY_2026 · đúng 2 file · bật quyền xem cho bất kỳ ai có liên kết.",
                    scope,
                )
        if "khong bat buoc code" in n:
            put(
                "code",
                "Không bắt buộc code. Được dùng AI và no-code. Nếu có code, phải viết trong thời gian thi.",
            )
        if "prototype" in n and "bam" in n and "flow chinh" in n:
            put("prototype", "Prototype phải bấm thử được hết luồng chính.")
        if "repo nice to have" in n:
            put("repo", "Repo không bắt buộc. Nếu có, dùng GitHub public kèm README.")
        if "founder memo" in n and "1 trang a4" in n:
            put(
                "memo",
                "Founder Memo tối đa 1 trang A4. Dòng đầu ghi link prototype và repo nếu có.",
            )
        if "founder memo" in n and "5 cau hoi" in n:
            put("memo", s[:760])
        if "judging criteria" in n and "tinh thuc te" in n:
            put("rubric", s[:900])
        if "toan bo hackathon dien ra tren discord" in n:
            put("place", "Discord của hustlyspace (trực tuyến)")
        if "ownership" in n and "san pham" in n:
            # Trim cleanly before any shared demo-account appendix so credentials never surface
            clean_own = re.split(
                r"(?i)\b(?:support|organizer demo accounts)\b", s, maxsplit=1
            )[0].strip()
            put("ownership", clean_own[:540])
        if "enhance" in n and "expand" in n and "pivot" in n:
            put("directions", "Chọn một hướng Enhance, Expand hoặc Pivot.")
        if "kickoff" in n and "16/12" in s and "cong bo de" in n:
            put("kickoff", "Kickoff ngày 16/12 • công bố đề và bắt đầu build.")
        for m in re.finditer(
            r"(\d+)\s*[-–]?\s*(\d+)?\s*phút (?:demo|trình bày)", s, re.I
        ):
            put("presentation", "–".join(v for v in m.groups() if v) + " phút")
        if "72 gio" in n and "build" in norm(self.evidence[sid]["title"]):
            put("duration", "72 giờ", scope)
        if "5 days" in n and "build" in n:
            put("duration", "5 ngày", scope)
        if re.search(r"\b(mien phi tham gia|khong thu le phi|free to enter)\b", n):
            put("fee", "Miễn phí")

    def values(self, topic, scope=None):
        fs = self.by.get(topic, [])
        return [f for f in fs if not scope or f["scope"] in (scope, "event")]

    def refs(self, fs):
        return [
            dict(
                self.evidence[f["source_id"]],
                value=f["value"],
                excerpt=f.get("excerpt") or self.evidence[f["source_id"]]["excerpt"],
            )
            for f in fs
        ]
