"""
Idempotent realistic demo seed script for Klaso.

Reads exact SQLAlchemy models and populates:
- Preserves admin@klaso.edu / Admin@123, faculty@klaso.edu / Faculty@123, student@klaso.edu / Student@123
- 40 students (STU101 to STU140, 5th Semester, Section A, password Student@123) enrolled in all 4 subjects
- 4 faculty members (password Faculty@123), 1 per subject
- 4 slotted subjects in Room 101:
    Slot A: Data Structures (CS301)
    Slot B: Database Management Systems (CS302)
    Slot C: Operating Systems (CS304)
    Slot D: Computer Networks (CS303)
- 30 non-Sunday attendance days aligned with A/B & C/D slot rotation:
    most students 75-95%, 5 below 75%, 2 above 98%
- 4 course materials per subject (linked by subject_id and class_session_id)
- 3 assessments per subject: Quiz (10), Assignment (20), Internal (50), with marks for all 40 students

Usage (from `backend/`):
    .\venv\Scripts\python.exe seed_demo_data.py
"""

import os
import random
import sqlite3
import sys
from datetime import datetime, timedelta

BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from app.auth.security import get_password_hash
from app.database.connection import Base, DATABASE_URL, SessionLocal, engine, ensure_sqlite_migrations
from app.database.models import (
    ApprovedRoster,
    Assessment,
    AssessmentMark,
    Attendance,
    AuthorizedDomain,
    Building,
    ClassSession,
    Classroom,
    MissedClassRecord,
    Note,
    RotationConfig,
    StudentEnrollment,
    Subject,
    User,
)
from app.services.slot_rotation import get_rotation_info_for_date


INDIAN_STUDENT_NAMES = [
    ("Aarav", "Sharma"),        # STU101 -> linked to student@klaso.edu
    ("Diya", "Patel"),          # STU102 -> >98%
    ("Rohan", "Verma"),         # STU103 -> >98%
    ("Anika", "Reddy"),         # STU104
    ("Kabir", "Mehta"),         # STU105
    ("Ishita", "Desai"),        # STU106
    ("Aditya", "Kulkarni"),     # STU107
    ("Kavya", "Iyer"),          # STU108
    ("Siddharth", "Joshi"),     # STU109
    ("Neha", "Agarwal"),        # STU110
    ("Vivaan", "Malhotra"),     # STU111
    ("Sanya", "Kapoor"),        # STU112
    ("Arjun", "Bhat"),          # STU113
    ("Pooja", "Hegde"),         # STU114
    ("Karthik", "Subramanian"), # STU115
    ("Riya", "Chatterjee"),     # STU116
    ("Nikhil", "Bansal"),       # STU117
    ("Tanvi", "Kaur"),          # STU118
    ("Pranav", "Gokhale"),      # STU119
    ("Shreya", "Mukherjee"),    # STU120
    ("Harsh", "Tiwari"),        # STU121
    ("Meenakshi", "Pillai"),    # STU122
    ("Varun", "Choudhary"),     # STU123
    ("Aditi", "Rao"),           # STU124
    ("Yash", "Srivastava"),     # STU125
    ("Nandini", "Krishnan"),    # STU126
    ("Manish", "Pandey"),       # STU127
    ("Aishwarya", "Menon"),     # STU128
    ("Dev", "thakur"),          # STU129
    ("Simran", "Gill"),         # STU130
    ("Gaurav", "Saxena"),       # STU131
    ("Bhavna", "Mishra"),       # STU132
    ("Akash", "Deshmukh"),      # STU133
    ("Snehal", "Patil"),        # STU134
    ("Tarun", "Khandelwal"),    # STU135
    ("Kriti", "Sinha"),         # STU136 -> <75%
    ("Omkar", "Jadhav"),        # STU137 -> <75%
    ("Pallavi", "Sen"),         # STU138 -> <75%
    ("Deepak", "Chauhan"),      # STU139 -> <75%
    ("Ritika", "Bose"),         # STU140 -> <75%
]

