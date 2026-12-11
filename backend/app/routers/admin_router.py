from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List, Optional

from app.database.connection import get_db
from app.database.models import (
    User, Subject, ClassSession, Building, Classroom, AuthorizedDomain, Attendance,
    StudentEnrollment, ApprovedRoster, RotationConfig, Holiday
)
from app.schemas.schemas import (
    RosterCreate, UserCreateAdmin, AdminSubjectCreate, AdminSlotSessionCreate,
    RotationConfigUpdate, HolidayCreate
)
from app.auth.security import require_role, get_password_hash
from app.services.attendance_utils import summarize_attendance_logs
from app.services.slot_rotation import get_rotation_info_for_date, get_next_instructional_day_info, VALID_SLOTS

router = APIRouter(prefix="/api/admin", tags=["Admin Control Panel"])

@router.get("/dashboard-stats")
def get_admin_dashboard_stats(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"]))
):
    total_students = db.query(User).filter(User.role == "student").count()
    total_faculty = db.query(User).filter(User.role == "faculty").count()
    total_subjects = db.query(Subject).count()
    total_classes = db.query(ClassSession).count()

    all_attendance = db.query(Attendance).all()
    system_metrics = summarize_attendance_logs(all_attendance)
    tot_logs = system_metrics["total"]
    system_attendance_pct = system_metrics["percentage"]

    logs_by_student = {}
    for rec in all_attendance:
        logs_by_student.setdefault(rec.student_id, []).append(rec)

    students = db.query(User).filter(User.role == "student").all()
    low_count = sum(
        1 for st in students if summarize_attendance_logs(logs_by_student.get(st.id, []))["is_low"]
    )

    return {
        "total_students": total_students,
        "total_faculty": total_faculty,
        "total_subjects": total_subjects,
        "total_classes": total_classes,
        "total_attendance_records": tot_logs,
        "overall_attendance_pct": system_attendance_pct,
        "low_attendance_students": low_count
    }


# Approved Roster Management (Pre-authorizing Students & Faculty for Signup)
@router.get("/roster")
def get_approved_roster(
    role: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"]))
):
    query = db.query(ApprovedRoster)
    if role:
        query = query.filter(ApprovedRoster.role == role)
    return query.order_by(ApprovedRoster.id.desc()).all()


@router.post("/roster")
def add_to_approved_roster(
    req: RosterCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"]))
):
    email = req.email.lower().strip()
    reg_no = req.reg_no.upper().strip()

    # Check if already exists in roster
    existing = db.query(ApprovedRoster).filter(
        (ApprovedRoster.email == email) | (ApprovedRoster.reg_no == reg_no)
    ).first()

    if existing:
        raise HTTPException(
            status_code=400,
            detail=f"Pre-authorized roster entry for email '{email}' or ID '{reg_no}' already exists."
        )

    roster_entry = ApprovedRoster(
        email=email,
        reg_no=reg_no,
        full_name=req.full_name,
        role=req.role,
        department=req.department or "Computer Science",
        year=req.year or "3rd Year",
        section=req.section or "Section A",
        designation=req.designation or "Assistant Professor",
        is_registered=True  # Auto-registered
    )
    db.add(roster_entry)

    # Auto-create the User account so they are saved immediately
    default_password = "Klaso123"
    
    new_user = User(
        email=email,
        password_hash=get_password_hash(default_password),
        role=req.role,
        full_name=req.full_name,
        reg_no=reg_no,
        department=req.department or "Computer Science",
        year=req.year or "3rd Year",
        section=req.section or "Section A",
        designation=req.designation or "Assistant Professor",
        profile_pic=None,
        is_active=True
    )
    db.add(new_user)
    
    db.commit()
    db.refresh(roster_entry)
    db.refresh(new_user)
    
    # Auto-enroll new student in all available class sessions so their dashboard is populated
    if new_user.role == "student":
        sessions = db.query(ClassSession).all()
        for sess in sessions:
            db.add(StudentEnrollment(student_id=new_user.id, class_session_id=sess.id))
        db.commit()
    
    # Return roster entry along with new user ID so frontend can update lists
    roster_dict = {
        "id": roster_entry.id,
        "email": roster_entry.email,
        "reg_no": roster_entry.reg_no,
        "full_name": roster_entry.full_name,
        "role": roster_entry.role,
        "department": roster_entry.department,
        "is_registered": roster_entry.is_registered,
        "created_at": roster_entry.created_at,
        "user_obj": {
            "id": new_user.id,
            "email": new_user.email,
            "role": new_user.role,
            "full_name": new_user.full_name,
            "reg_no": new_user.reg_no,
            "department": new_user.department,
            "year": new_user.year,
            "section": new_user.section,
            "designation": new_user.designation,
            "is_active": new_user.is_active,
            "created_at": new_user.created_at
        }
    }
    return roster_dict


