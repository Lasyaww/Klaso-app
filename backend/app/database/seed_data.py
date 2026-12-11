from datetime import datetime
from app.database.connection import Base, engine, SessionLocal, ensure_sqlite_migrations
from app.database.models import (
    User, AuthorizedDomain, Building, Classroom, Subject, ClassSession,
    StudentEnrollment, RotationConfig
)
from app.auth.security import get_password_hash


def _get_or_create_demo_classroom(db) -> Classroom:
    building = db.query(Building).filter(Building.name == "Main Academic Block").first()
    if not building:
        building = Building(name="Main Academic Block", block="Block A", floor="1st Floor")
        db.add(building)
        db.commit()
        db.refresh(building)

    room = db.query(Classroom).filter(
        Classroom.room_number == "Room 101",
        Classroom.building_id == building.id,
    ).first()
    if not room:
        room = Classroom(room_number="Room 101", building_id=building.id, floor="1st Floor", capacity=60)
        db.add(room)
        db.commit()
        db.refresh(room)
    return room


def seed_minimal_accounts_and_curriculum(db) -> None:
    """Idempotently ensure 1 Admin, 1 Faculty, 1 Student, and 4 slotted subjects exist without duplicates."""
    # 1. Authorized Email Domains
    for dom in ("klaso.edu", "college-domain.com"):
        if not db.query(AuthorizedDomain).filter(AuthorizedDomain.domain == dom).first():
            db.add(AuthorizedDomain(domain=dom, is_active=True))
    db.commit()

    # 2. Rotation Config
    if not db.query(RotationConfig).first():
        today_str = datetime.now().strftime("%Y-%m-%d")
        db.add(RotationConfig(rotation_start_date=today_str, starting_group="AB"))
        db.commit()

    # 3. Minimal Accounts (only created if email does not already exist)
    admin = db.query(User).filter(User.email == "admin@klaso.edu").first()
    if not admin:
        reg_no = "ADM001" if not db.query(User).filter(User.reg_no == "ADM001").first() else "ADMDEMO"
        admin = User(
            email="admin@klaso.edu",
            password_hash=get_password_hash("Admin@123"),
            role="admin",
            full_name="System Administrator",
            reg_no=reg_no,
            department="Administration",
            designation="Chief Administrator",
            is_active=True,
        )
        db.add(admin)
        db.commit()
        db.refresh(admin)

    faculty = db.query(User).filter(User.email == "faculty@klaso.edu").first()
    if not faculty:
        reg_no = "FAC101" if not db.query(User).filter(User.reg_no == "FAC101").first() else "FACDEMO"
        faculty = User(
            email="faculty@klaso.edu",
            password_hash=get_password_hash("Faculty@123"),
            role="faculty",
            full_name="Campus Faculty",
            reg_no=reg_no,
            department="Computer Science",
            designation="Professor",
            is_active=True,
        )
        db.add(faculty)
        db.commit()
        db.refresh(faculty)

    student = db.query(User).filter(User.email == "student@klaso.edu").first()
    if not student:
        reg_no = "STU101" if not db.query(User).filter(User.reg_no == "STU101").first() else "STUDEMO"
        student = User(
            email="student@klaso.edu",
            password_hash=get_password_hash("Student@123"),
            role="student",
            full_name="Campus Student",
            reg_no=reg_no,
            department="Computer Science",
            year="3rd Year",
            section="Section A",
            is_active=True,
        )
        db.add(student)
        db.commit()
        db.refresh(student)

    # 4. Link minimal 4-slot curriculum (Slots A, B, C, D) ONLY if faculty/student have no classes yet
    existing_faculty_sessions = db.query(ClassSession).filter(ClassSession.faculty_id == faculty.id).all()
    if not existing_faculty_sessions:
        classroom = _get_or_create_demo_classroom(db)
        sample_slots = [
            ("A", "CS301", "Data Structures", "Monday", "09:00 AM", "10:00 AM"),
            ("B", "CS302", "Database Management Systems", "Monday", "10:15 AM", "11:15 AM"),
            ("C", "CS303", "Computer Networks", "Tuesday", "09:00 AM", "10:00 AM"),
            ("D", "CS304", "Operating Systems", "Tuesday", "10:15 AM", "11:15 AM"),
        ]
        created_sessions = []
        for slot_letter, code, name, day_name, start_t, end_t in sample_slots:
            subj = db.query(Subject).filter(Subject.code == code).first()
            if not subj:
                subj = Subject(
                    code=code,
                    name=name,
                    department="Computer Science",
                    semester_number=5,
                    credits=4,
                    description=f"Core course covering {name}.",
                )
                db.add(subj)
                db.commit()
                db.refresh(subj)

            sess = ClassSession(
                subject_id=subj.id,
                faculty_id=faculty.id,
                classroom_id=classroom.id,
                day_of_week=day_name,
                slot=slot_letter,
                start_time=start_t,
                end_time=end_t,
                semester="5th Semester",
                section="Section A",
            )
            db.add(sess)
            db.commit()
            db.refresh(sess)
            created_sessions.append(sess)
        existing_faculty_sessions = created_sessions

    # Ensure demo student is enrolled in those sample sessions if they have 0 enrollments
    has_enrollments = db.query(StudentEnrollment).filter(StudentEnrollment.student_id == student.id).first()
    if not has_enrollments:
        for sess in existing_faculty_sessions:
            db.add(StudentEnrollment(student_id=student.id, class_session_id=sess.id))
        db.commit()


def init_db_and_seed():
    ensure_sqlite_migrations(engine)
    Base.metadata.create_all(bind=engine)

    db = SessionLocal()
    try:
        seed_minimal_accounts_and_curriculum(db)
        print("Database ready with minimal Admin, Faculty, and Student starter accounts.")
    finally:
        db.close()
