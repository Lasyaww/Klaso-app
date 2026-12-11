from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
from datetime import datetime

from app.database.connection import get_db
from app.database.models import (
    User, Attendance, ClassSession, Subject, Classroom, Building, StudentEnrollment,
    MissedClassRecord, Note
)
from app.auth.security import require_role
from app.services.attendance_utils import (
    calculate_percentage,
    get_attendance_status,
    summarize_attendance_logs,
)
from app.services.slot_rotation import (
    get_rotation_info_for_date,
    get_next_instructional_day_info,
)

router = APIRouter(prefix="/api/students", tags=["Student Features"])

@router.get("/attendance")
def get_student_attendance(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["student"]))
):
    student_id = current_user.id
    
    import re
    year_str = str(current_user.year or "3")
    match = re.search(r'\d', year_str)
    year_num = int(match.group()) if match else 3
    sem_num = (year_num * 2) - 1
    
    def get_ordinal(n):
        if 11 <= (n % 100) <= 13: return str(n) + 'th'
        return str(n) + {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')
        
    target_sem_str = f"{get_ordinal(sem_num)} Semester"

    # Get subjects where student has enrollments or attendance
    enrollments = db.query(StudentEnrollment).filter(StudentEnrollment.student_id == student_id).all()
    enrolled_session_ids = [e.class_session_id for e in enrollments]
    
    attendance_records = db.query(Attendance).filter(Attendance.student_id == student_id).all()
    attended_session_ids = [a.class_session_id for a in attendance_records]
    
    all_session_ids = list(set(enrolled_session_ids + attended_session_ids))
    
    if all_session_ids:
        sessions = db.query(ClassSession).filter(ClassSession.id.in_(all_session_ids)).all()
        subject_ids = list(set([s.subject_id for s in sessions]))
        subjects = db.query(Subject).filter(Subject.id.in_(subject_ids)).all()
    else:
        subjects = []
    subjects_summary = []
    total_all_classes = 0
    total_all_attended = 0
    missed_records = []
    created_missed_record = False

    for subj in subjects:
        sessions_for_subj = db.query(ClassSession).filter(ClassSession.subject_id == subj.id).all()
        session_ids = [s.id for s in sessions_for_subj]
        
        records = []
        session = None
        if session_ids:
            records = db.query(Attendance).filter(
                Attendance.student_id == student_id,
                Attendance.class_session_id.in_(session_ids)
            ).all()
            
            if records:
                session = db.query(ClassSession).filter(ClassSession.id == records[0].class_session_id).first()

        if not session:
            session = db.query(ClassSession).join(StudentEnrollment).filter(
                ClassSession.subject_id == subj.id,
                StudentEnrollment.student_id == student_id
            ).first()

            if not session:
                session = db.query(ClassSession).filter(
                    ClassSession.subject_id == subj.id,
                    ClassSession.semester == target_sem_str,
                    ClassSession.section == (current_user.section or "Section A")
                ).first()

        fac_name = session.faculty.full_name if session and session.faculty else "Faculty"

        metrics = summarize_attendance_logs(records)
        total = metrics["total"]
        attended = metrics["attended"]
        missed = metrics["missed"]
        percentage = metrics["percentage"]
        status = metrics["status"]

        total_all_classes += total
        total_all_attended += attended

        subjects_summary.append({
            "subject_id": subj.id,
            "subject_code": subj.code,
            "subject_name": subj.name,
            "faculty_name": fac_name,
            "total_classes": total,
            "attended": attended,
            "missed": missed,
            "percentage": percentage,
            "status": status
        })

        if session:
            classroom = session.classroom
            building = classroom.building if classroom else None
            for r in [rec for rec in records if rec.status == "absent"]:
                m_rec = db.query(MissedClassRecord).filter(
                    MissedClassRecord.attendance_id == r.id
                ).first()

                if not m_rec:
                    latest_note = db.query(Note).filter(
                        (Note.class_session_id == session.id) | (Note.subject_id == subj.id)
                    ).order_by(Note.created_at.desc()).first()
                    default_topic = latest_note.title if latest_note else f"Lecture on {subj.name}"

                    m_rec = MissedClassRecord(
                        student_id=student_id,
                        attendance_id=r.id,
                        class_session_id=session.id,
                        subject_id=subj.id,
                        faculty_id=session.faculty_id,
                        subject_name=subj.name,
                        subject_code=subj.code,
                        faculty_name=fac_name,
                        lecture_topic=default_topic,
                        lecture_date=r.date,
                        lecture_time=f"{session.start_time} – {session.end_time}",
                        attendance_status="Absent",
                        completion_percentage=0
                    )
                    db.add(m_rec)
                    db.flush()
                    created_missed_record = True

                missed_records.append({
                    "id": m_rec.id,
                    "missed_class_id": m_rec.id,
                    "attendance_id": r.id,
                    "student_id": student_id,
                    "class_session_id": session.id,
                    "subject_id": subj.id,
                    "subject_code": subj.code,
                    "subject_name": subj.name,
                    "faculty_name": fac_name,
                    "lecture_topic": m_rec.lecture_topic,
                    "date": r.date,
                    "time": f"{session.start_time} – {session.end_time}",
                    "building_name": building.name if building else "Main Block",
                    "block": building.block if building else "",
                    "room_number": classroom.room_number if classroom else "TBA",
                    "status": "Absent",
                    "completion_percentage": m_rec.completion_percentage,
                    "read_notes_completed": m_rec.read_notes_completed,
                    "review_summary_completed": m_rec.review_summary_completed,
                    "review_topics_completed": m_rec.review_topics_completed,
                    "practice_quiz_completed": m_rec.practice_quiz_completed,
                    "quiz_score": m_rec.quiz_score
                })

    if created_missed_record:
        db.commit()
            
    # Sort missed records by date descending
    missed_records.sort(key=lambda x: x["date"], reverse=True)

    overall_percentage = calculate_percentage(total_all_attended, total_all_classes)
    overall_status = get_attendance_status(overall_percentage, total_all_classes)

    low_subjects = [s for s in subjects_summary if s["percentage"] < 75.0 and s["total_classes"] > 0]

    return {
        "overall_percentage": overall_percentage,
        "total_classes": total_all_classes,
        "total_attended": total_all_attended,
        "total_missed": total_all_classes - total_all_attended,
        "required_percentage": 75.0,
        "status": overall_status,
        "low_subjects": low_subjects,
        "subjects": subjects_summary,
        "missed_records": missed_records
    }


def _get_student_enrolled_sessions(db: Session, student_id: int) -> list:
    enrollments = db.query(StudentEnrollment).filter(StudentEnrollment.student_id == student_id).all()
    session_ids = [e.class_session_id for e in enrollments]
    if not session_ids:
        return []
    return db.query(ClassSession).filter(ClassSession.id.in_(session_ids)).all()


def _serialize_session_item(s: ClassSession) -> dict:
    classroom = s.classroom
    building = classroom.building if classroom else None
    return {
        "id": s.id,
        "subject_id": s.subject_id,
        "subject_code": s.subject.code if s.subject else "",
        "subject_name": s.subject.name if s.subject else "",
        "faculty_name": s.faculty.full_name if s.faculty else "Unassigned",
        "slot": s.slot.upper() if s.slot else None,
        "day_of_week": s.day_of_week,
        "start_time": s.start_time,
        "end_time": s.end_time,
        "building_name": building.name if building else "Main Block",
        "block": building.block if building else "",
        "room_number": classroom.room_number if classroom else "TBA",
        "floor": classroom.floor if classroom else "",
        "building": building.name if building else "Main Block",
        "room": classroom.room_number if classroom else "TBA",
    }


@router.get("/today-classes")
def get_today_classes(
    date: str = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["student"]))
):
    sessions = _get_student_enrolled_sessions(db, current_user.id)
    target_date = date or datetime.now().strftime("%Y-%m-%d")
    rot_info = get_rotation_info_for_date(db, target_date)

    if not rot_info["is_instructional"]:
        return []

    active_slots = set(rot_info["active_slots"])
    today_name = rot_info["day_name"]

    filtered = []
    for s in sessions:
        norm_slot = s.slot.strip().upper() if s.slot else None
        if norm_slot:
            if norm_slot in active_slots:
                filtered.append(s)
        elif s.day_of_week == today_name:
            filtered.append(s)

    return [_serialize_session_item(s) for s in filtered]


