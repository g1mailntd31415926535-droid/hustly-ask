import re

from .common import HACK, norm, show, sig, stamp
from .index import TITLES, Search, semantic_similarity, tokens

# Ordered carefully so specific compound intents win before broader keywords.
PATTERNS = [
    ("fee", "le phi|mat phi|ton tien|mat tien|phi dang k[iy]|dong phi|registration fee"),
    (
        "presentation",
        "(demo day|thuyet trinh|trinh bay|pitching|hoi dap).*(phut|bao lau|minutes|thoi luong)|thoi luong (demo|trinh bay)",
    ),
    ("rubric", "tieu chi|rubric|cham diem|trong so|tinh diem|thang diem|cach cham|judging|evaluation"),
    ("certificate", "giay chung nhan|chung nhan tham gia|co chung nhan|certificate"),
    ("result", "ket qua|top 8|results|shortlist|chung ket.*cong bo|cong bo.*vong sau"),
    ("speaker", "dien gia|speakers?|khach moi|ai thuyet trinh"),
    ("judges", "giam khao|bgk|ai cham|judges?"),
    ("pool", "han (lap|ghep|tao|tim) (team|doi)|pool deadline|team formation deadline"),
    (
        "registration",
        "(han|deadline|chot|het|time|when|close|last day|dong|ket thuc).*(dang k[iy]|nop don|registration|register|apply|application)|(dang k[iy]|registration|apply|application|register).*(han|gio|luc nao|khi nao|deadline|date|time|when|close|due|den|dong)|dong don|het don|han don",
    ),
    (
        "register",
        "dang k[iy]|registration|register|apply|cach tham gia|tham gia (the|nhu the) nao|lam sao (de )?tham gia|how (to|do i) join",
    ),
    (
        "fee",
        "le phi|mat phi|phi (tham gia|bao nhieu|cuoc thi)|co ton tien|co mat tien|dong tien|(?:tham gia|dang k[iy]|cuoc thi).*mien phi|mien phi (?:tham gia|dang k[iy])|thu phi|fees?|free to (?:enter|join|participate)|cost",
    ),
    ("demo", "demo day"),
    ("kickoff", "kick ?off"),
    ("folder", "ten (folder|thu muc)|dat ten|quyen (truy cap|xem|chia se)|share link"),
    (
        "duration",
        "build phase.*(bao lau|may ngay)|72h|72 gio|5 ngay|how long.*build|thoi gian (thi|lam bai)",
    ),
    (
        "time",
        "timeline|lich (trinh|thi|cac vong)|may vong|bao nhieu vong|cac vong|schedule|rounds|bat dau khi nao|ngay dien ra",
    ),
    (
        "due",
        "cong dong|thoi han|deadline|han (chot|cuoi|nop|bai|san pham|gui)|het han|chot (nop|bai)|dong (cong|form)|nua dem|9 gio toi|12 gio dem|[012]?\\d(h|gio|h[0-5]\\d)|2[0-3] [0-5]\\d|submission (date|time)|due|when.*submit|close submissions|(nop|gui) .*(gio|tre|muon|cham|kip|luc nao|khi nao|ngay nao|han|den may|truoc)|nop (luc nao|khi nao|may gio|tre|muon|cham|kip)|may gio (nop|dong)|booklet .*web.*khac|mau thuan.*(gio|thoi gian)|thoi gian nop|gio nop",
    ),
    (
        "host",
        "ai (la nguoi |dung ra )?to chuc|(?:btc|ban to chuc|don vi to chuc|organizer|host) (?:la ai|la gi|la don vi nao|cua cuoc thi)|don vi to chuc|who (?:runs|organi[sz]es|hosts)|^(?:btc|ban to chuc|organizer|host)$",
    ),
    ("repo", "repo|repository|github"),
    (
        "format",
        "format bai nop|nop file gi|gui gi|gui nhung gi|nop tai lieu|what do i need to submit|pitch deck|slides?|nop (bai )?(gom |nhung |cai )?gi|ho so.*(gom|can|nop)|can chuan bi.*(nop|gi)|tai lieu can nop|yeu cau (nop|bai)|deliverables|what (do i |to |should i )?submit|submission (requirements|format)|bao nhieu file",
    ),
    ("video", "video|clip"),
    ("memo", "memo|a4"),
    ("code", "code|coding|lap trinh|dung ai|su dung ai|biet it|khong chuyen|no code|nocode"),
    ("prototype", "prototype|figma"),
    (
        "method",
        "cach nop|nop (o dau|qua|bai|link|nhu the nao|the nao)|gui bai|google drive|where.*submit|how.*submit|submission link",
    ),
    (
        "team",
        "people per group|how many people|thanh vien|nhom|mot minh|1 minh|ca nhan|thi le|di le|doc lap|solo|team|may nguoi|bao nhieu nguoi|doi [0-9]|team size|members|individual|alone",
    ),
    (
        "place",
        "dia diem|offline|online|truc tuyen|truc tiep|discord|location|to chuc o dau|dien ra o dau|where|tham du o dau|o dau",
    ),
    (
        "eligibility",
        "ai tham gia duoc|doi tuong|dieu kien|ai (duoc|co the) tham gia|who can|hoc sinh|sinh vien|eligib(le|ility)",
    ),
    ("prize", "giai (thuong|nhat|nhi|ba)|phan thuong|tien thuong|co cau giai|prizes?|awards?"),
    ("ownership", "ban quyen|so huu|ownership"),
    ("directions", "huong|de bai|enhance|expand|pivot"),
    (
        "about",
        "gioi thieu|cuoc thi nay la gi|hack hustly la gi|about|tong quan|noi dung cuoc thi",
    ),
]


