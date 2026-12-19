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


class Page(BaseModel):
    items: list[Competition]
    total: int
    page: int
    page_size: int


class Source(BaseModel):
    id: str
    title: str
    type: str
    url: str | None
    page: int | None
    excerpt: str
    value: str | None
    updated_at: AwareDatetime | None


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
    follower_count: int
    related_questions: list[str]
    sources: list[Source]
    suggested_answer: str | None
    official_answer: str | None
    created_at: AwareDatetime
    updated_at: AwareDatetime
    resolved_at: AwareDatetime | None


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


class Reject(In):
    reason: str = Field(min_length=1, max_length=900)


class Failure(BaseModel):
    error: dict[str, str]
