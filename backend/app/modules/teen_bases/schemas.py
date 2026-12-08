"""Schemas Pydantic v2 do módulo teen_bases (zero PII)."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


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