def intent(q, last=None):
    n = norm(q)
    # 1. Explicit status follow-ups refer directly to the previous conversation topic
    if (
        last
        and re.search(
            r"\b(xac nhan chua|duoc gui chua|da gui|hoi cau nay|bao nhieu nguoi hoi|bao nhieu nguoi (dang )?theo doi|da (tra loi|phan hoi|xac minh|xu ly)|cap nhat chua|btc (noi|tra loi|chot) (gi )?chua|anyone else|any updates|has (the )?organizer replied)\b",
            n,
        )
        and not re.search("dang k[iy]|nop bai|nop don|ghep doi", n)
    ):
        return last

    # 2. Explicit registration disambiguation
    if re.search(
        r"\b(dang k[iy]|register|registration|sign up|signing up|application)\b", n
    ):
        if re.search("mat phi|le phi|ton tien|mat tien|fee", n):
            return "fee"
        if re.search(
            "ngay|gio|khi nao|luc nao|chot|han|deadline|dong|thoi gian|late|close", n
        ):
            return "registration"

    if "demo day" in n and ("video" in n or "memo" in n):
        return None

    # 3. Cross-source discrepancy questions ("booklet và website khác nhau")
    if re.search(
        r"(web|booklet|website|thong bao).*(khac|mau thuan|lech|khong giong)", n
    ) and not re.search(
        "slide|pitch|video|memo|team|thanh vien|so nguoi|dang k[iy]|demo day", n
    ):
        if re.search(r"gio|han|deadline|thoi gian", n):
            return "due"
        if last in [
            "due",
            "registration",
            "format",
            "team",
            "video",
            "duration",
            "presentation",
        ]:
            return last
        if "booklet" in n and "web" in n:
            return "due"

    if re.search(r"(khi nao|bao gio|may gio).*(nop|gui) (bai|san pham)", n):
        return "due"
    if re.search(r"(khi nao|bao gio|may gio) bat dau", n):
        return "time"

    for k, p in PATTERNS:
        if re.search(r"\b(?:" + p + r")\b", n):
            return k

    # 4. Natural conversational follow-ups on the active topic
    if last and re.search(
        r"\b(chac khong|cu the|tai sao|the con|may gio|nguon nao|vi sao|xac nhan chua|the nao|nhu vay|thi sao|nen theo moc nao|cai nao dung|nen chon cai nao|con nguon nao khac|chi tiet hon|them thong tin|which one|which source|what about|is that official)\b",
        n,
    ):
        return last

    return None


