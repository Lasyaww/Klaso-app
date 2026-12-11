from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import Optional

from app.database.connection import get_db
from app.database.models import (
    User, Subject, ClassSession, StudentEnrollment, Assessment, AssessmentMark
)
from app.schemas.schemas import AssessmentCreateRequest, AssessmentMarksSaveRequest
from app.auth.security import require_role

router = APIRouter(tags=["Assessments & Results"])

ALLOWED_ASSESSMENT_TYPES = {"internal": "Internal", "quiz": "Quiz", "assignment": "Assignment", "exam": "Exam"}


def _faculty_teaches_subject(db: Session, faculty_id: int, subject_id: int) -> bool:
    return (
        db.query(ClassSession)
        .filter(ClassSession.faculty_id == faculty_id, ClassSession.subject_id == subject_id)
        .first()
        is not None
    )


def _enrolled_student_ids_for_subject(db: Session, subject_id: int) -> list:
    sessions = db.query(ClassSession).filter(ClassSession.subject_id == subject_id).all()
    sess_ids = [s.id for s in sessions]
    if not sess_ids:
        return []
    enrollments = db.query(StudentEnrollment).filter(StudentEnrollment.class_session_id.in_(sess_ids)).all()
    return sorted({e.student_id for e in enrollments})


@router.get("/api/faculty/assessments")
def get_faculty_assessments(
    subject_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["faculty"]))
):
    query = db.query(Assessment).filter(Assessment.faculty_id == current_user.id)
    if subject_id is not None:
        query = query.filter(Assessment.subject_id == subject_id)
    assessments = query.order_by(Assessment.assessment_date.desc(), Assessment.id.desc()).all()

    result = []
    for a in assessments:
        enrolled_ids = _enrolled_student_ids_for_subject(db, a.subject_id)
        graded_count = db.query(AssessmentMark).filter(AssessmentMark.assessment_id == a.id).count()
        result.append({
            "id": a.id,
            "name": a.name,
            "subject_id": a.subject_id,
            "subject_code": a.subject.code if a.subject else "",
            "subject_name": a.subject.name if a.subject else "",
            "assessment_type": a.assessment_type,
            "max_marks": a.max_marks,
            "assessment_date": a.assessment_date,
            "description": a.description,
            "graded_count": graded_count,
            "enrolled_count": len(enrolled_ids),
            "created_at": a.created_at,
        })
    return result


@router.post("/api/faculty/assessments")
def create_assessment(
    req: AssessmentCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["faculty"]))
):
    subject = db.query(Subject).filter(Subject.id == req.subject_id).first()
    if not subject:
        raise HTTPException(status_code=404, detail="Subject not found.")

    if not _faculty_teaches_subject(db, current_user.id, req.subject_id):
        raise HTTPException(status_code=403, detail="You can only create assessments for subjects you teach.")

    norm_type = ALLOWED_ASSESSMENT_TYPES.get((req.assessment_type or "").strip().lower())
    if not norm_type:
        raise HTTPException(
            status_code=400,
            detail="Assessment type must be one of: Internal, Quiz, Assignment, Exam."
        )

    assessment = Assessment(
        subject_id=req.subject_id,
        faculty_id=current_user.id,
        name=req.name.strip(),
        assessment_type=norm_type,
        max_marks=float(req.max_marks),
        assessment_date=req.assessment_date.strip(),
        description=req.description.strip() if req.description else None,
    )
    db.add(assessment)
    db.commit()
    db.refresh(assessment)

    return {
        "message": "Assessment created successfully.",
        "assessment": {
            "id": assessment.id,
            "name": assessment.name,
            "subject_id": assessment.subject_id,
            "subject_code": subject.code,
            "subject_name": subject.name,
            "assessment_type": assessment.assessment_type,
            "max_marks": assessment.max_marks,
            "assessment_date": assessment.assessment_date,
            "description": assessment.description,
            "graded_count": 0,
            "enrolled_count": len(_enrolled_student_ids_for_subject(db, subject.id)),
        },
    }


@router.delete("/api/faculty/assessments/{assessment_id}")
def delete_assessment(
    assessment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["faculty"]))
):
    assessment = db.query(Assessment).filter(Assessment.id == assessment_id).first()
    if not assessment:
        raise HTTPException(status_code=404, detail="Assessment not found.")
    if assessment.faculty_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to delete another faculty member's assessment.")
    db.delete(assessment)
    db.commit()
    return {"message": "Assessment deleted successfully."}


@router.get("/api/faculty/assessments/{assessment_id}/marks")
def get_assessment_marks(
    assessment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["faculty"]))
):
    assessment = db.query(Assessment).filter(Assessment.id == assessment_id).first()
    if not assessment:
        raise HTTPException(status_code=404, detail="Assessment not found.")
    if assessment.faculty_id != current_user.id or not _faculty_teaches_subject(db, current_user.id, assessment.subject_id):
        raise HTTPException(status_code=403, detail="Not authorized to manage marks for this assessment.")

    enrolled_ids = _enrolled_student_ids_for_subject(db, assessment.subject_id)
    students = (
        db.query(User)
        .filter(User.id.in_(enrolled_ids), User.role == "student")
        .order_by(User.full_name.asc())
        .all()
        if enrolled_ids
        else []
    )
    existing_marks = db.query(AssessmentMark).filter(AssessmentMark.assessment_id == assessment_id).all()
    marks_map = {m.student_id: m for m in existing_marks}

    student_rows = []
    for st in students:
        m = marks_map.get(st.id)
        student_rows.append({
            "student_id": st.id,
            "full_name": st.full_name,
            "reg_no": st.reg_no,
            "email": st.email,
            "marks_obtained": m.marks_obtained if m else None,
            "remarks": m.remarks if m else "",
            "percentage": round((m.marks_obtained / assessment.max_marks) * 100, 1) if m and assessment.max_marks > 0 else None,
        })

    return {
        "assessment": {
            "id": assessment.id,
            "name": assessment.name,
            "subject_id": assessment.subject_id,
            "subject_code": assessment.subject.code if assessment.subject else "",
            "subject_name": assessment.subject.name if assessment.subject else "",
            "assessment_type": assessment.assessment_type,
            "max_marks": assessment.max_marks,
            "assessment_date": assessment.assessment_date,
            "description": assessment.description,
        },
        "students": student_rows,
    }


