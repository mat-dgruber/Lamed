"""Schemas Pydantic v2 do módulo teen_bases (zero PII)."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

BRAZILIAN_UFS: frozenset[str] = frozenset(
    {
        "AC",
        "AL",
        "AM",
        "AP",
        "BA",
        "CE",
        "DF",
        "ES",
        "GO",
        "MA",
        "MG",
        "MS",
        "MT",
        "PA",
        "PB",
        "PE",
        "PI",
        "PR",
        "RJ",
        "RN",
        "RO",
        "RR",
        "RS",
        "SC",
        "SE",
        "SP",
        "TO",
    }
)

HUG_REQUEST_TTL_DAYS = 90
HugRequestStatus = Literal["pending", "used", "archived"]


class TeenBasePublic(BaseModel):
    """Projeção pública institucional de uma base teen (sem dados pessoais)."""

    model_config = ConfigDict(extra="ignore")

    id: str
    normalized_key: str
    name: str
    church_or_district: str | None = None
    city: str
    state_code: str | None = None
    country_code: str = "BR"
    hugs_count: int = 0
    last_hug_at: datetime | None = None
    is_active: bool = True


class AbracosKpis(BaseModel):
    """Documento agregado leve meta/abracos_kpis (~2 KB, sem ranking)."""

    model_config = ConfigDict(extra="ignore")

    total_hugs: int = 0
    total_bases: int = 0
    ufs_reached: int = 0
    countries_reached: int = 0
    uf_counts: dict[str, int] = Field(default_factory=dict)
    international_counts: dict[str, int] = Field(default_factory=dict)
    updated_at: datetime | None = None


class TeenBaseRankingResponse(BaseModel):
    """Envelope de listagem pública do ranking de bases teen."""

    items: list[TeenBasePublic] = Field(default_factory=list)
    total: int = 0


class HugRequestCreate(BaseModel):
    """Payload anônimo (LGPD Art. 14 — zero PII) para pedir um abraço."""

    model_config = ConfigDict(extra="forbid")

    base_name: str = Field(min_length=1, max_length=120)
    church_or_district: str | None = Field(default=None, max_length=150)
    city: str = Field(min_length=1, max_length=100)
    state_code: str | None = Field(default=None, max_length=20)
    country_code: str = Field(default="BR", min_length=2, max_length=2)
    message: str = Field(min_length=1, max_length=300)
    honeypot: str = Field(default="", max_length=200)

    @field_validator("base_name", "city", "message")
    @classmethod
    def _strip_required(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Campo obrigatório não pode ser vazio.")
        return cleaned

    @field_validator("church_or_district", "state_code")
    @classmethod
    def _strip_optional(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    @field_validator("country_code")
    @classmethod
    def _normalize_country_code(cls, value: str) -> str:
        cleaned = value.strip().upper()
        if len(cleaned) != 2 or not cleaned.isalpha():
            raise ValueError("country_code deve seguir ISO-3166-1 alpha-2.")
        return cleaned


class HugRequestRecord(BaseModel):
    """Registro persistido na coleção hug_requests com TTL Firestore de 90 dias."""

    model_config = ConfigDict(extra="ignore")

    id: str
    status: HugRequestStatus = "pending"
    base_name: str
    church_or_district: str | None = None
    city: str
    state_code: str | None = None
    country_code: str = "BR"
    message: str
    created_at: datetime
    resolved_at: datetime | None = None
    expire_at: datetime