def choose(catalog, q):
    n = " " + norm(q) + " "
    if re.search(r" hack ?(at )?hustly ", n) and HACK in catalog:
        return HACK
    names = sorted(
        [
            (len(norm(b.item["name"])), cid)
            for cid, b in catalog.items()
            if " " + norm(b.item["name"]) + " " in n
        ],
        reverse=True,
    )
    if names:
        return names[0][1]
    for b in catalog.values():
        name = norm(b.item["name"])
        if any(
            " " + word + " " in n and len(word) >= 5 and name.startswith(word + " ")
            for word in [
                "the conqueror",
                "neo up",
                "go finance",
                "accounting challenge",
                "animayo",
                "american computer science league",
                "mit 50k",
                "diamond challenge",
                "blue ocean",
            ]
        ):
            return b.cid
    return None


def discovery(catalog, q):
    n = norm(q)
    terms = [
        t
        for t in [
            "hackathon",
            "ha noi",
            "ho chi minh",
            "da nang",
            "online",
            "casecompetition",
            "researchpaper",
            "pitchstartup",
            "debatemun",
        ]
        if t in n
    ]
    if "sinh vien" in n or "student" in n:
        terms.append("universitystudent")
    if "case competition" in n:
        terms.append("casecompetition")
    if "hcm" in n or "sai gon" in n:
        terms.append("ho chi minh")
    if terms:
        matches = [
            b for b in catalog.values() if all(t in b.search_text for t in terms)
        ]
    else:
        words = [
            t
            for t in tokens(q)
            if len(t) > 2
            and t not in ["tim", "kiem", "cuoc", "danh", "sach", "nhung", "xin"]
        ]
        matches = [
            b
            for b in catalog.values()
            if words and all(t in b.search_text for t in words)
        ]
    refs = [
        dict(
            id=b.cid,
            title=b.item["name"],
            type="competition",
            url=b.url,
            page=None,
            excerpt=b.item["type"]
            + " • "
            + (b.item["location"] or "—")
            + " • "
            + ", ".join(b.participants),
            value=b.item["name"],
            updated_at=b.updated,
        )
        for b in matches[:6]
    ]
    ans = (
        (
            "Có "
            + str(len(matches))
            + " kết quả trong dữ liệu lưu ngày 17–18/12/2026. Danh mục có thể gồm cả cuộc thi đã đóng.\n"
            + "\n".join("• " + r["title"] for r in refs)
        )
        if refs
        else "Chưa xác định được sự kiện. Hãy chọn cuộc thi hoặc ghi rõ tên để mình kiểm tra."
    )
    return (
        "answered" if refs else "insufficient_information",
        ans,
        refs,
        "Chọn cuộc thi cụ thể để hỏi tiếp.",
    )


def version(b, k):
    topic, _, scope = k.partition(":")
    if topic in ("other", "chat"):
        return sig(b.evidence)
    if topic == "register":
        return sig([b.values("registration"), b.values("register")])
    fs = b.values(topic, scope)
    return sig([fs, [b.evidence[f["source_id"]]["updated_at"] for f in fs]])


# Paraphrase retrieval bank using the upgraded hybrid BM25 + cosine + char3 Search.
EXAMPLES = {
    "due": [
        "thời điểm cuối cùng để gửi sản phẩm",
        "đến mấy giờ thì cổng khóa",
        "can we turn in our project late",
        "what is the submission deadline",
        "nộp bài muộn hơn 21h có được không",
        "còn kịp nộp bài trước nửa đêm không",
    ],
    "registration": [
        "chốt đơn tham gia",
        "last day to apply",
        "khi nào hết hạn đăng ký đội",
    ],
    "team": [
        "một team cần mấy bạn",
        "how large can my group be",
        "đi thi lẻ được chứ",
        "làm một mình có tham gia được không",
    ],
    "fee": [
        "phải trả bao nhiêu tiền",
        "is there an entry fee",
        "tham gia có mất tiền không",
    ],
    "host": ["đơn vị đứng sau chương trình", "who runs this event"],
    "time": ["cho xem các mốc chính", "event timetable", "lịch trình các vòng thi"],
    "format": [
        "bộ hồ sơ cần những tài liệu nào",
        "tài liệu cần gửi",
        "hồ sơ bài thi gồm những mục nào",
        "what files are required",
    ],
    "code": [
        "không biết lập trình có thi được không",
        "có được dùng công cụ AI hay no-code không",
        "do we have to write code",
    ],
    "rubric": [
        "giám khảo chấm điểm theo tiêu chí nào",
        "cách tính điểm bài thi ra sao",
        "how are submissions judged",
    ],
    "prize": [
        "giải nhất được bao nhiêu tiền",
        "phần thưởng cho các đội thắng cuộc",
    ],
    "certificate": [
        "tham gia có được cấp giấy chứng nhận không",
        "do participants receive a certificate",
    ],
    "speaker": ["ai sẽ đứng chia sẻ", "guest speakers"],
    "place": [
        "gặp mặt trực tiếp hay từ xa",
        "where is it held",
        "thi trực tuyến hay đến địa điểm",
    ],
}
LABELS = [(k, ex) for k, qs in EXAMPLES.items() for ex in qs] + list(TITLES.items())
INTENTS = Search([q for _, q in LABELS])


