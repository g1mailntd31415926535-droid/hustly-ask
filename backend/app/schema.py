from typing import Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field


class In(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")


class Round(BaseModel):
    id: str
    name: str
    description: str
    start_date: AwareDatetime | None
    end_date: AwareDatetime | None
    submission_deadline: AwareDatetime | None


class Prize(BaseModel):
    name: str
    description: str


class Update(BaseModel):
    id: str
    title: str
    body: str
    created_at: AwareDatetime


class Competition(BaseModel):
    id: str
    name: str
    description: str
    host_name: str
    type: str
    status: str
    location: str | None
    cover_url: str | None
    logo_url: str | None
    start_date: AwareDatetime | None
    end_date: AwareDatetime | None
    registration_deadline: AwareDatetime | None
    registration_url: str | None
    min_team_size: int | None
    max_team_size: int | None
    participant_count: int
    categories: list[str]
    rounds: list[Round]
    prizes: list[Prize]
    updates: list[Update]
    # Set only for events an organizer added in this demo session.
    added_at: AwareDatetime | None = None
    added_by: str | None = None


class Page(BaseModel):
    items: list[Competition]
    total: int
    page: int
    page_size: int


class Evidence(BaseModel):
    """A prepared, real capture of where a source states something."""

    id: str
    kind: Literal["pdf", "web"]
    label: str | None = None
    primary: bool = True
    status: Literal["ok", "stale", "missing"]
    quote: str | None = None
    quote_origin: str | None = None
    page: int | None = None
    image_url: str | None = None
    width: int | None = None
    height: int | None = None
    highlights: list[list[float]] = Field(default_factory=list)
    captured_at: str | None = None
    source_url: str | None = None
    document_title: str | None = None
    document_version: str | None = None


class Source(BaseModel):
    id: str
    title: str
    type: str
    url: str | None
    page: int | None
    excerpt: str
    value: str | None
    updated_at: AwareDatetime | None
    excerpt_kind: Literal["summary", "pdf_text", "source_text"] = "source_text"
    evidence: list[Evidence] = Field(default_factory=list)


class DecisionOption(BaseModel):
    id: str
    label: str
    detail: str | None = None
    source_ids: list[str] = Field(default_factory=list)
    draft: str = ""


class Activity(BaseModel):
    action: str
    label: str
    actor: str
    at: AwareDatetime


Status = Literal["pending", "under_review", "resolved", "rejected"]


class Issue(BaseModel):
    id: str
    competition_id: str
    title: str
    summary: str
    category: str
    status: Status
    priority: Literal["low", "medium", "high", "critical"]
    unique_user_count: int
    message_count: int
    question_count: int = 0
    follower_count: int
    viewer_has_joined: bool = False
    viewer_is_following: bool = False
    related_questions: list[str]
    sources: list[Source]
    suggested_answer: str | None
    official_answer: str | None
    scope: str | None = None
    scope_label: str | None = None
    decision_brief: str | None = None
    decision_options: list[DecisionOption] = Field(default_factory=list)
    decision_basis_ids: list[str] = Field(default_factory=list)
    activity: list[Activity] = Field(default_factory=list)
    created_at: AwareDatetime
    updated_at: AwareDatetime
    resolved_at: AwareDatetime | None


Basis = Literal["source", "official_notice", "btc_verified", "none"]
Kind = Literal[
    "answered",
    "conflict",
    "insufficient_information",
    "pending_verification",
    "verified",
]


class History(BaseModel):
    label: str
    previous_value: str
    previous_source: str
    current_value: str
    current_source: str
    note: str


class Part(BaseModel):
    scope: str | None
    scope_label: str
    type: Kind
    answer: str
    basis: str = "none"
    source_ids: list[str] = Field(default_factory=list)
    issue_id: str | None = None
    issue_status: str | None = None
    question: str | None = None


class ChatResponse(BaseModel):
    message_id: str
    conversation_id: str
    competition_id: str | None
    type: Literal[
        "answered",
        "conflict",
        "insufficient_information",
        "pending_verification",
        "verified",
    ]
    answer: str
    sources: list[Source]
    recommended_action: str | None
    issue: Issue | None
    basis: Basis = "none"
    scope: str | None = None
    scope_label: str | None = None
    verified_scope_label: str | None = None
    history: list[History] = Field(default_factory=list)
    unanswered_parts: list[str] = Field(default_factory=list)
    parts: list[Part] = Field(default_factory=list)


class PreviousCorrection(BaseModel):
    conclusion: str
    resolved_at: AwareDatetime
    status: str


class Correction(BaseModel):
    id: str
    scope: str
    scope_label: str
    round_name: str | None
    conclusion: str
    resolved_at: AwareDatetime
    organizer_label: str
    source_titles: list[str]
    status: Literal["current", "needs_recheck"]
    previous: list[PreviousCorrection]


class DemoSession(BaseModel):
    session_id: str


class Conversation(BaseModel):
    id: str
    title: str
    competition_id: str | None
    updated_at: AwareDatetime


class Message(BaseModel):
    id: str
    role: Literal["user", "assistant"]
    content: str
    response: ChatResponse | None
    created_at: AwareDatetime


class Notification(BaseModel):
    id: str
    title: str
    body: str
    issue_id: str
    conversation_id: str | None
    is_read: bool
    created_at: AwareDatetime


class ChatIn(In):
    competition_id: str | None = None
    conversation_id: str | None = None
    message: str = Field(min_length=1, max_length=1500)


class Report(In):
    message_id: str


class Review(In):
    status: Literal["under_review"]


class Resolve(In):
    official_answer: str = Field(min_length=1, max_length=2500)
    source_ids: list[str] = Field(default_factory=list, max_length=25)
    option_id: str | None = Field(default=None, max_length=40)


class Reject(In):
    reason: str = Field(min_length=1, max_length=900)


class Failure(BaseModel):
    error: dict[str, str]


class LoginIn(In):
    email: str = Field(min_length=3, max_length=200)
    password: str = Field(min_length=1, max_length=200)


class Account(BaseModel):
    email: str
    role: Literal["participant_a", "participant_b", "organizer"]
    display_name: str


class RoundIn(In):
    name: str = Field(min_length=1, max_length=120)
    description: str = Field(default="", max_length=2000)
    start_date: str | None = Field(default=None, max_length=40)
    end_date: str | None = Field(default=None, max_length=40)
    submission_deadline: str | None = Field(default=None, max_length=40)


class PrizeIn(In):
    name: str = Field(min_length=1, max_length=120)
    description: str = Field(default="", max_length=600)


class HostedIn(In):
    """An event the organizer adds in Hustly Ask (demo session only)."""

    name: str = Field(min_length=3, max_length=160)
    host_name: str = Field(min_length=1, max_length=160)
    type: Literal["Hackathon", "CaseCompetition", "PitchStartup", "ResearchPaper", "DebateMUN", "Workshop", "Conference"]
    description: str = Field(min_length=10, max_length=4000)
    location: str | None = Field(default=None, max_length=160)
    start_date: str | None = Field(default=None, max_length=40)
    end_date: str | None = Field(default=None, max_length=40)
    registration_deadline: str | None = Field(default=None, max_length=40)
    registration_url: str | None = Field(default=None, max_length=400)
    min_team_size: int | None = Field(default=None, ge=1, le=20)
    max_team_size: int | None = Field(default=None, ge=1, le=20)
    categories: list[str] = Field(default_factory=list, max_length=8)
    rounds: list[RoundIn] = Field(default_factory=list, max_length=8)
    prizes: list[PrizeIn] = Field(default_factory=list, max_length=8)