# Email Domain Management
@router.get("/domains")
def get_authorized_domains(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"]))
):
    return db.query(AuthorizedDomain).all()


@router.post("/domains")
def add_authorized_domain(
    domain_data: dict,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"]))
):
    dom_str = domain_data.get("domain", "").lower().strip()
    if not dom_str:
        raise HTTPException(status_code=400, detail="Domain string is required.")

    existing = db.query(AuthorizedDomain).filter(AuthorizedDomain.domain == dom_str).first()
    if existing:
        return existing

    new_dom = AuthorizedDomain(domain=dom_str, is_active=True)
    db.add(new_dom)
    db.commit()
    db.refresh(new_dom)
    return new_dom


# User Management (CRUD)
@router.get("/users")
def get_all_users(
    role: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"]))
):
    query = db.query(User)
    if role:
        query = query.filter(User.role == role)
    users = query.order_by(User.id.desc()).all()

    all_attendance = db.query(Attendance).all()
    logs_by_student = {}
    for rec in all_attendance:
        logs_by_student.setdefault(rec.student_id, []).append(rec)

    result = []
    for u in users:
        item = {
            "id": u.id,
            "email": u.email,
            "role": u.role,
            "full_name": u.full_name,
            "reg_no": u.reg_no,
            "department": u.department,
            "year": u.year,
            "section": u.section,
            "designation": u.designation,
            "is_active": u.is_active,
            "created_at": u.created_at,
        }
        if u.role == "student":
            metrics = summarize_attendance_logs(logs_by_student.get(u.id, []))
            item.update({
                "overall_attendance_percentage": metrics["percentage"],
                "attended_classes": metrics["attended"],
                "total_classes": metrics["total"],
                "attendance_status": metrics["status"],
                "is_low_attendance": metrics["is_low"],
            })
        result.append(item)

    return result


