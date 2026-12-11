from datetime import datetime
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.auth.security import get_password_hash, verify_password
from app.database.connection import Base, ensure_sqlite_migrations
from app.database.models import (
    AuthorizedDomain,
    ClassSession,
    Note,
    RotationConfig,
    StudentEnrollment,
    Subject,
    User,
)
from app.database.seed_data import seed_minimal_accounts_and_curriculum


def _login(client, email: str, password: str, role: str) -> str:
    res = client.post("/api/auth/login", json={"email": email, "password": password, "role": role})
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


def test_minimal_seed_idempotent_and_login_all_roles(tmp_path):
    """Startup seed creates Admin, Faculty, Student + 4 slotted subjects idempotently with valid bcrypt hashes."""
    db_file = tmp_path / "fresh_klaso.db"
    eng = create_engine(f"sqlite:///{db_file}", connect_args={"check_same_thread": False})
    SessionTemp = sessionmaker(autocommit=False, autoflush=False, bind=eng)

    ensure_sqlite_migrations(eng)
    Base.metadata.create_all(bind=eng)
    db = SessionTemp()
    try:
        seed_minimal_accounts_and_curriculum(db)
        # Re-running seed must NOT create duplicate accounts or sessions
        seed_minimal_accounts_and_curriculum(db)

        users = {u.email: u for u in db.query(User).all()}
        assert set(users.keys()) == {"admin@klaso.edu", "faculty@klaso.edu", "student@klaso.edu"}
        assert verify_password("Admin@123", users["admin@klaso.edu"].password_hash)
        assert verify_password("Faculty@123", users["faculty@klaso.edu"].password_hash)
        assert verify_password("Student@123", users["student@klaso.edu"].password_hash)
        assert db.query(Subject).count() == 4
        assert db.query(ClassSession).count() == 4
        assert db.query(StudentEnrollment).count() == 4
        assert db.query(Note).count() == 0
    finally:
        db.close()
        eng.dispose()


def test_login_distinct_error_messages_for_all_roles(client):
    """Verify clear error messages for unknown email vs wrong password, and working logins for all 3 roles."""
    _login(client, "admin@klaso.edu", "adminpass", "admin")
    _login(client, "testfaculty@klaso.edu", "pass", "faculty")
    _login(client, "teststudent@klaso.edu", "pass", "student")

    bad_email = client.post("/api/auth/login", json={"email": "nobody@klaso.edu", "password": "pass", "role": "student"})
    assert bad_email.status_code == 400
    assert "No account found" in bad_email.json()["detail"]

    bad_pwd = client.post("/api/auth/login", json={"email": "teststudent@klaso.edu", "password": "wrong", "role": "student"})
    assert bad_pwd.status_code == 400
    assert "Incorrect password" in bad_pwd.json()["detail"]


def test_empty_states_for_clean_student(client):
    token = _login(client, "teststudent@klaso.edu", "pass", "student")
    headers = {"Authorization": f"Bearer {token}"}

    att = client.get("/api/students/attendance", headers=headers)
    assert att.status_code == 200
    assert att.json()["subjects"] == []
    assert att.json()["overall_percentage"] == 0.0

    mats = client.get("/api/materials", headers=headers)
    assert mats.status_code == 200
    assert mats.json() == []

    results = client.get("/api/students/results", headers=headers)
    assert results.status_code == 200
    assert results.json()["results"] == []
    assert results.json()["summary"]["assessment_count"] == 0


