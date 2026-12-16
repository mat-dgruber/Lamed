"""Fake local de Cloud Firestore para testes do store admin de teen-bases."""

from __future__ import annotations

import time
from typing import Any


class FakeSnapshot:
    def __init__(self, doc_id: str, data: dict[str, Any] | None) -> None:
        self.id = doc_id
        self._data = data

    @property
    def exists(self) -> bool:
        return self._data is not None

    def to_dict(self) -> dict[str, Any] | None:
        return None if self._data is None else dict(self._data)


class FakeDocumentRef:
    def __init__(self, db: FakeFirestore, store: dict[str, dict[str, Any]], doc_id: str) -> None:
        self._db = db
        self._store = store
        self.id = doc_id

    def get(self) -> FakeSnapshot:
        self._maybe_fail()
        return FakeSnapshot(self.id, self._store.get(self.id))

    def set(self, data: dict[str, Any], merge: bool = False) -> None:
        if merge and self.id in self._store:
            self._store[self.id] = {**self._store[self.id], **data}
        else:
            self._store[self.id] = dict(data)

    def update(self, data: dict[str, Any]) -> None:
        if self.id not in self._store:
            from google.api_core.exceptions import NotFound

            raise NotFound(f"documento {self.id} inexistente")
        current = self._store[self.id]
        resolved: dict[str, Any] = {}
        for key, value in data.items():
            if hasattr(value, "value"):
                resolved[key] = current.get(key, 0) + value.value
            else:
                resolved[key] = value
        self._store[self.id] = {**current, **resolved}

    def _maybe_fail(self) -> None:
        if self._db.sleep:
            time.sleep(self._db.sleep)
        if self._db.raise_on == "get":
            from google.api_core.exceptions import GoogleAPICallError

            raise GoogleAPICallError("falha simulada")


class FakeQuery:
    def __init__(self, docs: dict[str, dict[str, Any]]) -> None:
        self._docs = docs
        self._filters: list[tuple[str, str, Any]] = []
        self._order: tuple[str, str] | None = None
        self._limit: int | None = None

    def where(self, field: str, op: str, value: Any) -> FakeQuery:
        clone = FakeQuery(self._docs)
        clone._filters = [*self._filters, (field, op, value)]
        clone._order = self._order
        clone._limit = self._limit
        return clone

    def order_by(self, field: str, direction: str = "ASCENDING") -> FakeQuery:
        clone = FakeQuery(self._docs)
        clone._filters = list(self._filters)
        clone._order = (field, direction)
        clone._limit = self._limit
        return clone

    def limit(self, n: int) -> FakeQuery:
        clone = FakeQuery(self._docs)
        clone._filters = list(self._filters)
        clone._order = self._order
        clone._limit = n
        return clone

    def stream(self) -> list[FakeSnapshot]:
        return list(self)

    def __iter__(self) -> Any:
        rows = [
            (doc_id, data) for doc_id, data in self._docs.items()
            if all(_matches(data, field, op, value) for field, op, value in self._filters)
        ]
        if self._order is not None:
            field, direction = self._order
            rows.sort(
                key=lambda item: (item[1].get(field) is None, item[1].get(field)),
                reverse=direction == "DESCENDING",
            )
        if self._limit is not None:
            rows = rows[: self._limit]
        return iter([FakeSnapshot(doc_id, data) for doc_id, data in rows])


def _matches(data: dict[str, Any], field: str, op: str, value: Any) -> bool:
    if op == "==":
        return data.get(field) == value
    if op == "in":
        return data.get(field) in value
    raise ValueError(f"operador não suportado: {op}")


class FakeBatch:
    def __init__(self, db: FakeFirestore) -> None:
        self._db = db
        self._ops: list[Any] = []

    def set(self, ref: FakeDocumentRef, data: dict[str, Any], merge: bool = False) -> None:
        self._ops.append((ref, data, merge))

    def commit(self) -> None:
        self._db.batch_sizes.append(len(self._ops))
        for ref, data, merge in self._ops:
            ref.set(data, merge=merge)
        self._ops.clear()


class FakeTransaction:
    def __init__(self, db: FakeFirestore) -> None:
        self._db = db

    def get(self, ref_or_query: Any) -> Any:
        self._db._maybe_fail()
        if isinstance(ref_or_query, FakeQuery):
            return list(ref_or_query)
        return ref_or_query.get()

    def set(self, ref: FakeDocumentRef, data: dict[str, Any], merge: bool = False) -> None:
        ref.set(data, merge=merge)

    def update(self, ref: FakeDocumentRef, data: dict[str, Any]) -> None:
        ref.update(data)


class FakeFirestore:
    """Suporta `raise_on="get"` para simular falha e `sleep` para timeout."""

    def __init__(self, raise_on: str | None = None, sleep: float = 0.0) -> None:
        self._collections: dict[str, dict[str, dict[str, Any]]] = {}
        self.raise_on = raise_on
        self.sleep = sleep
        self.batch_sizes: list[int] = []

    def collection(self, name: str) -> FakeCollection:
        return FakeCollection(self, self._collections.setdefault(name, {}))

    def transaction(self) -> FakeTransaction:
        return FakeTransaction(self)

    def batch(self) -> FakeBatch:
        return FakeBatch(self)

    def _maybe_fail(self) -> None:
        if self.sleep:
            time.sleep(self.sleep)
        if self.raise_on == "get":
            from google.api_core.exceptions import GoogleAPICallError

            raise GoogleAPICallError("falha simulada")


class FakeCollection:
    def __init__(self, db: FakeFirestore, docs: dict[str, dict[str, Any]]) -> None:
        self._db = db
        self._docs = docs

    def document(self, doc_id: str | None = None) -> FakeDocumentRef:
        if doc_id is None:
            import uuid

            doc_id = uuid.uuid4().hex
        return FakeDocumentRef(self._db, self._docs, doc_id)

    def where(self, field: str, op: str, value: Any) -> FakeQuery:
        self._maybe_fail()
        return FakeQuery(self._docs).where(field, op, value)

    def stream(self) -> list[FakeSnapshot]:
        self._maybe_fail()
        return list(FakeQuery(self._docs))

    def order_by(self, field: str, direction: str = "ASCENDING") -> FakeQuery:
        self._maybe_fail()
        return FakeQuery(self._docs).order_by(field, direction)

    def limit(self, n: int) -> FakeQuery:
        self._maybe_fail()
        return FakeQuery(self._docs).limit(n)

    def _maybe_fail(self) -> None:
        if self._db.sleep:
            time.sleep(self._db.sleep)
        if self._db.raise_on == "get":
            from google.api_core.exceptions import GoogleAPICallError

            raise GoogleAPICallError("falha simulada")
