import csv
import io
import os
import re
import secrets
import string
import time
from collections import defaultdict
from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, Response, UploadFile
from pydantic import BaseModel
from sqlalchemy.orm import Session, sessionmaker

from app.auth.security import get_password_hash, require_role
from app.database.connection import get_db
from app.database.models import ApprovedRoster, ClassSession, StudentEnrollment, User, UserInviteLog
from app.services.email_service import build_welcome_email_html, send_email_message

router = APIRouter(prefix="/api/admin", tags=["Bulk User Registration"])

MAX_CSV_ROWS = 500
RATE_LIMIT_MAX_CALLS = 15
RATE_LIMIT_WINDOW_SEC = 60
_rate_limit_buckets = defaultdict(list)

EMAIL_REGEX = re.compile(r"^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$")
ALLOWED_ROLES = {"student", "faculty"}

TEMPLATE_CSV = (
    "name,email,role,reg_number,semester,section\n"
    "Aarav Kulkarni,aarav.kulkarni@klaso.edu,student,STU201,5th Semester,Section A\n"
    "Dr. Kavita Rao,kavita.rao@klaso.edu,faculty,,5th Semester,Section A\n"
)


class BulkUserRowInput(BaseModel):
    row_number: Optional[int] = None
    name: str = ""
    email: str = ""
    role: str = ""
    reg_number: Optional[str] = ""
    semester: Optional[str] = ""
    section: Optional[str] = ""


class BulkCommitRequest(BaseModel):
    rows: List[BulkUserRowInput]


class SingleInviteUserRequest(BaseModel):
    name: str
    email: str
    role: str
    reg_number: Optional[str] = ""
    semester: Optional[str] = ""
    section: Optional[str] = ""


def _enforce_rate_limit(admin_id: int) -> None:
    now = time.time()
    recent = [ts for ts in _rate_limit_buckets[admin_id] if now - ts < RATE_LIMIT_WINDOW_SEC]
    if len(recent) >= RATE_LIMIT_MAX_CALLS:
        raise HTTPException(
            status_code=429,
            detail="Rate limit exceeded for bulk user registration. Please wait a minute and try again.",
        )
    recent.append(now)
    _rate_limit_buckets[admin_id] = recent


def _generate_temp_password(length: int = 12) -> str:
    upper = string.ascii_uppercase
    lower = string.ascii_lowercase
    digits = string.digits
    symbols = "!@#$%&*"
    all_chars = upper + lower + digits + symbols
    chars = [
        secrets.choice(upper),
        secrets.choice(lower),
        secrets.choice(digits),
        secrets.choice(symbols),
    ] + [secrets.choice(all_chars) for _ in range(length - 4)]
    secrets.SystemRandom().shuffle(chars)
    return "".join(chars)


