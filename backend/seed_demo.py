"""
Standalone realistic demo seed script for Klaso.

Adds:
- 1 Admin
- 2 Faculty members
- 10 Students (with varied attendance profiles: Good, Borderline, Warning, Critical)
- 3 Subjects (+ 3 scheduled ClassSessions, Buildings, Classrooms, Notes, Enrollments)
- 30 class days of realistic Attendance records + linked MissedClassRecord entries

Safe by default:
- Writes to `backend/klaso_demo.db` unless `--db <path>` is passed.
- Idempotent: checks existing emails, registration numbers, subject codes, and
  attendance dates so re-running never creates duplicate accounts or records.
- Pass `--reset` to recreate a clean database at the target `--db` path.

Usage (from `backend/`):
    .\venv\Scripts\python.exe seed_demo.py
    .\venv\Scripts\python.exe seed_demo.py --db klaso.db
"""

import argparse
import os
import sys
from datetime import datetime, timedelta

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

# Ensure backend directory is importable regardless of CWD
BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from app.auth.security import get_password_hash
from app.database.connection import Base
from app.database.models import (
    ApprovedRoster,
    Attendance,
    AuthorizedDomain,
    Building,
    ClassSession,
    Classroom,
    MissedClassRecord,
    Note,
    Notification,
    StudentEnrollment,
    Subject,
    User,
)

# Credential constants for demo output
ADMIN_PASSWORD = os.getenv("DEMO_ADMIN_PASSWORD", "Admin@123")
FACULTY_PASSWORD = os.getenv("DEMO_FACULTY_PASSWORD", "Faculty@123")
STUDENT_PASSWORD = os.getenv("DEMO_STUDENT_PASSWORD", "Student@123")