@router.put("/api/faculty/assessments/{assessment_id}/marks")
def save_assessment_marks(
    assessment_id: int,
    req: AssessmentMarksSaveRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["faculty"]))
):
    assessment = db.query(Assessment).filter(Assessment.id == assessment_id).first()
    if not assessment:
        raise HTTPException(status_code=404, detail="Assessment not found.")
    if assessment.faculty_id != current_user.id or not _faculty_teaches_subject(db, current_user.id, assessment.subject_id):
        raise HTTPException(status_code=403, detail="Not authorized to award marks for this assessment.")

    enrolled_ids = set(_enrolled_student_ids_for_subject(db, assessment.subject_id))

    for entry in req.marks:
        if entry.student_id not in enrolled_ids:
            raise HTTPException(
                status_code=400,
                detail=f"Student ID {entry.student_id} is not enrolled in this subject."
            )
        if entry.marks_obtained < 0 or entry.marks_obtained > assessment.max_marks:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid marks ({entry.marks_obtained}): must be between 0 and {assessment.max_marks}."
            )

    updated = 0
    for entry in req.marks:
        existing = db.query(AssessmentMark).filter(
            AssessmentMark.assessment_id == assessment_id,
            AssessmentMark.student_id == entry.student_id,
        ).first()
        if existing:
            existing.marks_obtained = round(float(entry.marks_obtained), 2)
            existing.remarks = entry.remarks.strip() if entry.remarks else None
        else:
            db.add(AssessmentMark(
                assessment_id=assessment_id,
                student_id=entry.student_id,
                marks_obtained=round(float(entry.marks_obtained), 2),
                remarks=entry.remarks.strip() if entry.remarks else None,
            ))
        updated += 1

    db.commit()
    return {"message": f"Saved marks for {updated} student(s).", "count": updated}


@router.get("/api/students/results")
def get_student_results(
    subject_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["student"]))
):
    enrollments = db.query(StudentEnrollment).filter(StudentEnrollment.student_id == current_user.id).all()
    sess_ids = [e.class_session_id for e in enrollments]
    sessions = db.query(ClassSession).filter(ClassSession.id.in_(sess_ids)).all() if sess_ids else []
    enrolled_subject_ids = sorted({s.subject_id for s in sessions})

    if subject_id is not None and subject_id not in enrolled_subject_ids:
        raise HTTPException(status_code=403, detail="You are not enrolled in this subject.")

    subjects = (
        db.query(Subject).filter(Subject.id.in_(enrolled_subject_ids)).order_by(Subject.code.asc()).all()
        if enrolled_subject_ids
        else []
    )
    enrolled_subjects_list = [
        {"subject_id": s.id, "subject_code": s.code, "subject_name": s.name}
        for s in subjects
    ]

    target_subject_ids = [subject_id] if subject_id is not None else enrolled_subject_ids
    if not target_subject_ids:
        return {
            "subjects": [],
            "results": [],
            "summary": {"total_obtained": 0.0, "total_max": 0.0, "overall_percentage": 0.0, "assessment_count": 0},
        }

    assessments = (
        db.query(Assessment)
        .filter(Assessment.subject_id.in_(target_subject_ids))
        .order_by(Assessment.assessment_date.desc(), Assessment.id.desc())
        .all()
    )
    assessment_ids = [a.id for a in assessments]
    my_marks = (
        db.query(AssessmentMark)
        .filter(AssessmentMark.student_id == current_user.id, AssessmentMark.assessment_id.in_(assessment_ids))
        .all()
        if assessment_ids
        else []
    )
    marks_by_assessment = {m.assessment_id: m for m in my_marks}

    results = []
    total_obtained = 0.0
    total_max = 0.0
    for a in assessments:
        m = marks_by_assessment.get(a.id)
        if not m:
            continue
        pct = round((m.marks_obtained / a.max_marks) * 100, 1) if a.max_marks > 0 else 0.0
        total_obtained += m.marks_obtained
        total_max += a.max_marks
        results.append({
            "assessment_id": a.id,
            "subject_id": a.subject_id,
            "subject_code": a.subject.code if a.subject else "",
            "subject_name": a.subject.name if a.subject else "",
            "assessment_name": a.name,
            "assessment_type": a.assessment_type,
            "assessment_date": a.assessment_date,
            "marks_obtained": m.marks_obtained,
            "max_marks": a.max_marks,
            "percentage": pct,
            "remarks": m.remarks or "",
        })

    overall_pct = round((total_obtained / total_max) * 100, 1) if total_max > 0 else 0.0
    return {
        "subjects": enrolled_subjects_list,
        "results": results,
        "summary": {
            "total_obtained": round(total_obtained, 2),
            "total_max": round(total_max, 2),
            "overall_percentage": overall_pct,
            "assessment_count": len(results),
        },
    }