def nearest(q, model):
    scores = INTENTS.rank(q, model)
    best, j = scores[0]
    k = LABELS[j][0]
    alt = next((v for v, i in scores if LABELS[i][0] != k), 0)
    if best >= 0.60 and best - alt > 0.06 and len(tokens(q)) > 1:
        return k
    return None


def match_open_other_topic(open_issues, q, provider):
    """Semantically cluster paraphrased unclassified questions with an existing open `other:*` issue
    while keeping genuinely unrelated questions independent."""
    best_topic = None
    best_score = 0.0
    for issue_row in open_issues:
        topic = issue_row["topic"]
        if not topic.startswith("other:"):
            continue
        candidates = [issue_row["title"]] + list(issue_row.get("questions", []))
        score = max((semantic_similarity(q, cand) for cand in candidates), default=0.0)
        if score > best_score:
            best_score = score
            best_topic = topic
            best_sample = candidates[0]
    if best_topic and best_score >= 0.54:
        return best_topic
    if best_topic and best_score >= 0.34 and provider.active:
        if provider.same_question(q, best_sample):
            return best_topic
    return None


def overview(b):
    it = b.item
    return {
        k: (str(it.get(k))[:600] if it.get(k) is not None else None)
        for k in (
            "name", "host_name", "type", "status", "location", "description",
            "start_date", "end_date", "registration_deadline",
            "min_team_size", "max_team_size", "categories",
        )
    }


PLATFORM = (
    "hustlyspace (hustlyspace.com) giúp người trẻ Việt Nam tìm cuộc thi, tìm đồng đội và đăng ký; "
    "BTC dùng nó để đăng cuộc thi và quản lý thí sinh. Cách dùng: vào Home để tìm và lọc cuộc thi "
    "(loại, ngành, địa điểm, trạng thái), bấm vào một cuộc thi để xem Overview, Rounds, Prizes, Organizers, Updates; "
    "đăng ký qua nút đăng ký trên trang cuộc thi (nhiều cuộc thi dùng form ngoài của BTC); "
    "có thể tạo đội hoặc vào pool tìm đồng đội. Hustly Ask (chính là bạn) trả lời câu hỏi về cuộc thi dựa trên nguồn, "
    "phát hiện khi các nguồn ghi khác nhau, gom câu hỏi trùng của nhiều người và gửi BTC xác minh; "
    "người hỏi được thông báo khi BTC trả lời (mục Notifications). BTC xem các câu hỏi gom lại ở AI Inbox. "
    "Các loại cuộc thi: Hackathon, Case Competition, Pitch/Startup, Research/Paper, Debate/MUN."
)


TODAY = "2026-12-19"


def _open(b):
    return str(b.item.get("registration_deadline") or "") >= TODAY


def _card(b):
    it = b.item
    dl = str(it.get("registration_deadline") or "")
    days = None
    if dl[:10] >= TODAY:
        from datetime import date
        days = (date.fromisoformat(dl[:10]) - date.fromisoformat(TODAY)).days
    return {
        "registration": ("OPEN, closes in %s days" % days) if days is not None else ("CLOSED" if dl else "unknown"),
        "name": it.get("name"),
        "type": it.get("type"),
        "status": it.get("status"),
        "location": it.get("location"),
        "host": it.get("host_name"),
        "registration_deadline": it.get("registration_deadline"),
        "team": f"{it.get('min_team_size')}-{it.get('max_team_size')}",
        "categories": it.get("categories"),
        "for": b.participants,
        "joined": it.get("participant_count"),
        "team_pool_deadline": getattr(b, "pool_deadline", None),
        "register_via": getattr(b, "method", None),
        "rounds": len(it.get("rounds") or []),
        "prizes": [
            (p.get("name") or "")[:90] + (": " + (p.get("description") or "")[:90] if p.get("description") else "")
            for p in (it.get("prizes") or [])[:4]
        ],
        "about": (it.get("description") or "")[:220],
        "url": b.url,
    }