def _normalize_semester_year(sem_raw: str) -> tuple[str, str]:
    s = (sem_raw or "").strip()
    m = re.search(r"(\d)", s)
    sem_num = int(m.group(1)) if m else 5
    ord_suffix = "th" if 11 <= (sem_num % 100) <= 13 else {1: "st", 2: "nd", 3: "rd"}.get(sem_num % 10, "th")
    sem_label = f"{sem_num}{ord_suffix} Semester"
    year_num = max(1, min(4, (sem_num + 1) // 2))
    year_suffix = {1: "1st Year", 2: "2nd Year", 3: "3rd Year", 4: "4th Year"}.get(year_num, "3rd Year")
    return sem_label, year_suffix


def _validate_rows(raw_rows: List[dict], db: Session) -> List[dict]:
    existing_emails = {row[0].lower() for row in db.query(User.email).all() if row[0]}
    existing_emails.update({row[0].lower() for row in db.query(ApprovedRoster.email).all() if row[0]})
    existing_regs = {row[0].upper() for row in db.query(User.reg_no).all() if row[0]}
    existing_regs.update({row[0].upper() for row in db.query(ApprovedRoster.reg_no).all() if row[0]})

    seen_emails = set()
    seen_regs = set()
    validated = []

    for idx, r in enumerate(raw_rows, start=1):
        row_num = r.get("row_number") or idx
        name = (r.get("name") or "").strip()
        email = (r.get("email") or "").strip().lower()
        role = (r.get("role") or "").strip().lower()
        reg_number = (r.get("reg_number") or "").strip().upper()
        semester = (r.get("semester") or "").strip()
        section = (r.get("section") or "").strip()

        errors = []
        if not name:
            errors.append("Missing name")
        if not email:
            errors.append("Missing email")
        elif not EMAIL_REGEX.match(email):
            errors.append("Invalid email format")
        elif email in existing_emails:
            errors.append("Duplicate email (already exists)")
        elif email in seen_emails:
            errors.append("Duplicate email in CSV")

        if role not in ALLOWED_ROLES:
            errors.append("Role must be 'student' or 'faculty'")

        if role == "student":
            if not reg_number:
                errors.append("reg_number is required for students")
            elif reg_number in existing_regs:
                errors.append("Duplicate reg_number (already exists)")
            elif reg_number in seen_regs:
                errors.append("Duplicate reg_number in CSV")
        elif reg_number:
            if reg_number in existing_regs:
                errors.append("Duplicate reg_number (already exists)")
            elif reg_number in seen_regs:
                errors.append("Duplicate reg_number in CSV")

        if not errors:
            seen_emails.add(email)
            if reg_number:
                seen_regs.add(reg_number)

        validated.append({
            "row_number": row_num,
            "name": name,
            "email": email,
            "role": role,
            "reg_number": reg_number,
            "semester": semester or ("5th Semester" if role == "student" else ""),
            "section": section or ("Section A" if role == "student" else ""),
            "is_valid": len(errors) == 0,
            "errors": errors,
        })

    return validated


def _send_invites_background(db_bind, invite_payloads: list) -> None:
    """Deliver credential emails asynchronously with gentle pacing to stay under Gmail daily limits."""
    SessionCls = sessionmaker(autocommit=False, autoflush=False, bind=db_bind)
    login_url = os.getenv("FRONTEND_URL", "http://localhost:5173").rstrip("/") + "/login"
    email_mode = os.getenv("EMAIL_MODE", "console").strip().lower()

    session = SessionCls()
    try:
        for idx, item in enumerate(invite_payloads):
            log_row = session.query(UserInviteLog).filter(UserInviteLog.id == item["log_id"]).first()
            html_body = build_welcome_email_html(
                full_name=item["full_name"],
                role=item["role"],
                email=item["email"],
                temp_password=item["temp_password"],
                login_url=login_url,
            )
            try:
                send_email_message(
                    to_email=item["email"],
                    subject="Welcome to Klaso — Your Account Credentials",
                    html_body=html_body,
                )
                if log_row:
                    log_row.status = "emailed"
                    log_row.error_message = None
            except Exception as exc:
                if log_row:
                    log_row.status = "failed"
                    log_row.error_message = str(exc)
            session.commit()

            # Gentle spacing between SMTP sends in real email mode
            if email_mode == "smtp" and idx < len(invite_payloads) - 1:
                time.sleep(0.35)
    finally:
        session.close()


def _create_accounts_and_queue_emails(valid_rows: List[dict], db: Session, background_tasks: BackgroundTasks) -> list:
    created_results = []
    invite_payloads = []
    existing_regs = {row[0].upper() for row in db.query(User.reg_no).all() if row[0]}

    for r in valid_rows:
        reg_no = r["reg_number"]
        if not reg_no and r["role"] == "faculty":
            # Assign unique internal faculty code cleanly
            while True:
                candidate = f"FAC{secrets.randbelow(9000) + 1000}"
                if candidate not in existing_regs:
                    reg_no = candidate
                    existing_regs.add(candidate)
                    break

        sem_label, year_label = _normalize_semester_year(r.get("semester", ""))
        section_val = (r.get("section") or "Section A").strip()
        temp_password = _generate_temp_password(12)

        user = User(
            email=r["email"],
            password_hash=get_password_hash(temp_password),
            role=r["role"],
            full_name=r["name"],
            reg_no=reg_no or None,
            department="Computer Science",
            year=year_label if r["role"] == "student" else None,
            section=section_val if r["role"] == "student" else None,
            designation="Faculty" if r["role"] == "faculty" else None,
            must_change_password=True,
            is_active=True,
        )
        db.add(user)
        db.flush()

        db.add(
            ApprovedRoster(
                email=user.email,
                reg_no=reg_no or f"USR{user.id}",
                full_name=user.full_name,
                role=user.role,
                department=user.department or "Computer Science",
                year=user.year,
                section=user.section,
                designation=user.designation,
                is_registered=True,
            )
        )

        if user.role == "student":
            sessions = db.query(ClassSession).filter(
                ClassSession.semester == sem_label,
                ClassSession.section == section_val,
            ).all()
            if not sessions:
                sessions = db.query(ClassSession).filter(ClassSession.slot.isnot(None)).all()
            for sess in sessions:
                db.add(StudentEnrollment(student_id=user.id, class_session_id=sess.id))

        log_row = UserInviteLog(
            user_id=user.id,
            email=user.email,
            full_name=user.full_name,
            role=user.role,
            status="queued",
        )
        db.add(log_row)
        db.flush()

        invite_payloads.append({
            "log_id": log_row.id,
            "user_id": user.id,
            "email": user.email,
            "full_name": user.full_name,
            "role": user.role,
            "temp_password": temp_password,
        })
        created_results.append({
            "log_id": log_row.id,
            "user_id": user.id,
            "name": user.full_name,
            "email": user.email,
            "role": user.role,
            "reg_number": reg_no,
            "status": "queued",
            "error_message": None,
        })

    db.commit()
    if invite_payloads:
        background_tasks.add_task(_send_invites_background, db.get_bind(), invite_payloads)

    return created_results


@router.get("/bulk-register/template")
def download_bulk_csv_template(current_user: User = Depends(require_role(["admin"]))):
    return Response(
        content=TEMPLATE_CSV,
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="klaso_bulk_users_template.csv"'},
    )


@router.post("/bulk-register/preview")
async def preview_bulk_users_csv(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"])),
):
    _enforce_rate_limit(current_user.id)
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Please upload a valid .csv file.")

    raw_bytes = await file.read()
    try:
        decoded = raw_bytes.decode("utf-8-sig")
    except UnicodeDecodeError:
        decoded = raw_bytes.decode("latin-1")

    reader = csv.DictReader(io.StringIO(decoded))
    if not reader.fieldnames:
        raise HTTPException(status_code=400, detail="CSV file is empty or missing headers.")

    normalized_rows = []
    for r in reader:
        norm = {(k or "").strip().lower(): (v or "").strip() for k, v in r.items()}
        if not any(norm.values()):
            continue
        normalized_rows.append(norm)
        if len(normalized_rows) > MAX_CSV_ROWS:
            raise HTTPException(
                status_code=400,
                detail=f"CSV exceeds the maximum limit of {MAX_CSV_ROWS} rows per upload.",
            )

    if not normalized_rows:
        raise HTTPException(status_code=400, detail="CSV contains no data rows.")

    validated = _validate_rows(normalized_rows, db)
    valid_count = sum(1 for r in validated if r["is_valid"])
    return {
        "total_rows": len(validated),
        "valid_count": valid_count,
        "invalid_count": len(validated) - valid_count,
        "rows": validated,
    }


@router.post("/bulk-register/commit")
def commit_bulk_users(
    req: BulkCommitRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"])),
):
    _enforce_rate_limit(current_user.id)
    if len(req.rows) > MAX_CSV_ROWS:
        raise HTTPException(status_code=400, detail=f"Cannot process more than {MAX_CSV_ROWS} rows at once.")

    validated = _validate_rows([r.model_dump() for r in req.rows], db)
    valid_rows = [r for r in validated if r["is_valid"]]
    skipped_rows = [r for r in validated if not r["is_valid"]]

    if not valid_rows:
        raise HTTPException(status_code=400, detail="No valid rows to register.")

    created = _create_accounts_and_queue_emails(valid_rows, db, background_tasks)
    return {
        "created_count": len(created),
        "skipped_count": len(skipped_rows),
        "results": created,
        "skipped": skipped_rows,
    }


@router.post("/users/single")
def add_single_user_with_email(
    req: SingleInviteUserRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"])),
):
    _enforce_rate_limit(current_user.id)
    validated = _validate_rows([req.model_dump()], db)
    row = validated[0]
    if not row["is_valid"]:
        raise HTTPException(status_code=400, detail="; ".join(row["errors"]))

    created = _create_accounts_and_queue_emails([row], db, background_tasks)
    return {"message": "User created and welcome email queued.", "result": created[0]}


@router.post("/bulk-register/resend/{user_id}")
def resend_invite_email(
    user_id: int,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"])),
):
    _enforce_rate_limit(current_user.id)
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    temp_password = _generate_temp_password(12)
    user.password_hash = get_password_hash(temp_password)
    user.must_change_password = True

    log_row = UserInviteLog(
        user_id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=user.role,
        status="queued",
    )
    db.add(log_row)
    db.commit()
    db.refresh(log_row)

    background_tasks.add_task(
        _send_invites_background,
        db.get_bind(),
        [{
            "log_id": log_row.id,
            "user_id": user.id,
            "email": user.email,
            "full_name": user.full_name,
            "role": user.role,
            "temp_password": temp_password,
        }],
    )
    return {
        "message": f"Resent invite email to {user.email}.",
        "result": {
            "log_id": log_row.id,
            "user_id": user.id,
            "name": user.full_name,
            "email": user.email,
            "role": user.role,
            "reg_number": user.reg_no,
            "status": "queued",
            "error_message": None,
        },
    }


@router.get("/bulk-register/logs")
def get_bulk_register_logs(
    limit: int = 100,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["admin"])),
):
    logs = (
        db.query(UserInviteLog)
        .order_by(UserInviteLog.id.desc())
        .limit(min(limit, 500))
        .all()
    )
    return [{
        "log_id": l.id,
        "user_id": l.user_id,
        "name": l.full_name,
        "email": l.email,
        "role": l.role,
        "reg_number": l.user.reg_no if l.user else None,
        "status": l.status,
        "error_message": l.error_message,
        "updated_at": l.updated_at,
    } for l in logs]