def test_subject_wise_materials_and_enrollment_isolation(client, db_session):
    admin_tok = _login(client, "admin@klaso.edu", "adminpass", "admin")
    fac_tok = _login(client, "testfaculty@klaso.edu", "pass", "faculty")
    stu_tok = _login(client, "teststudent@klaso.edu", "pass", "student")

    admin_hdr = {"Authorization": f"Bearer {admin_tok}"}
    fac_hdr = {"Authorization": f"Bearer {fac_tok}"}
    stu_hdr = {"Authorization": f"Bearer {stu_tok}"}

    # Create 2 subjects via Admin
    s1 = client.post("/api/admin/subjects", json={"code": "CS101", "name": "Algorithms", "semester_number": 5}, headers=admin_hdr).json()
    s2 = client.post("/api/admin/subjects", json={"code": "CS102", "name": "Networks", "semester_number": 5}, headers=admin_hdr).json()

    # Admin assigns faculty ONLY to s1 (Slot A), not s2
    fac_user = db_session.query(User).filter(User.email == "testfaculty@klaso.edu").first()
    res_slot = client.post(
        "/api/admin/slots",
        json={
            "slot": "A",
            "subject_id": s1["id"],
            "faculty_id": fac_user.id,
            "start_time": "09:00 AM",
            "end_time": "10:00 AM",
            "semester": "5th Semester",
            "section": "Section A",
        },
        headers=admin_hdr,
    )
    assert res_slot.status_code == 200, res_slot.text

    # Faculty uploads material to assigned subject s1
    up1 = client.post(
        "/api/faculty/notes",
        data={"title": "Sorting Notes", "description": "Merge sort", "subject_id": str(s1["id"]), "link_url": "https://example.com/sort"},
        headers=fac_hdr,
    )
    assert up1.status_code == 200, up1.text

    # Faculty cannot upload to unassigned subject s2
    up2 = client.post(
        "/api/faculty/notes",
        data={"title": "TCP Notes", "description": "Forbidden", "subject_id": str(s2["id"])},
        headers=fac_hdr,
    )
    assert up2.status_code == 403

    # Subject dropdown endpoint returns enrolled subjects with material_count for student and taught subjects for faculty
    stu_subjs = client.get("/api/materials/subjects", headers=stu_hdr)
    assert stu_subjs.status_code == 200
    assert len(stu_subjs.json()) == 1
    assert stu_subjs.json()[0]["subject_code"] == "CS101"
    assert stu_subjs.json()[0]["material_count"] == 1

    fac_subjs = client.get("/api/materials/subjects", headers=fac_hdr)
    assert fac_subjs.status_code == 200
    assert len(fac_subjs.json()) == 1
    assert fac_subjs.json()[0]["subject_id"] == s1["id"]

    # Student can access s1 materials filtered by subject_id
    mats_s1 = client.get(f"/api/materials?subject_id={s1['id']}", headers=stu_hdr)
    assert mats_s1.status_code == 200
    assert len(mats_s1.json()) == 1
    assert mats_s1.json()[0]["title"] == "Sorting Notes"
    assert mats_s1.json()[0]["link_url"] == "https://example.com/sort"

    # Student is NOT enrolled in s2 -> 403 Forbidden
    mats_s2 = client.get(f"/api/materials?subject_id={s2['id']}", headers=stu_hdr)
    assert mats_s2.status_code == 403

    sub_notes_s2 = client.get(f"/api/students/subjects/{s2['id']}/notes", headers=stu_hdr)
    assert sub_notes_s2.status_code == 403


