import hashlib
import json
import re
import unicodedata
import uuid
from datetime import datetime, timedelta, timezone

HACK = "1bc0393a-5b01-4608-9a4d-13d2ec9d479e"
TZ = timezone(timedelta(hours=7))


def now():
    return datetime.now(timezone.utc).isoformat()


def stamp(t):
    return datetime.fromisoformat(t.replace("Z", "+00:00")).astimezone(TZ)


def show(t):
    return stamp(t).strftime("%H:%M ngày %d/%m/%Y")


def uid():
    return str(uuid.uuid4())


def sig(o):
    return hashlib.sha256(
        json.dumps(o, sort_keys=True, default=str, ensure_ascii=False).encode()
    ).hexdigest()[:24]


def norm(s):
    return " ".join(
        re.sub(
            "[^a-z0-9]+",
            " ",
            "".join(
                c
                for c in unicodedata.normalize("NFD", s.lower().replace("đ", "d"))
                if not unicodedata.combining(c)
            ),
        ).split()
    )


def redact(s):
    s = re.sub(
        r"(?i)(?:https?://|www\.)\S+|[\w.+-]+@[\w.-]+\.\w+|(?:\+?84|0)(?:[ .-]?\d){9,10}\b|\b\d{9,}\b|(?<!\w)@[\w.]+",
        "[ẩn]",
        s,
    )
    return re.sub(
        r"(?i)\b(?:họ tên|mình tên|tôi tên|tên em là|mssv|sbd|my name is)\s*:?\s*[^,;?.\n]+",
        "[ẩn]",
        s,
    )
