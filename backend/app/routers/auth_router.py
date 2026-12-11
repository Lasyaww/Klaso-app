from datetime import datetime, timedelta
from typing import List
import hashlib
import os
import secrets
import shutil
import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status, File, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.database.models import User, AuthorizedDomain, ApprovedRoster, Notification, PasswordResetToken
from app.services.email_service import build_reset_email_html, send_email_message
from app.schemas.schemas import (
    LoginRequest, Token, StudentSignupRequest, FacultySignupRequest,
    ForgotPasswordRequest, UserProfile, ChangePasswordRequest
)
from app.auth.security import (
    verify_password, get_password_hash, create_access_token, get_current_user
)
from app.services.attendance_utils import compute_student_overall_attendance

router = APIRouter(prefix="/api/auth", tags=["Authentication"])

DEFAULT_PROFILE_PIC = None


def build_user_payload(db: Session, user: User) -> dict:
    """Serialize real database user attributes and student attendance summary cleanly."""
    payload = {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "role": user.role,
        "reg_no": user.reg_no,
        "phone": user.phone,
        "department": user.department,
        "year": user.year,
        "section": user.section,
        "designation": user.designation,
        "profile_pic": user.profile_pic,
        "profile_picture_update_used": user.profile_picture_update_used,
        "must_change_password": bool(getattr(user, "must_change_password", False)),
    }
    if user.role == "student":
        metrics = compute_student_overall_attendance(db, user.id)
        payload.update({
            "overall_attendance_percentage": metrics["percentage"],
            "attended_classes": metrics["attended"],
            "total_classes": metrics["total"],
            "attendance_status": metrics["status"],
            "is_low_attendance": metrics["is_low"],
        })
    return payload

def is_domain_authorized(email: str, db: Session) -> bool:
    if "@" not in email:
        return False
    domain_part = email.split("@")[1].lower()
    
    allowed_domain = db.query(AuthorizedDomain).filter(
        AuthorizedDomain.domain == domain_part,
        AuthorizedDomain.is_active == True
    ).first()
    
    if allowed_domain or domain_part in ["klaso.edu", "college-domain.com", "college.edu"]:
        return True
    return False

@router.post("/login", response_model=Token)
def login(req: LoginRequest, db: Session = Depends(get_db)):
    email = req.email.lower().strip()
    user = db.query(User).filter(User.email == email).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"No account found with email '{email}'."
        )

    if user.role != req.role:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Account found, but this email is registered as '{user.role.title()}'. Please select the '{user.role.title()}' tab."
        )

    submitted_reg_no = req.reg_no or req.registration_number
    if req.role in ["student", "faculty"] and submitted_reg_no and user.reg_no:
        if user.reg_no.upper().strip() != submitted_reg_no.upper().strip():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="The registration number / faculty ID does not match our campus records."
            )

    if not verify_password(req.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Incorrect password for this account."
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account is deactivated. Please contact campus administration."
        )

    access_token = create_access_token(data={"sub": user.email, "role": user.role, "user_id": user.id})
    return {"access_token": access_token, "token_type": "bearer", "user": build_user_payload(db, user)}