def test_assessments_marks_and_student_results_flow(client, db_session):
    admin_tok = _login(client, "admin@klaso.edu", "adminpass", "admin")
    fac_tok = _login(client, "testfaculty@klaso.edu", "pass", "faculty")
    stu_tok = _login(client, "teststudent@klaso.edu", "pass", "student")

    admin_hdr = {"Authorization": f"Bearer {admin_tok}"}
    fac_hdr = {"Authorization": f"Bearer {fac_tok}"}
    stu_hdr = {"Authorization": f"Bearer {stu_tok}"}

    # Second student + second faculty via Admin roster
    stu2 = User(
        email="student2@klaso.edu",
        password_hash=get_password_hash("pass"),
        role="student",
        full_name="Student Two",
        reg_no="STU002",
        is_active=True,
    )
    db_session.add(stu2)
    db_session.commit()
    db_session.refresh(stu2)

    fac_user = db_session.query(User).filter(User.email == "testfaculty@klaso.edu").first()
    stu1 = db_session.query(User).filter(User.email == "teststudent@klaso.edu").first()

    subj = client.post("/api/admin/subjects", json={"code": "CS201", "name": "Operating Systems", "semester_number": 5}, headers=admin_hdr).json()
    client.post(
        "/api/admin/slots",
        json={
            "slot": "A",
            "subject_id": subj["id"],
            "faculty_id": fac_user.id,
            "start_time": "09:00 AM",
            "end_time": "10:00 AM",
            "semester": "5th Semester",
            "section": "Section A",
        },
        headers=admin_hdr,
    )

    # Create Assessment
    ass_resp = client.post(
        "/api/faculty/assessments",
        json={
            "name": "Internal 1",
            "subject_id": subj["id"],
            "assessment_type": "Internal",
            "max_marks": 50,
            "assessment_date": "2026-12-10",
        },
        headers=fac_hdr,
    )
    assert ass_resp.status_code == 200, ass_resp.text
    ass_id = ass_resp.json()["assessment"]["id"]

    # Roster shows enrolled students
    roster_resp = client.get(f"/api/faculty/assessments/{ass_id}/marks", headers=fac_hdr)
    assert roster_resp.status_code == 200
    assert len(roster_resp.json()["students"]) >= 2

    # Invalid marks > max_marks rejected
    bad_save = client.put(
        f"/api/faculty/assessments/{ass_id}/marks",
        json={"marks": [{"student_id": stu1.id, "marks_obtained": 55}]},
        headers=fac_hdr,
    )
    assert bad_save.status_code == 400

    # Valid marks saved
    good_save = client.put(
        f"/api/faculty/assessments/{ass_id}/marks",
        json={
            "marks": [
                {"student_id": stu1.id, "marks_obtained": 42, "remarks": "Good"},
                {"student_id": stu2.id, "marks_obtained": 30},
            ]
        },
        headers=fac_hdr,
    )
    assert good_save.status_code == 200

    # Edit marks later
    edit_save = client.put(
        f"/api/faculty/assessments/{ass_id}/marks",
        json={"marks": [{"student_id": stu1.id, "marks_obtained": 45, "remarks": "Updated"}]},
        headers=fac_hdr,
    )
    assert edit_save.status_code == 200

    # Student 1 sees ONLY their own updated mark (45/50 = 90.0%)
    res_stu1 = client.get(f"/api/students/results?subject_id={subj['id']}", headers=stu_hdr)
    assert res_stu1.status_code == 200
    body = res_stu1.json()
    assert len(body["results"]) == 1
    assert body["results"][0]["marks_obtained"] == 45.0
    assert body["results"][0]["percentage"] == 90.0
    assert body["summary"]["total_obtained"] == 45.0
    assert body["summary"]["total_max"] == 50.0
    assert body["summary"]["overall_percentage"] == 90.0


