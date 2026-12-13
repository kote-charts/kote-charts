"""Light result wrappers. Every object keeps the raw JSON in ``.raw``."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Dict, List, Literal, Optional, TypedDict, cast


class FreshnessV1(TypedDict):
    """Freshness evidence for the effective chart scope (wire field names)."""

    schemaVersion: Literal[1]
    state: Literal["fresh", "delayed", "stale", "unknown"]
    reason: Literal[
        "on_schedule", "block_lag", "window_overdue", "dependency_overdue", "evidence_missing",
        "confirmation_lost", "version_mismatch", "slice_unavailable", "calendar_unverified",
    ]
    cadence: Literal["block", "30m", "daily"]
    sourceKind: Optional[Literal["chain", "external", "mixed"]]
    slice: Literal["head", "closedDay", "snapshot"]
    exchange: Optional[str]
    lastIncludedBlockHeight: Optional[int]
    referenceHeight: Optional[int]
    lagBlocks: Optional[int]
    lastRealPointAt: Optional[str]
    publishedAt: Optional[str]
    dataVersion: Optional[str]
    checkedAt: str
    validUntil: str


@dataclass
class ChartData:
    """One chart payload from ``GET /api/v1/public/charts/{id}``.

    ``series`` is a list of rows ``{"t": "2024-01-01", <field>: <number|None>, ...}``.
    Field names and units are documented per chart by :meth:`KoteCharts.metric`.
    """

    id: str
    granularity: Optional[str]
    series: List[Dict[str, Any]]
    raw: Dict[str, Any] = field(repr=False)

    @property
    def freshness(self) -> Optional[FreshnessV1]:
        """Scoped v1 evidence (a copy), or ``None`` if not provided as v1."""
        value = self.raw.get("freshness")
        if isinstance(value, dict) and value.get("schemaVersion") == 1:
            return cast(FreshnessV1, value.copy())
        return None

    @property
    def freshness_revision(self) -> Optional[str]:
        """Opaque freshness snapshot revision, or ``None`` when absent."""
        value = self.raw.get("freshnessRevision")
        return value if isinstance(value, str) else None

    @property
    def range_last_real_point_at(self) -> Optional[str]:
        """Last real point in the returned range as a wire UTC string, if any."""
        value = self.raw.get("rangeLastRealPointAt")
        return value if isinstance(value, str) else None

    @property
    def fields(self) -> List[str]:
        """Numeric field names present in the series (``t`` excluded)."""
        seen: Dict[str, None] = {}
        for row in self.series[-200:]:
            for key, value in row.items():
                if key not in ("t", "partial") and (isinstance(value, (int, float)) or value is None):
                    seen.setdefault(key, None)
        return list(seen)

    @property
    def latest(self) -> Optional[Dict[str, Any]]:
        """The newest closed row, or ``None`` for non-series charts."""
        closed = [r for r in self.series if not r.get("partial")]
        return closed[-1] if closed else None

    def to_pandas(self):  # type: ignore[no-untyped-def]
        """Series as a ``pandas.DataFrame`` indexed by UTC timestamp.

        Requires the optional extra: ``pip install "kotecharts[pandas]"``.
        """
        try:
            import pandas as pd
        except ImportError as exc:  # pragma: no cover - depends on the extra
            raise ImportError('to_pandas() needs pandas: pip install "kotecharts[pandas]"') from exc
        frame = pd.DataFrame(self.series)
        if frame.empty:
            return frame
        frame["t"] = pd.to_datetime(frame["t"], utc=True)
        return frame.set_index("t").sort_index()

    @classmethod
    def from_payload(cls, chart_id: str, payload: Dict[str, Any]) -> "ChartData":
        series = payload.get("series")
        return cls(
            id=str(payload.get("chart") or chart_id),
            granularity=payload.get("granularity"),
            series=list(series) if isinstance(series, list) else [],
            raw=payload,
        )