@router.post("/student-signup", response_model=Token)
def student_signup(req: StudentSignupRequest, db: Session = Depends(get_db)):
    email = req.email.lower().strip()
    reg_no = req.reg_no.upper().strip()

    if not is_domain_authorized(email, db):
        raise HTTPException(
            status_code=400,
            detail="Please use an authorized college email address (e.g. user@klaso.edu)."
        )

    # 1. Check if Admin has pre-authorized this student in ApprovedRoster
    roster_entry = db.query(ApprovedRoster).filter(
        ApprovedRoster.email == email,
        ApprovedRoster.reg_no == reg_no,
        ApprovedRoster.role == "student"
    ).first()

    if not roster_entry:
        raise HTTPException(
            status_code=400,
            detail="Registration failed. Your email and registration number have not been pre-authorized by campus administration. Please contact your admin."
        )

    # 2. Check if account already registered
    existing_user = db.query(User).filter(User.email == email).first()
    if existing_user:
        raise HTTPException(
            status_code=400,
            detail="An account with this college email is already registered. Please log in."
        )

    # 3. Create student User
    student = User(
        email=email,
        password_hash=get_password_hash(req.password),
        role="student",
        full_name=req.full_name.strip() or roster_entry.full_name,
        reg_no=reg_no,
        phone=req.phone,
        department=req.department or roster_entry.department,
        year=req.year or roster_entry.year or "3rd Year",
        section=req.section or roster_entry.section or "Section A",
        profile_pic=req.profile_pic or None,
        is_active=True
    )
    db.add(student)
    db.commit()
    db.refresh(student)

    # Update roster status
    roster_entry.is_registered = True

    # Auto-enroll student into subjects/classes based on their year and section
    year_to_sem = {
        "1st Year": "1st Semester",
        "2nd Year": "3rd Semester",
        "3rd Year": "5th Semester",
        "4th Year": "7th Semester"
    }
    target_semester = year_to_sem.get(student.year, "5th Semester")
    
    # Import ClassSession and StudentEnrollment locally to avoid circular import if needed
    from app.database.models import ClassSession, StudentEnrollment
    sessions_to_enroll = db.query(ClassSession).filter(
        ClassSession.semester == target_semester,
        ClassSession.section == student.section
    ).all()
    
    for sess in sessions_to_enroll:
        enroll = StudentEnrollment(student_id=student.id, class_session_id=sess.id)
        db.add(enroll)
        
    db.commit()

    # Welcome notification
    notif = Notification(
        user_id=student.id,
        title="Welcome to Klaso! 🎉",
        message="Your student account has been activated. Check your dashboard for attendance and class schedules.",
        type="info"
    )
    db.add(notif)
    db.commit()

    access_token = create_access_token(data={"sub": student.email, "role": "student", "user_id": student.id})
    return {"access_token": access_token, "token_type": "bearer", "user": build_user_payload(db, student)}


@router.post("/faculty-signup", response_model=Token)
def faculty_signup(req: FacultySignupRequest, db: Session = Depends(get_db)):
    email = req.email.lower().strip()
    reg_no = req.reg_no.upper().strip()

    if not is_domain_authorized(email, db):
        raise HTTPException(
            status_code=400,
            detail="Please use an authorized college email address (e.g. user@klaso.edu)."
        )

    # 1. Check if Admin has pre-authorized this faculty in ApprovedRoster
    roster_entry = db.query(ApprovedRoster).filter(
        ApprovedRoster.email == email,
        ApprovedRoster.reg_no == reg_no,
        ApprovedRoster.role == "faculty"
    ).first()

    if not roster_entry:
        raise HTTPException(
            status_code=400,
            detail="Registration failed. Your email and faculty ID have not been pre-authorized by campus administration. Please contact your admin."
        )

    # 2. Check if account already registered
    existing_user = db.query(User).filter(User.email == email).first()
    if existing_user:
        raise HTTPException(
            status_code=400,
            detail="An account with this faculty email is already registered. Please log in."
        )

    # 3. Create faculty User
    faculty = User(
        email=email,
        password_hash=get_password_hash(req.password),
        role="faculty",
        full_name=req.full_name.strip() or roster_entry.full_name,
        reg_no=reg_no,
        phone=req.phone,
        department=req.department or roster_entry.department,
        designation=req.designation or roster_entry.designation or "Assistant Professor",
        profile_pic=None,
        is_active=True
    )
    db.add(faculty)
    db.commit()
    db.refresh(faculty)

    # Update roster status
    roster_entry.is_registered = True
    db.commit()

    access_token = create_access_token(data={"sub": faculty.email, "role": "faculty", "user_id": faculty.id})
    return {"access_token": access_token, "token_type": "bearer", "user": build_user_payload(db, faculty)}


@router.post("/forgot-password")
def reset_password(req: ForgotPasswordRequest, db: Session = Depends(get_db)):
    email = req.email.lower().strip()
    reg_no = req.reg_no.upper().strip()

    user = db.query(User).filter(User.email == email).first()
    if not user:
        raise HTTPException(status_code=404, detail="No account found with this college email.")

    if not user.reg_no or user.reg_no.upper().strip() != reg_no:
        raise HTTPException(status_code=400, detail="Registration number / faculty ID does not match our records.")

    user.password_hash = get_password_hash(req.new_password)
    db.commit()

    return {"message": "Password reset successful! You can now log in with your new password."}