def seed_realistic_data(db_path: str, reset: bool = False) -> None:
    resolved_path = os.path.abspath(db_path)
    if reset and os.path.exists(resolved_path):
        os.remove(resolved_path)
        print(f"Removed existing database at {resolved_path}")

    os.makedirs(os.path.dirname(resolved_path), exist_ok=True)
    db_url = f"sqlite:///{resolved_path.replace(chr(92), '/')}"
    engine = create_engine(db_url, connect_args={"check_same_thread": False})
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    Base.metadata.create_all(bind=engine)
    db = SessionLocal()

    try:
        # 1. Authorized Domain
        if not db.query(AuthorizedDomain).filter(AuthorizedDomain.domain == "klaso.edu").first():
            db.add(AuthorizedDomain(domain="klaso.edu", is_active=True))
            db.commit()

        # 2. Buildings & Classrooms
        block_b = db.query(Building).filter(Building.block == "Block B").first()
        if not block_b:
            block_b = Building(name="Academic Block B", block="Block B", floor="2nd Floor")
            db.add(block_b)
            db.commit()
            db.refresh(block_b)

        room_204 = db.query(Classroom).filter(Classroom.room_number == "Room 204").first()
        if not room_204:
            room_204 = Classroom(room_number="Room 204", building_id=block_b.id, floor="2nd Floor", capacity=60)
            db.add(room_204)
            db.commit()
            db.refresh(room_204)

        room_108 = db.query(Classroom).filter(Classroom.room_number == "Room 108").first()
        if not room_108:
            room_108 = Classroom(room_number="Room 108", building_id=block_b.id, floor="1st Floor", capacity=60)
            db.add(room_108)
            db.commit()
            db.refresh(room_108)

        # 3. Admin (1)
        admin_spec = {
            "email": "admin@klaso.edu",
            "reg_no": "ADM001",
            "full_name": "System Administrator",
            "department": "Administration",
            "designation": "Chief Administrator",
            "phone": "9876543200",
        }
        admin = db.query(User).filter(User.email == admin_spec["email"]).first()
        if not admin:
            admin = User(
                email=admin_spec["email"],
                password_hash=get_password_hash(ADMIN_PASSWORD),
                role="admin",
                full_name=admin_spec["full_name"],
                reg_no=admin_spec["reg_no"],
                department=admin_spec["department"],
                designation=admin_spec["designation"],
                phone=admin_spec["phone"],
                is_active=True,
            )
            db.add(admin)
            db.commit()
            db.refresh(admin)

        # 4. Faculty (2)
        faculty_specs = [
            {
                "email": "dr.kumar@klaso.edu",
                "reg_no": "FAC001",
                "full_name": "Dr. Rajesh Kumar",
                "department": "Computer Science",
                "designation": "Professor & Head",
                "phone": "9876543211",
            },
            {
                "email": "prof.priya@klaso.edu",
                "reg_no": "FAC002",
                "full_name": "Prof. Priya Nair",
                "department": "Computer Science",
                "designation": "Associate Professor",
                "phone": "9876543212",
            },
        ]
        faculty_users = []
        for f_spec in faculty_specs:
            if not db.query(ApprovedRoster).filter(ApprovedRoster.email == f_spec["email"]).first():
                db.add(ApprovedRoster(
                    email=f_spec["email"],
                    reg_no=f_spec["reg_no"],
                    full_name=f_spec["full_name"],
                    role="faculty",
                    department=f_spec["department"],
                    designation=f_spec["designation"],
                    is_registered=True,
                ))
            fac = db.query(User).filter(User.email == f_spec["email"]).first()
            if not fac:
                fac = User(
                    email=f_spec["email"],
                    password_hash=get_password_hash(FACULTY_PASSWORD),
                    role="faculty",
                    full_name=f_spec["full_name"],
                    reg_no=f_spec["reg_no"],
                    department=f_spec["department"],
                    designation=f_spec["designation"],
                    phone=f_spec["phone"],
                    is_active=True,
                )
                db.add(fac)
                db.commit()
                db.refresh(fac)
            faculty_users.append(fac)
        db.commit()

        # 5. Students (10) with realistic target attendance rates
        student_specs = [
            ("aarav@klaso.edu", "22CS101", "Aarav Mehta", 0.94),
            ("lasya@klaso.edu", "22CS102", "Lasya Reddy", 0.62),      # Critical (<65%)
            ("rahul@klaso.edu", "22CS103", "Rahul Sharma", 0.88),
            ("sneha@klaso.edu", "22CS104", "Sneha Iyer", 0.71),        # Warning (65-74%)
            ("vikram@klaso.edu", "22CS105", "Vikram Singh", 0.91),
            ("ananya@klaso.edu", "22CS106", "Ananya Verma", 0.76),     # Borderline (~75%)
            ("rohan@klaso.edu", "22CS107", "Rohan Kulkarni", 0.58),    # Critical (<65%)
            ("divya@klaso.edu", "22CS108", "Divya Krishnan", 0.85),
            ("karthik@klaso.edu", "22CS109", "Karthik Rao", 0.69),     # Warning (65-74%)
            ("meera@klaso.edu", "22CS110", "Meera Joshi", 0.95),
        ]
        student_users = []
        student_rates = {}
        for idx, (email, reg_no, full_name, present_prob) in enumerate(student_specs, start=1):
            if not db.query(ApprovedRoster).filter(ApprovedRoster.email == email).first():
                db.add(ApprovedRoster(
                    email=email,
                    reg_no=reg_no,
                    full_name=full_name,
                    role="student",
                    department="Computer Science",
                    year="3rd Year",
                    section="Section A",
                    is_registered=True,
                ))
            stu = db.query(User).filter(User.email == email).first()
            if not stu:
                stu = User(
                    email=email,
                    password_hash=get_password_hash(STUDENT_PASSWORD),
                    role="student",
                    full_name=full_name,
                    reg_no=reg_no,
                    phone=f"98765001{idx:02d}",
                    department="Computer Science",
                    year="3rd Year",
                    section="Section A",
                    is_active=True,
                )
                db.add(stu)
                db.commit()
                db.refresh(stu)
            student_users.append(stu)
            student_rates[stu.id] = present_prob
        db.commit()

        # 6. Subjects (3) + ClassSessions (3) + Notes (3)
        subject_specs = [
            {
                "code": "CS301",
                "name": "Data Structures",
                "credits": 4,
                "faculty": faculty_users[0],
                "classroom": room_204,
                "day": "Monday",
                "start": "09:30 AM",
                "end": "10:30 AM",
                "topic": "Balanced Search Trees & AVL Rotations",
                "desc": "Lecture covering AVL tree balance factors, LL/RR/LR/RL rotations, and O(log n) lookup bounds.",
            },
            {
                "code": "CS302",
                "name": "Database Management Systems",
                "credits": 4,
                "faculty": faculty_users[1],
                "classroom": room_108,
                "day": "Tuesday",
                "start": "11:00 AM",
                "end": "12:00 PM",
                "topic": "Normalization (1NF to BCNF) & Transactions",
                "desc": "Functional dependencies, lossless decomposition, BCNF criteria, and ACID transaction guarantees.",
            },
            {
                "code": "CS303",
                "name": "Computer Networks",
                "credits": 3,
                "faculty": faculty_users[1],
                "classroom": room_204,
                "day": "Thursday",
                "start": "02:00 PM",
                "end": "03:00 PM",
                "topic": "TCP Congestion Control & Routing Algorithms",
                "desc": "Slow start, congestion avoidance, Dijkstra link-state routing, and Bellman-Ford distance vector.",
            },
        ]

        sessions = []
        for s_spec in subject_specs:
            subj = db.query(Subject).filter(Subject.code == s_spec["code"]).first()
            if not subj:
                subj = Subject(
                    code=s_spec["code"],
                    name=s_spec["name"],
                    department="Computer Science",
                    semester_number=5,
                    credits=s_spec["credits"],
                    description=f"5th Semester core course on {s_spec['name']}.",
                )
                db.add(subj)
                db.commit()
                db.refresh(subj)

            sess = db.query(ClassSession).filter(ClassSession.subject_id == subj.id).first()
            if not sess:
                sess = ClassSession(
                    subject_id=subj.id,
                    faculty_id=s_spec["faculty"].id,
                    classroom_id=s_spec["classroom"].id,
                    day_of_week=s_spec["day"],
                    start_time=s_spec["start"],
                    end_time=s_spec["end"],
                    semester="5th Semester",
                    section="Section A",
                )
                db.add(sess)
                db.commit()
                db.refresh(sess)
            sessions.append((sess, subj, s_spec["faculty"], s_spec["topic"]))

            if not db.query(Note).filter(Note.subject_id == subj.id, Note.title == s_spec["topic"]).first():
                db.add(Note(
                    title=s_spec["topic"],
                    description=s_spec["desc"],
                    content_text=s_spec["desc"],
                    unit_number=1,
                    subject_id=subj.id,
                    class_session_id=sess.id,
                    faculty_id=s_spec["faculty"].id,
                ))
                db.commit()

        # Enroll all 10 students in all 3 class sessions
        for sess, _, _, _ in sessions:
            for stu in student_users:
                exists_enr = db.query(StudentEnrollment).filter(
                    StudentEnrollment.student_id == stu.id,
                    StudentEnrollment.class_session_id == sess.id,
                ).first()
                if not exists_enr:
                    db.add(StudentEnrollment(student_id=stu.id, class_session_id=sess.id))
        db.commit()

        # 7. 30 Class Days of Realistic Attendance Data (skipping Sundays)
        class_dates = []
        cursor = datetime.now().date()
        while len(class_dates) < 30:
            if cursor.weekday() != 6:  # Exclude Sunday
                class_dates.append(cursor.strftime("%Y-%m-%d"))
            cursor -= timedelta(days=1)
        class_dates.reverse()

        attendance_inserted = 0
        missed_inserted = 0

        for day_idx, date_str in enumerate(class_dates):
            for subj_idx, (sess, subj, fac, topic) in enumerate(sessions):
                time_str = f"{sess.start_time} – {sess.end_time}"
                for stu_idx, stu in enumerate(student_users):
                    existing_att = db.query(Attendance).filter(
                        Attendance.student_id == stu.id,
                        Attendance.class_session_id == sess.id,
                        Attendance.date == date_str,
                    ).first()
                    if existing_att:
                        continue

                    # Deterministic per-(student, subject) attendance schedule generating varied real logs
                    # without random() calls: some students ~90%+, some ~75-85%, some <75%.
                    target_present = round(student_rates[stu.id] * len(class_dates))
                    # Slight deterministic per-subject variation (-1, 0, +1) keeping average near target
                    subj_delta = ((stu_idx + subj_idx) % 3) - 1
                    present_count = max(1, min(len(class_dates), target_present + subj_delta))
                    absent_count = len(class_dates) - present_count

                    # Spread absent_count days evenly across the 30-day schedule using phase shift
                    is_absent = False
                    if absent_count > 0:
                        phase = (stu_idx * 3 + subj_idx * 5) % len(class_dates)
                        shifted = (day_idx + phase) % len(class_dates)
                        is_absent = ((shifted * absent_count) // len(class_dates)) != (((shifted + 1) * absent_count) // len(class_dates))

                    if is_absent:
                        att_status = "absent"
                    elif day_idx % 11 == (stu_idx + subj_idx) % 11 and absent_count > 1:
                        att_status = "late"
                    else:
                        att_status = "present"

                    att_rec = Attendance(
                        student_id=stu.id,
                        class_session_id=sess.id,
                        date=date_str,
                        status=att_status,
                        marked_by=fac.id,
                    )
                    db.add(att_rec)
                    db.flush()
                    attendance_inserted += 1

                    if att_status == "absent":
                        db.add(MissedClassRecord(
                            student_id=stu.id,
                            attendance_id=att_rec.id,
                            class_session_id=sess.id,
                            subject_id=subj.id,
                            faculty_id=fac.id,
                            subject_name=subj.name,
                            subject_code=subj.code,
                            faculty_name=fac.full_name,
                            lecture_topic=topic,
                            lecture_date=date_str,
                            lecture_time=time_str,
                            attendance_status="Absent",
                            completion_percentage=0,
                        ))
                        missed_inserted += 1

        db.commit()

        # Generate low-attendance notifications where applicable
        for stu in student_users:
            logs = db.query(Attendance).filter(Attendance.student_id == stu.id).all()
            if logs:
                att_cnt = sum(1 for l in logs if l.status in ["present", "late"])
                pct = round(att_cnt / len(logs) * 100, 1)
                if pct < 75.0:
                    has_notif = db.query(Notification).filter(
                        Notification.user_id == stu.id,
                        Notification.type == "attendance_warning",
                    ).first()
                    if not has_notif:
                        db.add(Notification(
                            user_id=stu.id,
                            title="Low Attendance Alert",
                            message=f"Your overall attendance is {pct}%, below the 75% threshold.",
                            type="attendance_warning",
                        ))
        db.commit()

        # 8. Print Summary & Login Credentials
        print("=" * 72)
        print(f"KLASO DEMO DATABASE SEEDED SUCCESSFULLY -> {resolved_path}")
        print("=" * 72)
        print(
            f"Summary: 1 Admin | {len(faculty_users)} Faculty | {len(student_users)} Students | "
            f"{len(sessions)} Subjects | {len(class_dates)} Class Days | "
            f"{attendance_inserted} New Attendance Records | {missed_inserted} Missed Class Records"
        )

        print("\n[ADMIN CREDENTIALS]")
        print(f"  Email: {admin.email:<24} | Reg/ID: {admin.reg_no:<8} | Password: {ADMIN_PASSWORD}")

        print("\n[FACULTY CREDENTIALS]")
        for fac in faculty_users:
            print(f"  Email: {fac.email:<24} | Fac ID: {fac.reg_no:<8} | Password: {FACULTY_PASSWORD} | {fac.full_name}")

        print("\n[STUDENT CREDENTIALS & 30-DAY ATTENDANCE]")
        for stu in student_users:
            logs = db.query(Attendance).filter(Attendance.student_id == stu.id).all()
            present_cnt = sum(1 for l in logs if l.status in ["present", "late"])
            pct = round(present_cnt / len(logs) * 100, 1) if logs else 0.0
            print(
                f"  Email: {stu.email:<24} | Reg No: {stu.reg_no:<8} | Password: {STUDENT_PASSWORD} | "
                f"{stu.full_name:<16} | Attendance: {pct:5.1f}% ({present_cnt}/{len(logs)})"
            )
        print("=" * 72)

    finally:
        db.close()


if __name__ == "__main__":
    default_db = os.path.join(BACKEND_DIR, "klaso_demo.db")
    parser = argparse.ArgumentParser(description="Seed Klaso with realistic demo accounts and 30 days of attendance.")
    parser.add_argument("--db", default=default_db, help="Path to SQLite DB file (defaults to backend/klaso_demo.db)")
    parser.add_argument("--reset", action="store_true", help="Delete and recreate target SQLite DB before seeding")
    args = parser.parse_args()
    seed_realistic_data(args.db, reset=args.reset)