def guide(catalog, q, provider, history=None, page=None):
    """Site-wide assistant when no competition is selected: onboarding + discovery via LLM."""
    base = discovery(catalog, q)
    if not provider.active:
        return base
    words = [t for t in tokens(q) if len(t) > 2]
    scored = sorted(
        catalog.values(),
        key=lambda b: (
            not _open(b),
            -sum(t in b.search_text for t in words),
            str(b.item.get("registration_deadline") or "9999"),
        ),
    )
    picked = {r["id"] for r in base[2]}
    cands = [catalog[i] for i in picked if i in catalog]
    named = choose(catalog, q)
    if named and named not in picked:
        cands.insert(0, catalog[named])
        picked.add(named)
    cands += [b for b in scored if b.cid not in picked][: 14 - len(cands)]
    out = provider.json(
        "You are Hustly Ask, the friendly AI guide and mentor that follows every visitor around hustlyspace. "
        "Many users are new and know nothing about competitions or the site. Talk naturally in Vietnamese "
        "(English if the user writes English), like an experienced senior student. You can: "
        "(1) greet and explain how hustlyspace works using `platform`; "
        "(2) advise what to do next (e.g. 'tôi nên làm gì': ask or infer their field, level, city, solo/team, then give 2-3 concrete steps); "
        "(3) recommend and EVALUATE competitions ONLY from `candidates`: judge which are worth joining using "
        "the precomputed `registration` field (never call a CLOSED one open; if you mention a CLOSED one say it has closed and is useful to follow for next season), prize value, fit with the user's field/level (`for`, categories, team size), "
        "how competitive it is (`joined`), and say briefly why; "
        "(4) help find teammates: explain the team pool / creating a team on the competition page, mention team_pool_deadline and team size; "
        "(5) answer questions about a specific competition (prizes, deadline, team size, format) from its candidate card. "
        "If a field is missing say the data does not show it. Never invent competitions, dates or prizes. "
        "For deep details (rules, rounds, conflicts) suggest opening the competition or picking it in the selector at the top of this chat. "
        "Keep it under 160 words, use short bullet lines when listing. Never mention indexes, field names or the word candidates in the reply. "
        'Return {"reply":"...","recommended":[indexes into candidates you mention]}.',
        dict(
            platform=PLATFORM,
            current_page=page,
            recent_questions=[h for h in (history or [])[-3:]],
            question=q,
            candidates=[_card(b) for b in cands],
        ),
    )
    reply = out.get("reply")
    if not isinstance(reply, str) or not reply.strip():
        return base
    idx = [i for i in out.get("recommended") or [] if type(i) is int and 0 <= i < len(cands)]
    refs = [
        dict(
            id=b.cid,
            title=b.item["name"],
            type="competition",
            url=b.url,
            page=None,
            excerpt=b.item["type"] + " • " + (b.item["location"] or "—"),
            value=b.item["name"],
            updated_at=b.updated,
        )
        for b in (cands[i] for i in idx[:6])
    ]
    return ("answered", reply.strip(), refs, None)


def decide(b, q, last, provider, history=None):
    k, item = _decide(b, q, last, provider, history)
    kind, ans, refs, tip = item
    # Let the LLM phrase validated answers naturally. Status, sources and
    # conflict flags stay deterministic; numbers are checked in provider.explain.
    if provider.active and kind in ("answered", "conflict") and not k.startswith("chat:"):
        srcs = [
            {"title": r.get("title"), "excerpt": (r.get("excerpt") or "")[:300]}
            for r in refs[:4]
        ]
        nice = provider.explain(q, ans, srcs, kind == "conflict")
        if nice:
            ans = nice
    return k, (kind, ans, refs, tip)