@router.post("/users")
def create_user_admin(
    user_data: UserCreateAdmin,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"]))
):
    email = user_data.email.lower().strip()
    reg_no = user_data.reg_no.upper().strip()

    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=400, detail="Email already exists.")

    # Also add to ApprovedRoster
    roster_entry = db.query(ApprovedRoster).filter(ApprovedRoster.email == email).first()
    if not roster_entry:
        roster_entry = ApprovedRoster(
            email=email,
            reg_no=reg_no,
            full_name=user_data.full_name,
            role=user_data.role,
            department=user_data.department,
            is_registered=True
        )
        db.add(roster_entry)

    new_user = User(
        email=email,
        password_hash=get_password_hash(user_data.password),
        role=user_data.role,
        full_name=user_data.full_name,
        reg_no=reg_no,
        department=user_data.department,
        year=user_data.year,
        section=user_data.section,
        designation=user_data.designation,
        is_active=True
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    # Auto-enroll new student in all available class sessions so their dashboard is populated
    if new_user.role == "student":
        sessions = db.query(ClassSession).all()
        for sess in sessions:
            db.add(StudentEnrollment(student_id=new_user.id, class_session_id=sess.id))
        db.commit()

    return {"message": f"User '{new_user.full_name}' created successfully!", "user_id": new_user.id}


@router.put("/users/{user_id}/status")
def toggle_user_status(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"]))
):
    u = db.query(User).filter(User.id == user_id).first()
    if not u:
        raise HTTPException(status_code=404, detail="User not found.")
    u.is_active = not u.is_active
    db.commit()
    return {"message": f"User status set to {'Active' if u.is_active else 'Deactivated'}"}


@router.delete("/roster/{roster_id}")
def delete_approved_roster(
    roster_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"]))
):
    roster_entry = db.query(ApprovedRoster).filter(ApprovedRoster.id == roster_id).first()
    if not roster_entry:
        raise HTTPException(status_code=404, detail="Roster entry not found.")
    
    db.delete(roster_entry)
    db.commit()
    return {"message": "Roster entry deleted successfully."}


# ==============================================================================
# SUBJECTS, A/B & C/D SLOTS, ROTATION CONFIG & HOLIDAY MANAGEMENT
# ==============================================================================

@router.get("/subjects")
def list_admin_subjects(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"]))
):
    subjects = db.query(Subject).order_by(Subject.semester_number.asc(), Subject.code.asc()).all()
    return [{
        "id": s.id,
        "code": s.code,
        "name": s.name,
        "department": s.department,
        "semester_number": s.semester_number,
        "credits": s.credits,
        "description": s.description,
    } for s in subjects]


@router.post("/subjects")
def create_admin_subject(
    req: AdminSubjectCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"]))
):
    code = req.code.upper().strip()
    if not code or not req.name.strip():
        raise HTTPException(status_code=400, detail="Subject code and name are required.")
    if db.query(Subject).filter(Subject.code == code).first():
        raise HTTPException(status_code=400, detail=f"Subject code '{code}' already exists.")

    subj = Subject(
        code=code,
        name=req.name.strip(),
        department=req.department.strip() or "Computer Science",
        semester_number=req.semester_number,
        credits=req.credits,
        description=req.description.strip() if req.description else None,
    )
    db.add(subj)
    db.commit()
    db.refresh(subj)
    return {
        "id": subj.id,
        "code": subj.code,
        "name": subj.name,
        "department": subj.department,
        "semester_number": subj.semester_number,
        "credits": subj.credits,
        "description": subj.description,
    }


@router.delete("/subjects/{subject_id}")
def delete_admin_subject(
    subject_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"]))
):
    subj = db.query(Subject).filter(Subject.id == subject_id).first()
    if not subj:
        raise HTTPException(status_code=404, detail="Subject not found.")
    if db.query(ClassSession).filter(ClassSession.subject_id == subject_id).first():
        raise HTTPException(status_code=400, detail="Remove slot assignments using this subject before deleting it.")
    db.delete(subj)
    db.commit()
    return {"message": "Subject deleted."}


def _resolve_or_create_classroom(db: Session, classroom_id: Optional[int], room_number: Optional[str], building_name: Optional[str]) -> Classroom:
    if classroom_id:
        room = db.query(Classroom).filter(Classroom.id == classroom_id).first()
        if room:
            return room
    b_name = (building_name or "Main Block").strip()
    r_num = (room_number or "Room 101").strip()
    building = db.query(Building).filter(Building.name == b_name).first()
    if not building:
        building = Building(name=b_name, block=b_name, floor="Ground")
        db.add(building)
        db.commit()
        db.refresh(building)
    room = db.query(Classroom).filter(Classroom.room_number == r_num, Classroom.building_id == building.id).first()
    if not room:
        room = Classroom(room_number=r_num, building_id=building.id, floor=building.floor, capacity=60)
        db.add(room)
        db.commit()
        db.refresh(room)
    return room


@router.get("/slots")
def list_admin_slots(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"]))
):
    sessions = db.query(ClassSession).order_by(ClassSession.slot.asc(), ClassSession.id.asc()).all()
    return [{
        "id": s.id,
        "slot": s.slot,
        "subject_id": s.subject_id,
        "subject_code": s.subject.code if s.subject else "",
        "subject_name": s.subject.name if s.subject else "",
        "faculty_id": s.faculty_id,
        "faculty_name": s.faculty.full_name if s.faculty else "",
        "classroom_id": s.classroom_id,
        "room_number": s.classroom.room_number if s.classroom else "TBA",
        "building_name": s.classroom.building.name if s.classroom and s.classroom.building else "Main Block",
        "day_of_week": s.day_of_week,
        "start_time": s.start_time,
        "end_time": s.end_time,
        "semester": s.semester,
        "section": s.section,
        "enrolled_students": db.query(StudentEnrollment).filter(StudentEnrollment.class_session_id == s.id).count(),
    } for s in sessions]


@router.post("/slots")
def create_admin_slot(
    req: AdminSlotSessionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"]))
):
    slot = (req.slot or "").strip().upper()
    if slot not in VALID_SLOTS:
        raise HTTPException(status_code=400, detail="Slot must be one of A, B, C, or D.")

    subj = db.query(Subject).filter(Subject.id == req.subject_id).first()
    if not subj:
        raise HTTPException(status_code=404, detail="Subject not found.")

    fac = db.query(User).filter(User.id == req.faculty_id, User.role == "faculty").first()
    if not fac:
        raise HTTPException(status_code=404, detail="Faculty user not found.")

    classroom = _resolve_or_create_classroom(db, req.classroom_id, req.room_number, req.building_name)

    existing_slot = db.query(ClassSession).filter(
        ClassSession.slot == slot,
        ClassSession.semester == req.semester.strip(),
        ClassSession.section == req.section.strip(),
    ).first()
    if existing_slot:
        existing_slot.subject_id = subj.id
        existing_slot.faculty_id = fac.id
        existing_slot.classroom_id = classroom.id
        existing_slot.start_time = req.start_time.strip()
        existing_slot.end_time = req.end_time.strip()
        existing_slot.day_of_week = req.day_of_week or ("Monday" if slot in ("A", "B") else "Tuesday")
        sess = existing_slot
    else:
        sess = ClassSession(
            slot=slot,
            subject_id=subj.id,
            faculty_id=fac.id,
            classroom_id=classroom.id,
            day_of_week=req.day_of_week or ("Monday" if slot in ("A", "B") else "Tuesday"),
            start_time=req.start_time.strip(),
            end_time=req.end_time.strip(),
            semester=req.semester.strip(),
            section=req.section.strip(),
        )
        db.add(sess)
    db.commit()
    db.refresh(sess)

    # Enroll active students in that section (or all active students if section matches / unassigned)
    students = db.query(User).filter(User.role == "student", User.is_active == True).all()
    for st in students:
        if not st.section or st.section.strip().lower() == sess.section.strip().lower():
            already = db.query(StudentEnrollment).filter(
                StudentEnrollment.student_id == st.id,
                StudentEnrollment.class_session_id == sess.id,
            ).first()
            if not already:
                db.add(StudentEnrollment(student_id=st.id, class_session_id=sess.id))
    db.commit()

    return {
        "message": f"Slot {slot} configured for {subj.code} - {subj.name}.",
        "id": sess.id,
        "slot": sess.slot,
        "subject_id": subj.id,
        "faculty_id": fac.id,
    }


@router.put("/slots/{session_id}")
def update_admin_slot(
    session_id: int,
    req: AdminSlotSessionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"]))
):
    sess = db.query(ClassSession).filter(ClassSession.id == session_id).first()
    if not sess:
        raise HTTPException(status_code=404, detail="Slot session not found.")
    slot = (req.slot or "").strip().upper()
    if slot not in VALID_SLOTS:
        raise HTTPException(status_code=400, detail="Slot must be one of A, B, C, or D.")

    subj = db.query(Subject).filter(Subject.id == req.subject_id).first()
    fac = db.query(User).filter(User.id == req.faculty_id, User.role == "faculty").first()
    if not subj or not fac:
        raise HTTPException(status_code=404, detail="Valid subject and faculty are required.")

    classroom = _resolve_or_create_classroom(db, req.classroom_id, req.room_number, req.building_name)
    sess.slot = slot
    sess.subject_id = subj.id
    sess.faculty_id = fac.id
    sess.classroom_id = classroom.id
    sess.start_time = req.start_time.strip()
    sess.end_time = req.end_time.strip()
    sess.semester = req.semester.strip()
    sess.section = req.section.strip()
    sess.day_of_week = req.day_of_week or ("Monday" if slot in ("A", "B") else "Tuesday")
    db.commit()
    return {"message": f"Slot {slot} updated.", "id": sess.id}


@router.delete("/slots/{session_id}")
def delete_admin_slot(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"]))
):
    sess = db.query(ClassSession).filter(ClassSession.id == session_id).first()
    if not sess:
        raise HTTPException(status_code=404, detail="Slot session not found.")
    db.query(StudentEnrollment).filter(StudentEnrollment.class_session_id == session_id).delete()
    db.delete(sess)
    db.commit()
    return {"message": "Slot session removed."}


@router.get("/rotation-config")
def get_rotation_config_endpoint(
    date: str = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"]))
):
    cfg = db.query(RotationConfig).order_by(RotationConfig.id.asc()).first()
    today_info = get_rotation_info_for_date(db, date)
    next_info = get_next_instructional_day_info(db, date)
    return {
        "rotation_start_date": cfg.rotation_start_date if cfg else today_info["date"],
        "starting_group": cfg.starting_group if cfg else "AB",
        "today": today_info,
        "next_day": next_info,
    }


@router.put("/rotation-config")
def update_rotation_config(
    req: RotationConfigUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"]))
):
    group = (req.starting_group or "AB").strip().upper()
    if group not in ("AB", "CD"):
        raise HTTPException(status_code=400, detail="starting_group must be 'AB' or 'CD'.")
    cfg = db.query(RotationConfig).order_by(RotationConfig.id.asc()).first()
    if cfg:
        cfg.rotation_start_date = req.rotation_start_date.strip()
        cfg.starting_group = group
    else:
        cfg = RotationConfig(rotation_start_date=req.rotation_start_date.strip(), starting_group=group)
        db.add(cfg)
    db.commit()
    return {
        "message": "Rotation configuration updated.",
        "rotation_start_date": cfg.rotation_start_date,
        "starting_group": cfg.starting_group,
        "today": get_rotation_info_for_date(db),
        "next_day": get_next_instructional_day_info(db),
    }


@router.get("/holidays")
def list_holidays(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"]))
):
    holidays = db.query(Holiday).order_by(Holiday.date.asc()).all()
    return [{"id": h.id, "date": h.date, "description": h.description} for h in holidays]


@router.post("/holidays")
def add_holiday(
    req: HolidayCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"]))
):
    d_str = req.date.strip()[:10]
    existing = db.query(Holiday).filter(Holiday.date == d_str).first()
    if existing:
        existing.description = req.description.strip() or existing.description
        db.commit()
        return {"id": existing.id, "date": existing.date, "description": existing.description}
    h = Holiday(date=d_str, description=req.description.strip() or "Campus Holiday")
    db.add(h)
    db.commit()
    db.refresh(h)
    return {"id": h.id, "date": h.date, "description": h.description}


@router.delete("/holidays/{holiday_id}")
def delete_holiday(
    holiday_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"]))
):
    h = db.query(Holiday).filter(Holiday.id == holiday_id).first()
    if not h:
        raise HTTPException(status_code=404, detail="Holiday not found.")
    db.delete(h)
    db.commit()
    return {"message": "Holiday removed."}