FACULTY_SPECS = [
    {
        "email": "faculty@klaso.edu",
        "reg_no": "FAC101",
        "full_name": "Dr. Arvind Rao",
        "designation": "Professor",
        "slot": "A",
        "subject_code": "CS301",
        "subject_name": "Data Structures",
        "day_of_week": "Monday",
        "start_time": "09:00 AM",
        "end_time": "10:00 AM",
    },
    {
        "email": "ananya.iyer@klaso.edu",
        "reg_no": "FAC102",
        "full_name": "Prof. Ananya Iyer",
        "designation": "Associate Professor",
        "slot": "B",
        "subject_code": "CS302",
        "subject_name": "Database Management Systems",
        "day_of_week": "Monday",
        "start_time": "10:15 AM",
        "end_time": "11:15 AM",
    },
    {
        "email": "vikram.menon@klaso.edu",
        "reg_no": "FAC103",
        "full_name": "Dr. Vikram Menon",
        "designation": "Professor",
        "slot": "C",
        "subject_code": "CS304",
        "subject_name": "Operating Systems",
        "day_of_week": "Tuesday",
        "start_time": "09:00 AM",
        "end_time": "10:00 AM",
    },
    {
        "email": "meera.nair@klaso.edu",
        "reg_no": "FAC104",
        "full_name": "Prof. Meera Nair",
        "designation": "Assistant Professor",
        "slot": "D",
        "subject_code": "CS303",
        "subject_name": "Computer Networks",
        "day_of_week": "Tuesday",
        "start_time": "10:15 AM",
        "end_time": "11:15 AM",
    },
]

MATERIALS_BY_CODE = {
    "CS301": [
        ("Arrays, Linked Lists & Complexity Analysis", "Foundations of Big-O notation, dynamic arrays, singly & doubly linked lists."),
        ("Stacks, Queues & Expression Evaluation", "Infix-to-postfix conversion, circular queues, and priority queues."),
        ("Binary Trees, BST & AVL Rotations", "Tree traversals, insertion, deletion, and LL/RR/LR/RL balancing."),
        ("Graphs: BFS, DFS & Shortest Paths", "Adjacency lists, topological sort, Dijkstra, and minimum spanning trees."),
    ],
    "CS302": [
        ("ER Modeling & Relational Algebra", "Entity-relationship diagrams, keys, joins, and relational algebra operators."),
        ("SQL Queries, Views & Indexing", "Subqueries, aggregations, window functions, and B+ tree indexes."),
        ("Normalization: 1NF to BCNF", "Functional dependencies, lossless decomposition, and dependency preservation."),
        ("Transactions, ACID & Concurrency Control", "Two-phase locking, deadlock detection, and MVCC isolation levels."),
    ],
    "CS304": [
        ("Processes, Threads & CPU Scheduling", "Process states, PCB, FCFS, SJF, Round Robin, and multi-level queues."),
        ("Synchronization & Deadlocks", "Semaphores, mutexes, Banker's algorithm, and classic IPC problems."),
        ("Memory Management & Virtual Memory", "Paging, segmentation, TLB, page replacement (LRU/FIFO/Optimal)."),
        ("File Systems & Disk Scheduling", "Inode structures, directory allocation, and SCAN/C-SCAN scheduling."),
    ],
    "CS303": [
        ("OSI & TCP/IP Reference Models", "Layered protocol architecture, encapsulation, and switching fundamentals."),
        ("Data Link Layer & Error Control", "Framing, CRC, sliding window protocols (GBN/SR), and MAC/CSMA."),
        ("Network Layer, IPv4 Subnetting & Routing", "CIDR addressing, NAT, OSPF link-state, and distance-vector routing."),
        ("Transport Layer: TCP & Congestion Control", "Three-way handshake, flow control, AIMD congestion window, and DNS/HTTP."),
    ],
}


