from datetime import date, datetime, timedelta
from typing import Dict, List, Optional, Tuple
from sqlalchemy.orm import Session

from app.database.models import Holiday, RotationConfig

VALID_SLOTS = ("A", "B", "C", "D")
GROUP_AB = ["A", "B"]
GROUP_CD = ["C", "D"]


def parse_iso_date(date_str: Optional[str]) -> date:
    if not date_str:
        return datetime.now().date()
    try:
        return datetime.strptime(date_str.strip()[:10], "%Y-%m-%d").date()
    except ValueError:
        return datetime.now().date()


def get_holiday_map(db: Session) -> Dict[str, str]:
    holidays = db.query(Holiday).all()
    return {h.date: (h.description or "Holiday") for h in holidays}


def get_rotation_settings(db: Session) -> Tuple[date, str]:
    cfg = db.query(RotationConfig).order_by(RotationConfig.id.asc()).first()
    if not cfg:
        return datetime.now().date(), "AB"
    start_d = parse_iso_date(cfg.rotation_start_date)
    group = (cfg.starting_group or "AB").upper()
    if group not in ("AB", "CD"):
        group = "AB"
    return start_d, group


def _is_non_instructional(d: date, holiday_map: Dict[str, str]) -> Tuple[bool, Optional[str]]:
    if d.weekday() == 5:
        return True, "Weekend (Saturday)"
    if d.weekday() == 6:
        return True, "Weekend (Sunday)"
    iso = d.isoformat()
    if iso in holiday_map:
        return True, f"Holiday: {holiday_map[iso]}"
    return False, None


def _count_instructional_steps(start_d: date, target_d: date, holiday_map: Dict[str, str]) -> int:
    """Count instructional weekdays between start_d and target_d (skipping weekends & holidays)."""
    if target_d == start_d:
        return 0
    steps = 0
    if target_d > start_d:
        cur = start_d
        while cur < target_d:
            non_inst, _ = _is_non_instructional(cur, holiday_map)
            if not non_inst:
                steps += 1
            cur += timedelta(days=1)
    else:
        cur = start_d - timedelta(days=1)
        while cur >= target_d:
            non_inst, _ = _is_non_instructional(cur, holiday_map)
            if not non_inst:
                steps += 1
            cur -= timedelta(days=1)
    return steps


def get_rotation_info_for_date(db: Session, target_date_str: Optional[str] = None) -> dict:
    """Return active slot group (A/B or C/D) for target_date, skipping weekends and holidays."""
    target_d = parse_iso_date(target_date_str)
    holiday_map = get_holiday_map(db)
    start_d, start_group = get_rotation_settings(db)

    non_inst, reason = _is_non_instructional(target_d, holiday_map)
    day_name = target_d.strftime("%A")

    if non_inst:
        return {
            "date": target_d.isoformat(),
            "day_name": day_name,
            "is_instructional": False,
            "is_holiday_or_weekend": True,
            "reason": reason,
            "active_slots": [],
            "day_group": None,
            "label": reason,
        }

    steps = _count_instructional_steps(start_d, target_d, holiday_map)
    parity = steps % 2
    if start_group == "AB":
        day_group = "AB" if parity == 0 else "CD"
    else:
        day_group = "CD" if parity == 0 else "AB"

    active_slots = GROUP_AB if day_group == "AB" else GROUP_CD
    return {
        "date": target_d.isoformat(),
        "day_name": day_name,
        "is_instructional": True,
        "is_holiday_or_weekend": False,
        "reason": None,
        "active_slots": active_slots,
        "day_group": day_group,
        "label": f"Slots {' / '.join(active_slots)}",
    }


def get_next_instructional_day_info(db: Session, from_date_str: Optional[str] = None) -> dict:
    """Find the next working (non-weekend, non-holiday) day and its active A/B or C/D slots."""
    base_d = parse_iso_date(from_date_str)
    holiday_map = get_holiday_map(db)
    for offset in range(1, 61):
        candidate = base_d + timedelta(days=offset)
        non_inst, _ = _is_non_instructional(candidate, holiday_map)
        if not non_inst:
            return get_rotation_info_for_date(db, candidate.isoformat())
    return {
        "date": (base_d + timedelta(days=1)).isoformat(),
        "day_name": (base_d + timedelta(days=1)).strftime("%A"),
        "is_instructional": False,
        "is_holiday_or_weekend": True,
        "reason": "No instructional day found",
        "active_slots": [],
        "day_group": None,
        "label": "No classes",
    }


def validate_slot_active_for_attendance(db: Session, slot: Optional[str], date_str: str) -> Tuple[bool, str, dict]:
    """Ensure attendance is only marked when the session's slot is active on that date."""
    info = get_rotation_info_for_date(db, date_str)
    if not info["is_instructional"]:
        return False, f"Attendance cannot be marked on {date_str}: {info['reason']}.", info
    if slot:
        normalized = slot.strip().upper()
        if normalized not in info["active_slots"]:
            active_str = "/".join(info["active_slots"])
            return (
                False,
                f"Slot {normalized} is not active on {date_str} ({info['day_name']}). Only Slots {active_str} are held that day.",
                info,
            )
    return True, "", info