@router.get("/rotation-schedule")
def get_student_rotation_schedule(
    date: str = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["student"]))
):
    """Return today's active A/B or C/D slots & classes, next instructional day's slots & classes, and enrolled 4-slot assignments."""
    target_date = date or datetime.now().strftime("%Y-%m-%d")
    today_rot = get_rotation_info_for_date(db, target_date)
    next_rot = get_next_instructional_day_info(db, target_date)
    sessions = _get_student_enrolled_sessions(db, current_user.id)

    def _classes_for_slots(active_list: list, is_instr: bool) -> list:
        if not is_instr:
            return []
        slot_set = set(active_list)
        matched = [
            _serialize_session_item(s)
            for s in sessions
            if s.slot and s.slot.strip().upper() in slot_set
        ]
        matched.sort(key=lambda x: (x["slot"] or "Z", x["start_time"] or ""))
        return matched

    slot_assignments = {}
    for s in sessions:
        key = s.slot.strip().upper() if s.slot else None
        if key:
            slot_assignments[key] = _serialize_session_item(s)

    return {
        "today": {
            **today_rot,
            "classes": _classes_for_slots(today_rot["active_slots"], today_rot["is_instructional"]),
        },
        "next_day": {
            **next_rot,
            "classes": _classes_for_slots(next_rot["active_slots"], next_rot["is_instructional"]),
        },
        "slot_assignments": [
            {"slot": sl, "assigned": sl in slot_assignments, "session": slot_assignments.get(sl)}
            for sl in ["A", "B", "C", "D"]
        ],
    }


@router.get("/timetable")
def get_timetable(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["student"]))
):
    sessions = _get_student_enrolled_sessions(db, current_user.id)
    days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
    timetable_by_day = {day: [] for day in days}

    # Build weekday map aligned with A/B & C/D slot rotation across the upcoming week starting today
    today_d = datetime.now().date()
    day_index = {}
    from datetime import timedelta
    # Build current week (Monday-Saturday) dates and evaluate rotation cleanly
    monday = today_d - timedelta(days=today_d.weekday())
    for offset, day_name in enumerate(days):
        d_str = (monday + timedelta(days=offset)).isoformat()
        day_index[day_name] = get_rotation_info_for_date(db, d_str)

    for day in days:
        rot = day_index[day]
        if not rot["is_instructional"]:
            continue
        active_slots = set(rot["active_slots"])
        for s in sessions:
            norm_slot = s.slot.strip().upper() if s.slot else None
            if norm_slot:
                if norm_slot in active_slots:
                    item = _serialize_session_item(s)
                    item["day_of_week"] = day
                    item["rotation_group"] = rot["day_group"]
                    timetable_by_day[day].append(item)
            elif s.day_of_week == day:
                timetable_by_day[day].append(_serialize_session_item(s))

    return timetable_by_day