def _decide(b, q, last, provider, history=None):
    base = last.split(":")[0] if last else None
    topic = intent(q, base)
    if topic == "other":
        topic = None
    if not topic:
        topic = nearest(q, provider.embed) or provider.route(
            q, TITLES, base, history=history
        )
    # Unclassified questions must not collapse arbitrarily into one ticket.
    if not topic:
        k = "other:" + sig(norm(q) or q)
        ranked = b.search.rank(q, provider.embed)
        hits = [b.chunks[j] for score, j in ranked[:4] if score >= 0.29]
        pool = [b.chunks[j] for score, j in ranked[:6] if score > 0]
        talk = provider.converse(
            q, history, [c["text"][:700] for c in pool], overview(b)
        )
        if talk and talk["kind"] == "chat":
            return "chat:" + sig(norm(q) or q), ("answered", talk["reply"], [], None)
        if talk and talk["kind"] == "answered" and talk["used"]:
            refs = [
                dict(b.evidence[pool[i]["source_id"]], excerpt=pool[i]["text"][:300])
                for i in talk["used"]
            ]
            return k, ("answered", talk["reply"], refs, None)
        if talk and talk["kind"] == "unknown":
            return k, (
                "insufficient_information",
                talk["reply"],
                [],
                "Bạn có thể gửi câu hỏi này cho BTC xác minh.",
            )
        quote = provider.extract(q, [c["text"] for c in hits]) if hits else None
        if quote:
            j, txt = quote
            return k, (
                "answered",
                "Theo nguồn đã tra cứu: “" + txt + "”",
                [dict(b.evidence[hits[j]["source_id"]], excerpt=txt)],
                None,
            )
        return k, (
            "insufficient_information",
            "Chưa tìm được nguồn đủ rõ cho câu hỏi này.",
            [],
            "Thử viết rõ hơn hoặc gửi BTC xác minh.",
        )
    scopes = {f["scope"] for f in b.values(topic)} - {"event"}
    scope = next(iter(scopes)) if len(scopes) == 1 else None
    if len(scopes) > 1 and topic not in ("time", "demo"):
        named = [s for s in scopes if norm(b.scopes.get(s, s)) in norm(q)]
        if len(named) == 1:
            scope = named[0]
        else:
            return "other:" + sig(norm(q)), (
                "insufficient_information",
                "Có nhiều vòng khác nhau. Bạn muốn hỏi vòng nào?",
                b.refs(b.values(topic))[:6],
                "Ghi cả tên vòng và nội dung cần hỏi.",
            )
    k = topic + (":" + scope if scope else "")
    fs = b.values(topic, scope)
    refs = b.refs(fs)
    if topic == "register" and not refs and b.values("registration"):
        reg = b.values("registration")
        refs = b.refs(reg)
        if len(reg) == 1:
            return k, (
                "answered",
                "Hạn đăng ký ghi trong dữ liệu là "
                + show(reg[0]["value"])
                + " (giờ Việt Nam). Chưa có link đăng ký riêng trong hồ sơ. Hãy kiểm tra trạng thái tại trang cuộc thi.",
                refs,
                None,
            )
    # Rank tied evidence only. Never drop contradictory sources when retrieving top matches.
    if len(refs) > 1 and topic != "time":
        rank = {
            b.chunks[j]["source_id"]: score for score, j in reversed(b.search.rank(q))
        }
        refs.sort(key=lambda r: rank.get(r["id"], 0), reverse=True)
    if not fs:
        return k, (
            "insufficient_information",
            "Chưa có nguồn đủ rõ để xác nhận: " + TITLES[topic],
            [],
            "Bạn có thể chuyển câu hỏi cho BTC.",
        )
    values = list(dict.fromkeys(f["value"] for f in fs))
    if topic in ("due", "registration", "result", "pool"):
        values = [show(t) for t in sorted(set(values), key=stamp)]
    if topic == "video":
        values = [
            str(v) + " giây" + (f" ({int(v) // 60} phút)" if int(v) % 60 == 0 else "")
            for v in values
        ]
    if topic == "team":
        values = [v + " người/đội" for v in values]
    if topic == "eligibility":
        labels = {
            "HighSchoolStudent": "Học sinh THPT",
            "UniversityStudent": "Sinh viên",
            "Professional": "Người đi làm",
            "GraduateStudent": "Học viên cao học",
        }
        values = [", ".join(labels.get(t, t) for t in v.split(", ")) for v in values]
    conflict = (
        topic
        in {
            "due",
            "registration",
            "team",
            "video",
            "format",
            "duration",
            "presentation",
            "fee",
            "method",
            "result",
        }
        and len(set(values)) > 1
    )
    if conflict:
        tip = "Chưa có quyết định thống nhất trong các nguồn. Hãy yêu cầu BTC xác minh."
        if topic in ("due", "registration"):
            tip = (
                "Để giảm nguy cơ lỡ hạn, hãy chuẩn bị trước "
                + values[0]
                + " (giờ Việt Nam) và kiểm tra thông báo mới nhất của BTC."
            )
        if topic == "due":
            settings = [r for r in refs if r["type"] == "settings"]
            notices = [r for r in refs if r["type"] == "update"]
            books = [r for r in refs if r["type"] == "booklet"]
            if settings and books and settings[0]["value"] != books[0]["value"]:
                actual = settings[0]["value"]
                backed = any(n["value"] == actual for n in notices)
                # Ensure conflicting primary sources appear at the front of refs for clear attribution
                front_ids = {settings[0]["id"], books[0]["id"]}
                ordered_refs = [settings[0], books[0]] + [
                    r for r in refs if r["id"] not in front_ids
                ]
                ans = (
                    "Cấu hình cổng nộp bài"
                    + (" và thông báo của BTC cùng" if backed else "")
                    + " ghi "
                    + show(actual)
                    + ". Bản booklet được tải lên ghi "
                    + show(books[0]["value"])
                    + " (giờ Việt Nam). Có thể tài liệu thuộc phiên bản khác. Mình chưa thể khẳng định cổng vẫn mở sau mốc sớm hơn."
                )
                return k, ("conflict", ans, ordered_refs, tip)
        if topic == "format":
            tip = "Đọc hướng dẫn trong booklet và hỏi BTC trước khi chốt định dạng."
        return k, (
            "conflict",
            "Các nguồn ghi khác nhau: "
            + " và ".join(values)
            + ". "
            + (
                "Thời gian tính theo giờ Việt Nam."
                if topic in ("due", "registration")
                else ""
            ),
            refs,
            tip,
        )
    if topic == "place" and len(values) > 1:
        values = [
            "Danh mục ghi "
            + values[0]
            + ". Hình thức theo tài liệu: "
            + ", ".join(values[1:])
        ]
    prefix = {
        "due": "Hạn nộp bài",
        "registration": "Hạn đăng ký",
        "host": "Đơn vị tổ chức",
        "team": "Quy mô",
        "register": "Liên kết được ghi nhận",
        "result": "Công bố kết quả",
        "pool": "Hạn ghép đội",
        "video": "Video tối đa",
        "eligibility": "Nhóm đối tượng ghi trong hồ sơ",
        "place": "Địa điểm",
        "fee": "Lệ phí",
    }.get(topic)
    ans = (prefix + ": " if prefix else "") + "\n".join(values)
    if topic in ["time", "due", "registration", "pool", "demo", "result"]:
        ans += " (giờ Việt Nam)."
    if topic == "time":
        ans = "Có " + str(len(b.item["rounds"])) + " vòng.\n" + ans
    if topic == "time" and len({f["value"] for f in b.values("due")}) > 1:
        ans += " Lưu ý: mốc đóng bài cần xác minh. Hãy hỏi riêng “Hạn nộp bài?”."
    if topic == "time" and len({f["value"] for f in b.values("due")}) > 1:
        refs.extend(b.refs(b.values("due")))
    # LLM can narrow a verbose response to a verbatim passage. It cannot change a
    # conflict, alter validated numeric constraints, or create an official answer.
    if provider.active and topic in (
        "prize",
        "about",
        "ownership",
        "directions",
        "rubric",
        "memo",
        "prototype",
    ):
        hits = [r["excerpt"] for r in refs]
        result = provider.extract(q, hits)
        if result:
            j, quote = result
            return k, (
                "answered",
                "Theo " + refs[j]["title"] + ": “" + quote + "”",
                [dict(refs[j], excerpt=quote)],
                None,
            )
    return k, ("answered", ans, refs, None)