def test_ab_cd_slot_rotation_holidays_and_attendance_enforcement(client, db_session):
    admin_tok = _login(client, "admin@klaso.edu", "adminpass", "admin")
    fac_tok = _login(client, "testfaculty@klaso.edu", "pass", "faculty")
    stu_tok = _login(client, "teststudent@klaso.edu", "pass", "student")

    admin_hdr = {"Authorization": f"Bearer {admin_tok}"}
    fac_hdr = {"Authorization": f"Bearer {fac_tok}"}
    stu_hdr = {"Authorization": f"Bearer {stu_tok}"}

    fac_user = db_session.query(User).filter(User.email == "testfaculty@klaso.edu").first()
    stu_user = db_session.query(User).filter(User.email == "teststudent@klaso.edu").first()

    # Configure rotation start: 2026-12-07 (Monday) starting with AB + Holiday on 2026-12-08 (Tuesday)
    rot_put = client.put(
        "/api/admin/rotation-config",
        json={"rotation_start_date": "2026-12-07", "starting_group": "AB"},
        headers=admin_hdr,
    )
    assert rot_put.status_code == 200
    hol_post = client.post(
        "/api/admin/holidays",
        json={"date": "2026-12-08", "description": "Annual Day"},
        headers=admin_hdr,
    )
    assert hol_post.status_code == 200

    # Configure 4 slots: A, B, C, D
    slot_sessions = {}
    for idx, sl in enumerate(["A", "B", "C", "D"], start=1):
        subj = client.post(
            "/api/admin/subjects",
            json={"code": f"SL{idx}01", "name": f"Subject Slot {sl}", "semester_number": 5},
            headers=admin_hdr,
        ).json()
        sr = client.post(
            "/api/admin/slots",
            json={
                "slot": sl,
                "subject_id": subj["id"],
                "faculty_id": fac_user.id,
                "start_time": f"0{8+idx}:00 AM",
                "end_time": f"0{9+idx}:00 AM",
                "semester": "5th Semester",
                "section": "Section A",
            },
            headers=admin_hdr,
        ).json()
        slot_sessions[sl] = sr["id"]

    # Day 1 Mon 2026-12-07 -> Active slots A, B; Next instructional day skipping Tue holiday is Wed 2026-12-09 (C, D)
    sched_mon = client.get("/api/students/rotation-schedule?date=2026-12-07", headers=stu_hdr).json()
    assert sched_mon["today"]["active_slots"] == ["A", "B"]
    assert [c["slot"] for c in sched_mon["today"]["classes"]] == ["A", "B"]
    assert sched_mon["next_day"]["date"] == "2026-12-09"
    assert sched_mon["next_day"]["active_slots"] == ["C", "D"]

    # Tue 2026-12-08 Holiday -> inactive
    sched_hol = client.get("/api/students/rotation-schedule?date=2026-12-08", headers=stu_hdr).json()
    assert sched_hol["today"]["is_instructional"] is False
    assert sched_hol["today"]["active_slots"] == []
    assert sched_hol["today"]["classes"] == []

    # Sat 2026-12-12 Weekend -> inactive; Wed 2026-12-09 -> C/D; Thu -> A/B; Fri -> C/D; Mon 2026-12-14 -> A/B!
    sched_sat = client.get("/api/students/rotation-schedule?date=2026-12-12", headers=stu_hdr).json()
    assert sched_sat["today"]["is_instructional"] is False
    assert sched_sat["next_day"]["date"] == "2026-12-14"
    assert sched_sat["next_day"]["active_slots"] == ["A", "B"]

    # Attendance allowed for Slot A on Mon 2026-12-07 (AB day)
    ok_att = client.post(
        "/api/faculty/attendance",
        json={"class_session_id": slot_sessions["A"], "date": "2026-12-07", "records": [{"student_id": stu_user.id, "status": "present"}]},
        headers=fac_hdr,
    )
    assert ok_att.status_code == 200, ok_att.text

    # Attendance REJECTED for Slot C on Mon 2026-12-07 (AB day)
    bad_slot_att = client.post(
        "/api/faculty/attendance",
        json={"class_session_id": slot_sessions["C"], "date": "2026-12-07", "records": [{"student_id": stu_user.id, "status": "present"}]},
        headers=fac_hdr,
    )
    assert bad_slot_att.status_code == 400

    # Attendance REJECTED on Holiday 2026-12-08
    bad_hol_att = client.post(
        "/api/faculty/attendance",
        json={"class_session_id": slot_sessions["A"], "date": "2026-12-08", "records": [{"student_id": stu_user.id, "status": "present"}]},
        headers=fac_hdr,
    )
    assert bad_hol_att.status_code == 400
