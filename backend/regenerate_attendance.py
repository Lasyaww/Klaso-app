"""
Regenerate ONLY attendance records (and synced missed_class_records) in backend/klaso.db
without touching users, students, faculty, subjects, classrooms, class_sessions,
enrollments, notes, quizzes, or AI conversation history.

Rules:
- Weekdays only (Monday-Friday), spanning the last 8 weeks (56 calendar days / 40 weekdays).
- Each enrolled (student, class_session) receives one record per matching weekday
  when that class session runs (e.g. every Monday for a Monday session -> 8 lectures
  per subject over 8 weeks).
- Fixed random seed (20261210) so results are identical across runs.
- Varied realistic attendance levels per student:
  most around 80-95%, a few around 70-75%, and one or two below 70%.
"""

import os
import random
import sys
from datetime import datetime, timedelta

BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from app.database.connection import SessionLocal
from app.database.models import (
    Attendance,
    ClassSession,
    MissedClassRecord,
    Note,
    Notification,
    StudentEnrollment,
    Subject,
    User,
)
from app.services.attendance_utils import summarize_attendance_logs

# Realistic target rates assigned deterministically per existing student email:
# Most 80-95% (6 students), a few 70-75% (2 students), and 2 below 70%.
STUDENT_TARGET_RATES = {
    "lasya@klaso.edu": 0.73,     # 70-75% band
    "rahul@klaso.edu": 0.88,     # 80-95% band
    "lucy@klaso.edu": 0.92,      # 80-95% band
    "punith@klaso.edu": 0.85,    # 80-95% band
    "lasii@edu.com": 0.90,       # 80-95% band
    "lasii@klaso.com": 0.73,     # 70-75% band
    "angela@klaso.edu": 0.83,    # 80-95% band
    "thrisha@klaso.edu": 0.94,   # 80-95% band
    "sneha@klaso.edu": 0.62,     # <70% band
    "borish@klaso.edu": 0.66,    # <70% band
}


def regenerate_attendance(fixed_seed: int = 20261210):
    rng = random.Random(fixed_seed)
    db = SessionLocal()

    try:
        # Build exact last 8 weeks of weekdays (Monday=0 .. Friday=4), up to today
        today = datetime.now().date()
        start_date = today - timedelta(days=55)
        weekdays = []
        cursor = start_date
        while cursor <= today:
            if cursor.weekday() < 5:  # Weekdays only
                weekdays.append(cursor)
            cursor += timedelta(days=1)

        students = db.query(User).filter(User.role == "student").order_by(User.id).all()
        sessions = {s.id: s for s in db.query(ClassSession).all()}
        subjects = {subj.id: subj for subj in db.query(Subject).all()}
        faculty_map = {u.id: u.full_name for u in db.query(User).filter(User.role == "faculty").all()}

        # Pre-load latest lecture topic note per session/subject for MissedClassRecord titles
        notes = db.query(Note).order_by(Note.created_at.desc()).all()
        topic_by_session = {}
        topic_by_subject = {}
        for n in notes:
            if n.class_session_id and n.class_session_id not in topic_by_session:
                topic_by_session[n.class_session_id] = n.title
            if n.subject_id and n.subject_id not in topic_by_subject:
                topic_by_subject[n.subject_id] = n.title

        # Clear ONLY attendance records and linked missed_class_records (leave users/enrollments/AI untouched)
        db.query(MissedClassRecord).delete(synchronize_session=False)
        db.query(Attendance).delete(synchronize_session=False)
        db.flush()

        total_att_inserted = 0
        total_missed_inserted = 0

        for stu in students:
            enrollments = (
                db.query(StudentEnrollment)
                .filter(StudentEnrollment.student_id == stu.id)
                .order_by(StudentEnrollment.class_session_id)
                .all()
            )
            # Collect all scheduled (date, session) occurrences across the last 8 weeks
            occurrences = []
            for enr in enrollments:
                sess = sessions.get(enr.class_session_id)
                if not sess:
                    continue
                for dt in weekdays:
                    if dt.strftime("%A") == sess.day_of_week:
                        occurrences.append((dt.strftime("%Y-%m-%d"), sess))

            if not occurrences:
                continue

            occurrences.sort(key=lambda pair: (pair[0], pair[1].id))
            target_rate = STUDENT_TARGET_RATES.get(stu.email, 0.85)
            n_total = len(occurrences)
            n_present = max(0, min(n_total, round(target_rate * n_total)))

            # Build exact status list and shuffle deterministically with fixed seed
            statuses = ["present"] * n_present + ["absent"] * (n_total - n_present)
            rng.shuffle(statuses)

            for (date_str, sess), st_status in zip(occurrences, statuses):
                subj = subjects.get(sess.subject_id)
                att = Attendance(
                    student_id=stu.id,
                    class_session_id=sess.id,
                    date=date_str,
                    status=st_status,
                    marked_by=sess.faculty_id,
                )
                db.add(att)
                db.flush()
                total_att_inserted += 1

                if st_status == "absent":
                    fac_name = faculty_map.get(sess.faculty_id, "Faculty")
                    topic = (
                        topic_by_session.get(sess.id)
                        or topic_by_subject.get(sess.subject_id)
                        or f"Lecture on {subj.name if subj else 'Subject'}"
                    )
                    m_rec = MissedClassRecord(
                        student_id=stu.id,
                        attendance_id=att.id,
                        class_session_id=sess.id,
                        subject_id=sess.subject_id,
                        faculty_id=sess.faculty_id,
                        subject_name=subj.name if subj else "Subject",
                        subject_code=subj.code if subj else "SUBJ",
                        faculty_name=fac_name,
                        lecture_topic=topic,
                        lecture_date=date_str,
                        lecture_time=f"{sess.start_time} – {sess.end_time}",
                        attendance_status="Absent",
                        completion_percentage=0,
                    )
                    db.add(m_rec)
                    total_missed_inserted += 1

        db.commit()

        # Print exact summary calculated with shared attendance_utils
        print(f"Regenerated {total_att_inserted} weekday attendance records and {total_missed_inserted} missed-class records.")
        print(f"Date window: {weekdays[0]} to {weekdays[-1]} ({len(weekdays)} weekdays over 8 weeks).")
        print("\nStudent Attendance Breakdown (calculated from raw DB records):")
        for stu in students:
            logs = db.query(Attendance).filter(Attendance.student_id == stu.id).all()
            m = summarize_attendance_logs(logs)
            print(
                f"  ID {stu.id:2d} | {stu.full_name.strip():14s} | {stu.email:20s} | "
                f"{m['attended']:3d}/{m['total']:3d} = {m['percentage']:5.1f}% ({m['status']})"
            )
    finally:
        db.close()


if __name__ == "__main__":
    regenerate_attendance()
