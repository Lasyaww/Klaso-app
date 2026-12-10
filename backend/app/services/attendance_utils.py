from typing import Iterable
from sqlalchemy.orm import Session
from app.database.models import Attendance, ClassSession

PRESENT_STATUSES = {"present", "late"}


def calculate_percentage(attended: int, total: int) -> float:
    """Return attendance percentage rounded to 1 decimal place (0.0 when no classes held)."""
    return round((attended / total) * 100, 1) if total > 0 else 0.0


def get_attendance_status(percentage: float, total: int) -> str:
    """Return consistent attendance health label from percentage and conducted class count."""
    if total == 0:
        return "No Data"
    if percentage >= 75.0:
        return "Good"
    if percentage >= 65.0:
        return "Warning"
    return "Critical"


def summarize_attendance_logs(logs: Iterable[Attendance]) -> dict:
    """Compute attended, missed, total, 1-decimal percentage, and low-attendance flag from Attendance rows."""
    logs_list = list(logs)
    total = len(logs_list)
    attended = sum(1 for rec in logs_list if (rec.status or "").strip().lower() in PRESENT_STATUSES)
    missed = sum(1 for rec in logs_list if (rec.status or "").strip().lower() == "absent")
    percentage = calculate_percentage(attended, total)
    status = get_attendance_status(percentage, total)
    return {
        "total": total,
        "attended": attended,
        "missed": missed,
        "percentage": percentage,
        "status": status,
        "is_low": total > 0 and percentage < 75.0,
    }


def compute_student_overall_attendance(db: Session, student_id: int) -> dict:
    """Calculate a student's real overall attendance across all recorded attendance entries."""
    logs = db.query(Attendance).filter(Attendance.student_id == student_id).all()
    return summarize_attendance_logs(logs)


def compute_student_subject_attendance(db: Session, student_id: int, subject_id: int) -> dict:
    """Calculate a student's real attendance for a specific subject across all its sessions."""
    session_ids = [
        row[0] for row in db.query(ClassSession.id).filter(ClassSession.subject_id == subject_id).all()
    ]
    if not session_ids:
        return summarize_attendance_logs([])
    logs = (
        db.query(Attendance)
        .filter(
            Attendance.student_id == student_id,
            Attendance.class_session_id.in_(session_ids),
        )
        .all()
    )
    return summarize_attendance_logs(logs)
