from fastapi import APIRouter, Depends, HTTPException, status, Form, File, UploadFile
import os
import shutil
import uuid
from sqlalchemy.orm import Session
from typing import List
from datetime import datetime

from app.database.connection import get_db
from app.database.models import (
    User, ClassSession, StudentEnrollment, Attendance, Note, LectureRecording, Subject,
    MissedClassRecord, LectureAIContent
)
from app.schemas.schemas import MarkAttendanceRequest, NoteCreate, RecordingCreate
from app.auth.security import require_role
from app.services.attendance_utils import (
    compute_student_overall_attendance,
    compute_student_subject_attendance,
)
from app.services.rag.rag_pipeline import ingest_document
from app.services.slot_rotation import (
    get_rotation_info_for_date,
    get_next_instructional_day_info,
    validate_slot_active_for_attendance,
)

try:
    import PyPDF2
except ImportError:
    PyPDF2 = None

router = APIRouter(prefix="/api/faculty", tags=["Faculty Features"])

@router.get("/classes")
def get_faculty_classes(
    date: str = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["faculty"]))
):
    target_date = date or datetime.now().strftime("%Y-%m-%d")
    today_rot = get_rotation_info_for_date(db, target_date)
    next_rot = get_next_instructional_day_info(db, target_date)
    active_slots = set(today_rot["active_slots"])

    sessions = db.query(ClassSession).filter(ClassSession.faculty_id == current_user.id).all()
    result = []
    for s in sessions:
        classroom = s.classroom
        building = classroom.building if classroom else None
        student_count = db.query(StudentEnrollment).filter(StudentEnrollment.class_session_id == s.id).count()
        norm_slot = s.slot.strip().upper() if s.slot else None
        is_active_today = (
            today_rot["is_instructional"] and (norm_slot in active_slots if norm_slot else True)
        )

        result.append({
            "id": s.id,
            "subject_id": s.subject_id,
            "subject_code": s.subject.code,
            "subject_name": s.subject.name,
            "day_of_week": s.day_of_week,
            "slot": norm_slot,
            "is_active_today": is_active_today,
            "today_active_slots": today_rot["active_slots"],
            "today_is_instructional": today_rot["is_instructional"],
            "today_reason": today_rot["reason"],
            "next_day_date": next_rot["date"],
            "next_day_name": next_rot["day_name"],
            "next_day_slots": next_rot["active_slots"],
            "start_time": s.start_time,
            "end_time": s.end_time,
            "building_name": building.name if building else "Main Block",
            "room_number": classroom.room_number if classroom else "TBA",
            "section": s.section,
            "semester": s.semester,
            "total_students": student_count
        })

    return result


