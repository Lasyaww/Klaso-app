from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import Optional

from app.database.connection import get_db
from app.database.models import User, Note, LectureRecording, Subject, StudentEnrollment, ClassSession
from app.auth.security import get_current_user

router = APIRouter(tags=["Notes & Materials"])


def _get_student_enrolled_subject_ids(db: Session, student_id: int) -> list:
    enrollments = db.query(StudentEnrollment).filter(StudentEnrollment.student_id == student_id).all()
    session_ids = [e.class_session_id for e in enrollments]
    if not session_ids:
        return []
    sessions = db.query(ClassSession).filter(ClassSession.id.in_(session_ids)).all()
    return sorted({s.subject_id for s in sessions})


def _list_materials_impl(
    subject_id: Optional[int],
    db: Session,
    current_user: User,
):
    query = db.query(Note)

    if current_user.role == "student":
        enrolled_subject_ids = _get_student_enrolled_subject_ids(db, current_user.id)
        if subject_id is not None and subject_id not in enrolled_subject_ids:
            raise HTTPException(
                status_code=403,
                detail="Access denied: You can only view materials for subjects you are enrolled in."
            )
        if not enrolled_subject_ids:
            return []
        query = query.filter(Note.subject_id.in_(enrolled_subject_ids))
    elif current_user.role == "faculty":
        taught_sessions = db.query(ClassSession).filter(ClassSession.faculty_id == current_user.id).all()
        taught_subject_ids = sorted({s.subject_id for s in taught_sessions})
        if subject_id is not None:
            query = query.filter(Note.subject_id == subject_id)
        elif taught_subject_ids:
            query = query.filter((Note.faculty_id == current_user.id) | (Note.subject_id.in_(taught_subject_ids)))
        else:
            query = query.filter(Note.faculty_id == current_user.id)

    if subject_id is not None:
        query = query.filter(Note.subject_id == subject_id)

    notes = query.order_by(Note.created_at.desc()).all()

    return [{
        "id": n.id,
        "title": n.title,
        "description": n.description,
        "content_text": n.content_text,
        "file_url": n.file_url,
        "link_url": n.link_url,
        "subject_id": n.subject_id,
        "subject_code": n.subject.code if n.subject else "",
        "subject_name": n.subject.name if n.subject else "",
        "faculty_id": n.faculty_id,
        "faculty_name": n.faculty.full_name if n.faculty else "Faculty",
        "created_at": n.created_at,
    } for n in notes]


@router.get("/api/notes", include_in_schema=False)
@router.get("/api/notes/")
def get_all_notes(
    subject_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return _list_materials_impl(subject_id, db, current_user)


@router.get("/api/materials", include_in_schema=False)
@router.get("/api/materials/")
def get_materials(
    subject_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return _list_materials_impl(subject_id, db, current_user)


@router.get("/api/materials/subjects")
def get_accessible_material_subjects(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Return subjects available to the current user (enrolled for student, taught for faculty, all for admin)."""
    if current_user.role == "student":
        subj_ids = _get_student_enrolled_subject_ids(db, current_user.id)
        subjects = db.query(Subject).filter(Subject.id.in_(subj_ids)).order_by(Subject.code.asc()).all() if subj_ids else []
    elif current_user.role == "faculty":
        sessions = db.query(ClassSession).filter(ClassSession.faculty_id == current_user.id).all()
        subj_ids = sorted({s.subject_id for s in sessions})
        subjects = db.query(Subject).filter(Subject.id.in_(subj_ids)).order_by(Subject.code.asc()).all() if subj_ids else []
    else:
        subjects = db.query(Subject).order_by(Subject.code.asc()).all()

    result = []
    for subj in subjects:
        mat_count = db.query(Note).filter(Note.subject_id == subj.id).count()
        sess = (
            db.query(ClassSession)
            .filter(ClassSession.subject_id == subj.id)
            .order_by(ClassSession.slot.isnot(None).desc(), ClassSession.id.desc())
            .first()
        )
        result.append({
            "subject_id": subj.id,
            "subject_code": subj.code,
            "subject_name": subj.name,
            "semester_number": subj.semester_number,
            "slot": sess.slot if sess else None,
            "faculty_name": sess.faculty.full_name if sess and sess.faculty else None,
            "material_count": mat_count,
        })
    return result


@router.get("/api/notes/recordings")
def get_all_recordings(
    subject_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(LectureRecording)
    if current_user.role == "student":
        enrolled_ids = _get_student_enrolled_subject_ids(db, current_user.id)
        if subject_id is not None and subject_id not in enrolled_ids:
            raise HTTPException(status_code=403, detail="Access denied for unenrolled subject.")
        if not enrolled_ids:
            return []
        query = query.filter(LectureRecording.subject_id.in_(enrolled_ids))
    if subject_id is not None:
        query = query.filter(LectureRecording.subject_id == subject_id)
    recs = query.order_by(LectureRecording.created_at.desc()).all()

    return [{
        "id": r.id,
        "title": r.title,
        "recording_url": r.recording_url,
        "subject_id": r.subject_id,
        "subject_name": r.subject.name if r.subject else "",
        "created_at": r.created_at,
    } for r in recs]