def _ensure_user_with_roster(db, *, email, password_plain, role, full_name, reg_no, department="Computer Science", year=None, section=None, designation=None):
    user = db.query(User).filter(User.email == email).first()
    if not user:
        user = db.query(User).filter(User.reg_no == reg_no).first()
    if not user:
        user = User(
            email=email,
            password_hash=get_password_hash(password_plain),
            role=role,
            full_name=full_name,
            reg_no=reg_no,
            department=department,
            year=year,
            section=section,
            designation=designation,
            is_active=True,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    else:
        changed = False
        if role == "student":
            if not user.year:
                user.year = year
                changed = True
            if not user.section:
                user.section = section
                changed = True
            if not user.department:
                user.department = department
                changed = True
        if changed:
            db.commit()

    if role in ("student", "faculty"):
        roster = db.query(ApprovedRoster).filter(
            (ApprovedRoster.email == user.email) | (ApprovedRoster.reg_no == user.reg_no)
        ).first()
        if not roster:
            db.add(
                ApprovedRoster(
                    email=user.email,
                    reg_no=user.reg_no,
                    full_name=user.full_name,
                    role=role,
                    department=user.department or department,
                    year=user.year,
                    section=user.section,
                    designation=user.designation,
                    is_registered=True,
                )
            )
            db.commit()
    return user


def run_seed():
    ensure_sqlite_migrations(engine)
    Base.metadata.create_all(bind=engine)
    rng = random.Random(2026)

    db = SessionLocal()
    try:
        # 1. Domains
        for dom in ("klaso.edu", "college-domain.com"):
            if not db.query(AuthorizedDomain).filter(AuthorizedDomain.domain == dom).first():
                db.add(AuthorizedDomain(domain=dom, is_active=True))
        db.commit()

        # 2. Rotation Config anchored to first of the 30 instructional days so past + today match cleanly
        today = datetime.now().date()
        # Gather last 30 non-Sunday instructional weekdays (Mon-Fri so rotation_info always active)
        hist_dates = []
        cursor = today
        while len(hist_dates) < 30:
            if cursor.weekday() < 5:  # Mon-Fri (also skips Sundays & Saturdays)
                hist_dates.append(cursor.isoformat())
            cursor -= timedelta(days=1)
        hist_dates.reverse()  # oldest -> newest (30 dates)

        cfg = db.query(RotationConfig).order_by(RotationConfig.id.asc()).first()
        if not cfg:
            cfg = RotationConfig(rotation_start_date=hist_dates[0], starting_group="AB")
            db.add(cfg)
            db.commit()

        # 3. Admin account
        _ensure_user_with_roster(
            db,
            email="admin@klaso.edu",
            password_plain="Admin@123",
            role="admin",
            full_name="System Administrator",
            reg_no="ADM001",
            department="Administration",
            designation="Chief Administrator",
        )

        # 4. Classroom Room 101 in Main Academic Block
        building = db.query(Building).filter(Building.name == "Main Academic Block").first()
        if not building:
            building = Building(name="Main Academic Block", block="Block A", floor="1st Floor")
            db.add(building)
            db.commit()
            db.refresh(building)

        room_101 = db.query(Classroom).filter(
            Classroom.room_number == "Room 101",
            Classroom.building_id == building.id,
        ).first()
        if not room_101:
            room_101 = Classroom(room_number="Room 101", building_id=building.id, floor="1st Floor", capacity=80)
            db.add(room_101)
            db.commit()
            db.refresh(room_101)

        # 5. Four Faculty + Four Slotted Subjects (A, B, C, D) in Room 101
        slot_sessions = {}
        subject_map = {}
        faculty_map = {}

        for spec in FACULTY_SPECS:
            fac = _ensure_user_with_roster(
                db,
                email=spec["email"],
                password_plain="Faculty@123",
                role="faculty",
                full_name=spec["full_name"],
                reg_no=spec["reg_no"],
                department="Computer Science",
                designation=spec["designation"],
            )
            faculty_map[spec["subject_code"]] = fac

            subj = db.query(Subject).filter(Subject.code == spec["subject_code"]).first()
            if not subj:
                subj = Subject(
                    code=spec["subject_code"],
                    name=spec["subject_name"],
                    department="Computer Science",
                    semester_number=5,
                    credits=4,
                    description=f"5th Semester core course: {spec['subject_name']}.",
                )
                db.add(subj)
                db.commit()
                db.refresh(subj)
            else:
                subj.name = spec["subject_name"]
                subj.semester_number = 5
                db.commit()
            subject_map[spec["subject_code"]] = subj

            # Find or update the 5th Semester Section A session for this slot/subject
            sess = db.query(ClassSession).filter(
                ClassSession.semester == "5th Semester",
                ClassSession.section == "Section A",
                ClassSession.slot == spec["slot"],
            ).first()
            if not sess:
                sess = ClassSession(
                    subject_id=subj.id,
                    faculty_id=fac.id,
                    classroom_id=room_101.id,
                    day_of_week=spec["day_of_week"],
                    slot=spec["slot"],
                    start_time=spec["start_time"],
                    end_time=spec["end_time"],
                    semester="5th Semester",
                    section="Section A",
                )
                db.add(sess)
                db.commit()
                db.refresh(sess)
            else:
                # Re-align slot subject, faculty, classroom & timing cleanly without breaking existing FK refs
                sess.subject_id = subj.id
                sess.faculty_id = fac.id
                sess.classroom_id = room_101.id
                sess.day_of_week = spec["day_of_week"]
                sess.start_time = spec["start_time"]
                sess.end_time = spec["end_time"]
                db.commit()
                db.refresh(sess)

            slot_sessions[spec["slot"]] = sess

        # 6. Forty Students (STU101 to STU140), 5th Semester Section A
        students = []
        used_emails = {row[0] for row in db.query(User.email).all()}

        for idx, (first, last) in enumerate(INDIAN_STUDENT_NAMES):
            reg_no = f"STU{101 + idx}"
            if idx == 0:
                email = "student@klaso.edu"
            else:
                base_email = f"{first.lower()}.{last.lower()}@klaso.edu"
                email = base_email
                # Avoid rare collision if email already existed for another reg_no
                existing_owner = db.query(User).filter(User.email == email).first()
                if existing_owner and existing_owner.reg_no != reg_no:
                    email = f"{first.lower()}.{last.lower()}{101 + idx}@klaso.edu"

            st = _ensure_user_with_roster(
                db,
                email=email,
                password_plain="Student@123",
                role="student",
                full_name=f"{first} {last.title()}",
                reg_no=reg_no,
                department="Computer Science",
                year="3rd Year",
                section="Section A",
            )
            students.append(st)

        # Enroll all 40 students in all 4 slot sessions (idempotent)
        existing_enrollments = set(
            db.query(StudentEnrollment.student_id, StudentEnrollment.class_session_id).all()
        )
        new_enrollments = []
        for st in students:
            for sess in slot_sessions.values():
                pair = (st.id, sess.id)
                if pair not in existing_enrollments:
                    new_enrollments.append(StudentEnrollment(student_id=st.id, class_session_id=sess.id))
                    existing_enrollments.add(pair)
        if new_enrollments:
            db.add_all(new_enrollments)
            db.commit()

        # 7. 30 Days of Attendance History (excluding Sundays; aligned with A/B & C/D active slots)
        # Assign realistic attendance probabilities across the 40 students:
        # idx 1, 2 -> >98% (1.00 and 0.99); idx 35..39 (5 students) -> <75% (0.60..0.71);
        # remaining 33 students -> 78%..94%
        target_rates = {}
        for idx, st in enumerate(students):
            if idx == 1:
                target_rates[st.id] = 1.00
            elif idx == 2:
                target_rates[st.id] = 0.99
            elif idx >= 35:
                target_rates[st.id] = [0.60, 0.64, 0.68, 0.70, 0.72][idx - 35]
            else:
                target_rates[st.id] = 0.78 + ((idx * 7) % 16) * 0.01  # 78% to 93%

        existing_att_keys = set(
            db.query(Attendance.student_id, Attendance.class_session_id, Attendance.date).all()
        )
        new_attendance = []
        absent_items = []

        for d_idx, d_str in enumerate(hist_dates):
            rot = get_rotation_info_for_date(db, d_str)
            active_slots = rot.get("active_slots") or (["A", "B"] if d_idx % 2 == 0 else ["C", "D"])
            for sl in active_slots:
                sess = slot_sessions[sl]
                for st_idx, st in enumerate(students):
                    key = (st.id, sess.id, d_str)
                    if key in existing_att_keys:
                        continue
                    rate = target_rates[st.id]
                    if rate >= 1.0:
                        status = "present"
                    elif rate >= 0.985:
                        # Out of 30 classes, 1 absence keeps >= 96.7%, or 0 absences = 100%, let's keep 0 missed on idx 2?
                        # Actually 30 days * 2 active slots = 60 classes per student; 1 absence out of 60 = 59/60 = 98.33%!
                        status = "absent" if (d_idx == 10 and sl == active_slots[0]) else "present"
                    else:
                        status = "present" if rng.random() < rate else "absent"

                    att_obj = Attendance(
                        student_id=st.id,
                        class_session_id=sess.id,
                        date=d_str,
                        status=status,
                        marked_by=sess.faculty_id,
                    )
                    new_attendance.append(att_obj)
                    if status == "absent":
                        absent_items.append((att_obj, sess))
                    existing_att_keys.add(key)

        if new_attendance:
            db.add_all(new_attendance)
            db.flush()
            existing_missed_att_ids = {row[0] for row in db.query(MissedClassRecord.attendance_id).all()}
            missed_to_add = []
            for att_obj, sess in absent_items:
                if att_obj.id not in existing_missed_att_ids:
                    subj = db.query(Subject).filter(Subject.id == sess.subject_id).first()
                    fac = db.query(User).filter(User.id == sess.faculty_id).first()
                    missed_to_add.append(
                        MissedClassRecord(
                            student_id=att_obj.student_id,
                            attendance_id=att_obj.id,
                            class_session_id=sess.id,
                            subject_id=sess.subject_id,
                            faculty_id=sess.faculty_id,
                            subject_name=subj.name if subj else "",
                            subject_code=subj.code if subj else "",
                            faculty_name=fac.full_name if fac else "Faculty",
                            lecture_topic=f"Lecture on {subj.name if subj else 'Topic'}",
                            lecture_date=att_obj.date,
                            lecture_time=f"{sess.start_time} – {sess.end_time}",
                            attendance_status="Absent",
                            completion_percentage=0,
                        )
                    )
            if missed_to_add:
                db.add_all(missed_to_add)
            db.commit()

        # 8. 4 Course Materials per subject (linked by subject_id)
        for spec in FACULTY_SPECS:
            code = spec["subject_code"]
            subj = subject_map[code]
            fac = faculty_map[code]
            sess = slot_sessions[spec["slot"]]
            for unit_num, (title, desc) in enumerate(MATERIALS_BY_CODE[code], start=1):
                exists = db.query(Note).filter(
                    Note.subject_id == subj.id,
                    Note.title == title,
                ).first()
                if not exists:
                    db.add(
                        Note(
                            title=title,
                            description=desc,
                            content_text=f"{title}\n\n{desc}\nKey exam preparation summary and worked examples for {subj.name}.",
                            file_url=None,
                            link_url=f"https://ocw.mit.edu/search/?q={subj.code}",
                            unit_number=unit_num,
                            subject_id=subj.id,
                            class_session_id=sess.id,
                            faculty_id=fac.id,
                        )
                    )
        db.commit()

        # 9. Assessments (Quiz 10, Assignment 20, Internal Test 50) + Marks for all 40 students
        assessment_templates = [
            ("Quiz 1", "Quiz", 10.0, hist_dates[-12]),
            ("Assignment 1", "Assignment", 20.0, hist_dates[-6]),
            ("Internal Assessment 1", "Internal", 50.0, hist_dates[-2]),
        ]
        for spec in FACULTY_SPECS:
            code = spec["subject_code"]
            subj = subject_map[code]
            fac = faculty_map[code]
            for a_name, a_type, max_m, a_date in assessment_templates:
                full_name = f"{subj.code} {a_name}"
                ass = db.query(Assessment).filter(
                    Assessment.subject_id == subj.id,
                    Assessment.name == full_name,
                ).first()
                if not ass:
                    ass = Assessment(
                        subject_id=subj.id,
                        faculty_id=fac.id,
                        name=full_name,
                        assessment_type=a_type,
                        max_marks=max_m,
                        assessment_date=a_date,
                        description=f"{a_type} covering core units of {subj.name}.",
                    )
                    db.add(ass)
                    db.commit()
                    db.refresh(ass)

                existing_marks = {
                    row[0] for row in db.query(AssessmentMark.student_id).filter(AssessmentMark.assessment_id == ass.id).all()
                }
                marks_to_add = []
                for idx, st in enumerate(students):
                    if st.id in existing_marks:
                        continue
                    # Realistic mark strictly in [0, max_m]
                    ratio = min(0.98, max(0.45, target_rates[st.id] - 0.05 + rng.uniform(-0.08, 0.08)))
                    score = round(min(max_m, max(0.0, ratio * max_m)), 1)
                    marks_to_add.append(
                        AssessmentMark(
                            assessment_id=ass.id,
                            student_id=st.id,
                            marks_obtained=score,
                            remarks="Excellent" if score >= 0.85 * max_m else "Good" if score >= 0.65 * max_m else "Needs review",
                        )
                    )
                if marks_to_add:
                    db.add_all(marks_to_add)
                    db.commit()

        print("seed_demo_data.py completed cleanly!")
    finally:
        db.close()

    # Print final row counts of every table
    db_file = str(engine.url).replace("sqlite:///", "")
    conn = sqlite3.connect(db_file)
    tables = [r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").fetchall()]
    print(f"\nSQLite DB Path: {DATABASE_URL}")
    print("Table Row Counts:")
    for t in tables:
        cnt = conn.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
        print(f"  {t}: {cnt}")
    conn.close()


if __name__ == "__main__":
    run_seed()