@router.get("/classes/{class_id}/students")
def get_class_students(
    class_id: int,
    date: str = datetime.now().strftime("%Y-%m-%d"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["faculty"]))
):
    session = db.query(ClassSession).filter(ClassSession.id == class_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Class session not found.")
    if session.faculty_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to access another faculty's class.")

    enrollments = db.query(StudentEnrollment).filter(StudentEnrollment.class_session_id == class_id).all()
    student_ids = [e.student_id for e in enrollments]

    students = db.query(User).filter(User.id.in_(student_ids)).all() if student_ids else []

    # Get attendance status for the specified date if already marked
    attendance_records = db.query(Attendance).filter(
        Attendance.class_session_id == class_id,
        Attendance.date == date
    ).all()
    attendance_map = {a.student_id: a.status for a in attendance_records}

    result = []
    for st in students:
        # Calculate subject-level attendance % and overall % using shared attendance_utils
        subj_metrics = compute_student_subject_attendance(db, st.id, session.subject_id)
        overall_metrics = compute_student_overall_attendance(db, st.id)
        tot = subj_metrics["total"]
        att = subj_metrics["attended"]
        pct = subj_metrics["percentage"]

        result.append({
            "student_id": st.id,
            "full_name": st.full_name,
            "reg_no": st.reg_no,
            "email": st.email,
            "profile_pic": st.profile_pic,
            "current_status": attendance_map.get(st.id, "present"),
            "attendance_percentage": pct,
            "total_classes": tot,
            "attended_classes": att,
            "overall_attendance_percentage": overall_metrics["percentage"],
            "overall_attended": overall_metrics["attended"],
            "overall_total_classes": overall_metrics["total"],
            "is_low_attendance": subj_metrics["is_low"]
        })

    classroom = session.classroom
    building = classroom.building if classroom else None
    faculty_user = session.faculty or current_user
    slot_allowed, slot_reason, rot_info = validate_slot_active_for_attendance(db, session.slot, date)

    return {
        "class_id": class_id,
        "subject_id": session.subject_id,
        "subject_name": session.subject.name,
        "subject_code": session.subject.code,
        "semester": session.semester,
        "section": session.section,
        "slot": session.slot,
        "is_slot_active": slot_allowed,
        "slot_restriction_reason": slot_reason if not slot_allowed else None,
        "rotation_info": rot_info,
        "start_time": session.start_time,
        "end_time": session.end_time,
        "day_of_week": session.day_of_week,
        "room_number": classroom.room_number if classroom else "TBA",
        "building_name": building.name if building else "Main Block",
        "faculty_name": faculty_user.full_name if faculty_user else "Faculty",
        "date": date,
        "total_enrolled": len(students),
        "students": result
    }


@router.post("/attendance")
def mark_attendance(
    req: MarkAttendanceRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["faculty"]))
):
    session = db.query(ClassSession).filter(ClassSession.id == req.class_session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Class session not found.")
    if session.faculty_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to mark attendance for another faculty's class.")

    slot_allowed, slot_reason, _ = validate_slot_active_for_attendance(db, session.slot, req.date)
    if not slot_allowed:
        raise HTTPException(status_code=400, detail=slot_reason)

    subject = session.subject
    faculty_user = session.faculty or current_user
    time_str = f"{session.start_time} – {session.end_time}"

    # Look for a lecture topic from note or default to subject
    latest_note = db.query(Note).filter(
        (Note.class_session_id == session.id) | (Note.subject_id == session.subject_id)
    ).order_by(Note.created_at.desc()).first()
    default_topic = latest_note.title if latest_note else f"Lecture on {subject.name if subject else 'Subject'}"

    for rec in req.records:
        st_id = rec.get("student_id")
        st_status = rec.get("status", "present")

        existing = db.query(Attendance).filter(
            Attendance.student_id == st_id,
            Attendance.class_session_id == req.class_session_id,
            Attendance.date == req.date
        ).first()

        if existing:
            existing.status = st_status
            existing.marked_by = current_user.id
            att_record = existing
        else:
            att_record = Attendance(
                student_id=st_id,
                class_session_id=req.class_session_id,
                date=req.date,
                status=st_status,
                marked_by=current_user.id
            )
            db.add(att_record)
            db.flush() # ensure att_record.id is populated

        # Automatic Missed Class Detection & Record Creation
        if st_status.lower() == "absent":
            missed_rec = db.query(MissedClassRecord).filter(
                MissedClassRecord.attendance_id == att_record.id
            ).first()

            if not missed_rec:
                missed_rec = MissedClassRecord(
                    student_id=st_id,
                    attendance_id=att_record.id,
                    class_session_id=session.id,
                    subject_id=session.subject_id,
                    faculty_id=session.faculty_id,
                    subject_name=subject.name if subject else "Subject",
                    subject_code=subject.code if subject else "SUBJ",
                    faculty_name=faculty_user.full_name if faculty_user else "Faculty",
                    lecture_topic=default_topic,
                    lecture_date=req.date,
                    lecture_time=time_str,
                    attendance_status="Absent",
                    completion_percentage=0
                )
                db.add(missed_rec)
            else:
                missed_rec.lecture_date = req.date
                missed_rec.lecture_time = time_str
                missed_rec.attendance_status = "Absent"
        else:
            # When marked present or late, remove any existing missed class record
            existing_missed = db.query(MissedClassRecord).filter(
                MissedClassRecord.attendance_id == att_record.id
            ).first()
            if existing_missed:
                db.delete(existing_missed)

    db.commit()
    return {"message": "Attendance successfully recorded and missed class records updated!", "count": len(req.records)}


@router.get("/low-attendance-alerts")
def get_low_attendance_alerts(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["faculty"]))
):
    # Find all sessions taught by faculty
    sessions = db.query(ClassSession).filter(ClassSession.faculty_id == current_user.id).all()
    session_ids = [s.id for s in sessions]

    alerts = []
    seen_pairs = set()
    for session in sessions:
        enrollments = db.query(StudentEnrollment).filter(StudentEnrollment.class_session_id == session.id).all()
        for e in enrollments:
            st = e.student
            pair_key = (st.id, session.subject_id)
            if pair_key in seen_pairs:
                continue
            seen_pairs.add(pair_key)

            metrics = compute_student_subject_attendance(db, st.id, session.subject_id)
            tot = metrics["total"]
            att = metrics["attended"]
            pct = metrics["percentage"]

            if metrics["is_low"]:
                alerts.append({
                    "student_id": st.id,
                    "student_name": st.full_name,
                    "reg_no": st.reg_no,
                    "subject_code": session.subject.code,
                    "subject_name": session.subject.name,
                    "attendance_percentage": pct,
                    "attended": att,
                    "total_classes": tot,
                    "severity": "Critical" if pct < 65.0 else "Warning"
                })

    return alerts


@router.get("/materials")
def get_faculty_materials(
    class_id: int = None,
    subject_id: int = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["faculty"]))
):
    query = db.query(Note).filter(Note.faculty_id == current_user.id)
    if class_id:
        query = query.filter(Note.class_session_id == class_id)
    if subject_id:
        query = query.filter(Note.subject_id == subject_id)
    notes = query.order_by(Note.created_at.desc()).all()
    return [{
        "id": n.id,
        "title": n.title,
        "description": n.description,
        "file_url": n.file_url,
        "link_url": n.link_url,
        "subject_id": n.subject_id,
        "subject_name": n.subject.name if n.subject else "",
        "subject_code": n.subject.code if n.subject else "",
        "class_session_id": n.class_session_id,
        "created_at": n.created_at
    } for n in notes]