@router.put("/change-password")
def change_password(
    req: ChangePasswordRequest, 
    db: Session = Depends(get_db), 
    current_user: User = Depends(get_current_user)
):
    if not verify_password(req.old_password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Incorrect current password."
        )

    current_user.password_hash = get_password_hash(req.new_password)
    current_user.must_change_password = False
    db.commit()

    return {"message": "Password updated successfully!"}


class SetInitialPasswordRequest(BaseModel):
    new_password: str = Field(..., min_length=8)


class ForgotPasswordEmailRequest(BaseModel):
    email: str


class ResetPasswordTokenRequest(BaseModel):
    token: str
    new_password: str = Field(..., min_length=8)


@router.post("/set-initial-password")
def set_initial_password(
    req: SetInitialPasswordRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    current_user.password_hash = get_password_hash(req.new_password)
    current_user.must_change_password = False
    db.commit()
    db.refresh(current_user)
    return {"message": "New password saved successfully.", "user": build_user_payload(db, current_user)}


@router.post("/forgot-password-email")
def request_password_reset_email(
    req: ForgotPasswordEmailRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    email = req.email.lower().strip()
    user = db.query(User).filter(User.email == email, User.is_active == True).first()
    if user:
        raw_token = secrets.token_urlsafe(32)
        token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
        expires_at = datetime.utcnow() + timedelta(minutes=30)
        db.add(
            PasswordResetToken(
                user_id=user.id,
                token_hash=token_hash,
                expires_at=expires_at,
                used=False,
            )
        )
        db.commit()

        frontend_url = os.getenv("FRONTEND_URL", "http://localhost:5173").rstrip("/")
        reset_link = f"{frontend_url}/forgot-password?token={raw_token}"
        html_body = build_reset_email_html(user.full_name, reset_link)
        background_tasks.add_task(
            send_email_message,
            user.email,
            "Reset Your Klaso Password (Expires in 30 Minutes)",
            html_body,
        )

    return {"message": "If an account exists for this email, a password reset link (valid for 30 minutes) has been sent."}


@router.post("/reset-password-token")
def reset_password_with_token(
    req: ResetPasswordTokenRequest,
    db: Session = Depends(get_db),
):
    token_hash = hashlib.sha256(req.token.strip().encode("utf-8")).hexdigest()
    rec = db.query(PasswordResetToken).filter(PasswordResetToken.token_hash == token_hash).first()
    if not rec or rec.used or rec.expires_at < datetime.utcnow():
        raise HTTPException(
            status_code=400,
            detail="Reset link is invalid or has expired (links are valid for 30 minutes)."
        )

    user = db.query(User).filter(User.id == rec.user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Associated user account not found.")

    user.password_hash = get_password_hash(req.new_password)
    user.must_change_password = False
    rec.used = True
    db.commit()
    return {"message": "Password reset successful! You can now log in with your new password."}


@router.get("/me")
def get_me(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return build_user_payload(db, current_user)


@router.post("/profile/upload-picture")
async def upload_profile_picture(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    if current_user.profile_picture_update_used:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Profile picture can only be updated once."
        )

    # Validate Extension
    allowed_extensions = {".jpg", ".jpeg", ".png", ".webp"}
    file_ext = os.path.splitext(file.filename)[1].lower()
    if file_ext not in allowed_extensions:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported file format. Please upload JPG, PNG, or WEBP."
        )

    # Validate Size (Max 5MB)
    MAX_SIZE = 5 * 1024 * 1024
    content = await file.read()
    if len(content) > MAX_SIZE:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File size exceeds the 5MB limit."
        )

    # Simulated AI check for professional photo
    filename_lower = file.filename.lower()
    if any(word in filename_lower for word in ["meme", "casual", "selfie", "funny", "cartoon", "group", "landscape"]):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please upload a clear, professional photo showing only your face. Try using a well-lit headshot with a simple background."
        )

    backend_dir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    profiles_dir = os.path.join(backend_dir, "uploads", "profiles")
    os.makedirs(profiles_dir, exist_ok=True)
    unique_filename = f"{uuid.uuid4().hex}{file_ext}"
    file_path = os.path.join(profiles_dir, unique_filename)

    with open(file_path, "wb") as f:
        f.write(content)

    file_url = f"/uploads/profiles/{unique_filename}"
    
    current_user.profile_pic = file_url
    current_user.profile_picture_update_used = True
    db.commit()

    return {"message": "Profile picture updated successfully!", "profile_pic": file_url}