@router.delete("/materials/{note_id}")
def delete_faculty_material(
    note_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["faculty"]))
):
    note = db.query(Note).filter(Note.id == note_id).first()
    if not note:
        raise HTTPException(status_code=404, detail="Material not found.")
    if note.faculty_id != current_user.id and current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Not authorized to delete this material.")

    # Invalidate AI content cache for this note
    db.query(LectureAIContent).filter(
        (LectureAIContent.note_id == note_id) | (LectureAIContent.class_session_id == note.class_session_id)
    ).delete()

    db.delete(note)
    db.commit()
    return {"message": "Lecture material deleted successfully and AI cache invalidated."}


@router.put("/materials/{note_id}")
def replace_faculty_material(
    note_id: int,
    title: str = Form(None),
    description: str = Form(None),
    file: UploadFile = File(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["faculty"]))
):
    note = db.query(Note).filter(Note.id == note_id).first()
    if not note:
        raise HTTPException(status_code=404, detail="Material not found.")
    if note.faculty_id != current_user.id and current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Not authorized to edit this material.")

    if title:
        note.title = title
    if description is not None:
        note.description = description
        note.content_text = description

    if file and file.filename:
        backend_dir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
        uploads_dir = os.path.join(backend_dir, "uploads")
        os.makedirs(uploads_dir, exist_ok=True)
        ext = os.path.splitext(file.filename)[1]
        unique_filename = f"{uuid.uuid4()}{ext}"
        file_path = os.path.join(uploads_dir, unique_filename)

        file_content = file.file.read()
        with open(file_path, "wb") as buffer:
            buffer.write(file_content)
        note.file_url = f"/uploads/{unique_filename}"

    # Invalidate previous AI cache for this note/session whenever note is updated or replaced
    db.query(LectureAIContent).filter(
        (LectureAIContent.note_id == note_id) | (LectureAIContent.class_session_id == note.class_session_id)
    ).delete()

    db.commit()
    db.refresh(note)
    return {"message": "Lecture material updated successfully and AI cache invalidated!", "note_id": note.id}


@router.post("/notes")
def upload_note(
    title: str = Form(...),
    description: str = Form(""),
    subject_id: int = Form(...),
    class_session_id: int = Form(None),
    content_text: str = Form(""),
    link_url: str = Form(None),
    file: UploadFile = File(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["faculty"]))
):
    # Verify faculty teaches this subject
    teaches_session = db.query(ClassSession).filter(
        ClassSession.faculty_id == current_user.id,
        ClassSession.subject_id == subject_id
    ).first()
    if not teaches_session:
        raise HTTPException(
            status_code=403,
            detail="You can only upload course materials for subjects you are assigned to teach."
        )

    if class_session_id is None:
        class_session_id = teaches_session.id

    file_url = None
    backend_dir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    uploads_dir = os.path.join(backend_dir, "uploads")
    os.makedirs(uploads_dir, exist_ok=True)
    
    if file and file.filename:
        ext = os.path.splitext(file.filename)[1]
        unique_filename = f"{uuid.uuid4()}{ext}"
        file_path = os.path.join(uploads_dir, unique_filename)
        
        file_content = file.file.read()
        with open(file_path, "wb") as buffer:
            buffer.write(file_content)
            
        file_url = f"/uploads/{unique_filename}"
        
        # Extract text for RAG
        extracted_text = ""
        if file.filename.endswith(".pdf") and PyPDF2:
            try:
                import io
                pdf_reader = PyPDF2.PdfReader(io.BytesIO(file_content))
                for page in pdf_reader.pages:
                    text = page.extract_text()
                    if text: extracted_text += text + "\n"
            except Exception as e:
                print(f"Error parsing PDF for RAG: {e}")
                
        if extracted_text:
            subject = db.query(Subject).filter(Subject.id == subject_id).first()
            subject_name = subject.name if subject else "General"
            try:
                ingest_document(extracted_text, source=file.filename, subject=subject_name)
            except Exception as e:
                print(f"RAG ingest warning: {e}")

    # Invalidate any old AI cache for this class session if new material is uploaded
    if class_session_id:
        db.query(LectureAIContent).filter(LectureAIContent.class_session_id == class_session_id).delete()

    clean_link = link_url.strip() if link_url and link_url.strip() else None
    note = Note(
        title=title,
        description=description,
        content_text=content_text or description or "",
        file_url=file_url,
        link_url=clean_link,
        subject_id=subject_id,
        class_session_id=class_session_id,
        faculty_id=current_user.id
    )
    db.add(note)
    db.commit()
    db.refresh(note)
    return {"message": "Study note uploaded successfully!", "note_id": note.id}


@router.post("/recordings")
def upload_recording(
    req: RecordingCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["faculty"]))
):
    rec = LectureRecording(
        title=req.title,
        recording_url=req.recording_url,
        subject_id=req.subject_id,
        class_session_id=req.class_session_id,
        faculty_id=current_user.id
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return {"message": "Lecture recording added successfully!", "recording_id": rec.id}
