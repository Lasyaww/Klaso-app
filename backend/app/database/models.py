from sqlalchemy import Column, Integer, Float, String, Boolean, DateTime, ForeignKey, Text, UniqueConstraint
from sqlalchemy.orm import relationship
from datetime import datetime
from app.database.connection import Base

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True, nullable=False)
    password_hash = Column(String, nullable=False)
    role = Column(String, nullable=False) # 'student', 'faculty', 'admin'
    full_name = Column(String, nullable=False)
    reg_no = Column(String, unique=True, index=True, nullable=True) # Reg No for student / Faculty ID for faculty
    phone = Column(String, nullable=True)
    department = Column(String, nullable=True)
    year = Column(String, nullable=True)
    section = Column(String, nullable=True)
    designation = Column(String, nullable=True)
    profile_pic = Column(String, nullable=True)
    profile_picture_update_used = Column(Boolean, default=False)
    must_change_password = Column(Boolean, default=False)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    # Relationships
    attendances = relationship("Attendance", back_populates="student", foreign_keys="[Attendance.student_id]")
    enrollments = relationship("StudentEnrollment", back_populates="student")
    notes_created = relationship("Note", back_populates="faculty")
    quizzes_created = relationship("Quiz", back_populates="creator")
    quiz_attempts = relationship("QuizAttempt", back_populates="student")
    notifications = relationship("Notification", back_populates="user")
    ai_conversations = relationship("AIConversation", back_populates="student")

class ApprovedRoster(Base):
    """Admin-managed pre-authorized roster of students & faculty eligible for account signup"""
    __tablename__ = "approved_roster"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True, nullable=False)
    reg_no = Column(String, unique=True, index=True, nullable=False)
    full_name = Column(String, nullable=False)
    role = Column(String, nullable=False) # 'student' or 'faculty'
    department = Column(String, nullable=False, default="Computer Science")
    year = Column(String, nullable=True)
    section = Column(String, nullable=True)
    designation = Column(String, nullable=True)
    is_registered = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)

class AuthorizedDomain(Base):
    __tablename__ = "authorized_domains"

    id = Column(Integer, primary_key=True, index=True)
    domain = Column(String, unique=True, index=True, nullable=False)
    is_active = Column(Boolean, default=True)

class Building(Base):
    __tablename__ = "buildings"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    block = Column(String, nullable=False)
    floor = Column(String, nullable=True)

    classrooms = relationship("Classroom", back_populates="building")

class Classroom(Base):
    __tablename__ = "classrooms"

    id = Column(Integer, primary_key=True, index=True)
    room_number = Column(String, nullable=False)
    building_id = Column(Integer, ForeignKey("buildings.id"), nullable=False)
    floor = Column(String, nullable=True)
    capacity = Column(Integer, default=60)

    building = relationship("Building", back_populates="classrooms")
    class_sessions = relationship("ClassSession", back_populates="classroom")

class Subject(Base):
    __tablename__ = "subjects"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String, unique=True, index=True, nullable=False) # CS301
    name = Column(String, nullable=False) # Data Structures
    department = Column(String, nullable=False)
    semester_number = Column(Integer, default=5, nullable=False) # 1 to 8
    credits = Column(Integer, default=4)
    description = Column(Text, nullable=True)
    syllabus_text = Column(Text, nullable=True)

    class_sessions = relationship("ClassSession", back_populates="subject")
    notes = relationship("Note", back_populates="subject")
    recordings = relationship("LectureRecording", back_populates="subject")
    quizzes = relationship("Quiz", back_populates="subject")

class ClassSession(Base):
    __tablename__ = "class_sessions"

    id = Column(Integer, primary_key=True, index=True)
    subject_id = Column(Integer, ForeignKey("subjects.id"), nullable=False)
    faculty_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    classroom_id = Column(Integer, ForeignKey("classrooms.id"), nullable=False)
    day_of_week = Column(String, nullable=False)
    slot = Column(String, nullable=True, index=True)  # 'A', 'B', 'C', or 'D'
    start_time = Column(String, nullable=False)
    end_time = Column(String, nullable=False)
    semester = Column(String, nullable=False)
    section = Column(String, nullable=False)

    subject = relationship("Subject", back_populates="class_sessions")
    faculty = relationship("User", foreign_keys="[ClassSession.faculty_id]")
    classroom = relationship("Classroom", back_populates="class_sessions")
    enrollments = relationship("StudentEnrollment", back_populates="class_session")
    attendances = relationship("Attendance", back_populates="class_session")

class StudentEnrollment(Base):
    __tablename__ = "student_enrollments"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    class_session_id = Column(Integer, ForeignKey("class_sessions.id"), nullable=False)

    student = relationship("User", back_populates="enrollments")
    class_session = relationship("ClassSession", back_populates="enrollments")

class Attendance(Base):
    __tablename__ = "attendances"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    class_session_id = Column(Integer, ForeignKey("class_sessions.id"), nullable=False)
    date = Column(String, nullable=False)
    status = Column(String, nullable=False) # 'present', 'absent', 'late'
    marked_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    student = relationship("User", back_populates="attendances", foreign_keys="[Attendance.student_id]")
    class_session = relationship("ClassSession", back_populates="attendances")

class Note(Base):
    __tablename__ = "notes"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, nullable=False)
    description = Column(Text, nullable=True)
    file_url = Column(String, nullable=True)
    link_url = Column(String, nullable=True)
    content_text = Column(Text, nullable=True)
    unit_number = Column(Integer, default=1) # Unit 1, Unit 2, etc.
    subject_id = Column(Integer, ForeignKey("subjects.id"), nullable=False)
    class_session_id = Column(Integer, ForeignKey("class_sessions.id"), nullable=True)
    faculty_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    subject = relationship("Subject", back_populates="notes")
    faculty = relationship("User", back_populates="notes_created")

class LectureRecording(Base):
    __tablename__ = "lecture_recordings"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, nullable=False)
    recording_url = Column(String, nullable=False)
    duration_minutes = Column(Integer, default=45)
    subject_id = Column(Integer, ForeignKey("subjects.id"), nullable=False)
    class_session_id = Column(Integer, ForeignKey("class_sessions.id"), nullable=True)
    faculty_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    subject = relationship("Subject", back_populates="recordings")

class Quiz(Base):
    __tablename__ = "quizzes"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, nullable=False)
    subject_id = Column(Integer, ForeignKey("subjects.id"), nullable=False)
    class_session_id = Column(Integer, ForeignKey("class_sessions.id"), nullable=True)
    created_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    difficulty = Column(String, default="Medium")
    questions_json = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    subject = relationship("Subject", back_populates="quizzes")
    creator = relationship("User", back_populates="quizzes_created")
    attempts = relationship("QuizAttempt", back_populates="quiz")

class QuizAttempt(Base):
    __tablename__ = "quiz_attempts"

    id = Column(Integer, primary_key=True, index=True)
    quiz_id = Column(Integer, ForeignKey("quizzes.id"), nullable=False)
    student_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    score = Column(Integer, nullable=False)
    total_questions = Column(Integer, nullable=False)
    attempted_at = Column(DateTime, default=datetime.utcnow)

    quiz = relationship("Quiz", back_populates="attempts")
    student = relationship("User", back_populates="quiz_attempts")

class AIConversation(Base):
    __tablename__ = "ai_conversations"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    subject_id = Column(Integer, ForeignKey("subjects.id"), nullable=True)
    title = Column(String, default="Academic Discussion")
    created_at = Column(DateTime, default=datetime.utcnow)

    student = relationship("User", back_populates="ai_conversations")
    messages = relationship("AIMessage", back_populates="conversation")

class AIMessage(Base):
    __tablename__ = "ai_messages"

    id = Column(Integer, primary_key=True, index=True)
    conversation_id = Column(Integer, ForeignKey("ai_conversations.id"), nullable=False)
    sender = Column(String, nullable=False)
    content = Column(Text, nullable=False)
    is_missed_class_context = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    conversation = relationship("AIConversation", back_populates="messages")

class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    title = Column(String, nullable=False)
    message = Column(Text, nullable=False)
    type = Column(String, default="info")
    is_read = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="notifications")

class TopicProgress(Base):
    __tablename__ = "topic_progress"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    subject_name = Column(String, nullable=False)
    topic_name = Column(String, nullable=False)
    weakness_score = Column(Integer, default=0) # 0 (Strong) to 100 (Weak)
    questions_asked = Column(Integer, default=0)
    quiz_attempts = Column(Integer, default=0)
    correct_answers = Column(Integer, default=0)
    incorrect_answers = Column(Integer, default=0)
    last_studied = Column(DateTime, default=datetime.utcnow)

    student = relationship("User")

class MissedClassRecord(Base):
    __tablename__ = "missed_class_records"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    attendance_id = Column(Integer, ForeignKey("attendances.id"), unique=True, nullable=False, index=True)
    class_session_id = Column(Integer, ForeignKey("class_sessions.id"), nullable=False)
    subject_id = Column(Integer, ForeignKey("subjects.id"), nullable=False)
    faculty_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    subject_name = Column(String, nullable=False)
    subject_code = Column(String, nullable=False)
    faculty_name = Column(String, nullable=False)
    lecture_topic = Column(String, nullable=True)
    lecture_date = Column(String, nullable=False)
    lecture_time = Column(String, nullable=False)
    attendance_status = Column(String, default="Absent")

    # Catch-up Progress Tracking (4 tasks)
    read_notes_completed = Column(Boolean, default=False)
    review_summary_completed = Column(Boolean, default=False)
    review_topics_completed = Column(Boolean, default=False)
    practice_quiz_completed = Column(Boolean, default=False)
    quiz_score = Column(Integer, nullable=True)
    quiz_total = Column(Integer, default=5)
    completion_percentage = Column(Integer, default=0)

    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    student = relationship("User", foreign_keys="[MissedClassRecord.student_id]")
    faculty = relationship("User", foreign_keys="[MissedClassRecord.faculty_id]")
    attendance = relationship("Attendance")
    class_session = relationship("ClassSession")
    subject = relationship("Subject")

class LectureAIContent(Base):
    """Stores AI-generated lecture summaries, key topics and practice quizzes tied to specific notes or lecture sessions."""
    __tablename__ = "lecture_ai_content"

    id = Column(Integer, primary_key=True, index=True)
    class_session_id = Column(Integer, ForeignKey("class_sessions.id"), nullable=True, index=True)
    subject_id = Column(Integer, ForeignKey("subjects.id"), nullable=False, index=True)
    note_id = Column(Integer, ForeignKey("notes.id"), nullable=True, index=True)
    lecture_topic = Column(String, nullable=True)
    source_filename = Column(String, nullable=True)
    document_version = Column(String, nullable=True) # e.g. file hash or updated timestamp
    lecture_summary = Column(Text, nullable=False)
    key_topics_json = Column(Text, nullable=False) # JSON list of topics
    quiz_json = Column(Text, nullable=False) # JSON 5 MCQs
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    note = relationship("Note")
    subject = relationship("Subject")
    class_session = relationship("ClassSession")


class Assessment(Base):
    """Faculty-created academic assessment (Internal, Quiz, Assignment, Exam) for a subject."""
    __tablename__ = "assessments"

    id = Column(Integer, primary_key=True, index=True)
    subject_id = Column(Integer, ForeignKey("subjects.id"), nullable=False, index=True)
    faculty_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    name = Column(String, nullable=False)
    assessment_type = Column(String, nullable=False, default="Internal")
    max_marks = Column(Float, nullable=False)
    assessment_date = Column(String, nullable=False)
    description = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    subject = relationship("Subject")
    faculty = relationship("User")
    marks = relationship("AssessmentMark", back_populates="assessment", cascade="all, delete-orphan")


class AssessmentMark(Base):
    """Student marks obtained for a specific assessment."""
    __tablename__ = "assessment_marks"
    __table_args__ = (UniqueConstraint("assessment_id", "student_id", name="uq_assessment_student"),)

    id = Column(Integer, primary_key=True, index=True)
    assessment_id = Column(Integer, ForeignKey("assessments.id", ondelete="CASCADE"), nullable=False, index=True)
    student_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    marks_obtained = Column(Float, nullable=False)
    remarks = Column(String, nullable=True)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    assessment = relationship("Assessment", back_populates="marks")
    student = relationship("User")


class RotationConfig(Base):
    """Stores the starting reference date and initial slot group (AB or CD) for alternating rotation."""
    __tablename__ = "rotation_config"

    id = Column(Integer, primary_key=True, index=True)
    rotation_start_date = Column(String, nullable=False)  # YYYY-MM-DD
    starting_group = Column(String, nullable=False, default="AB")  # 'AB' or 'CD'
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class Holiday(Base):
    """Admin-configured non-instructional holidays skipped without advancing the A/B <-> C/D rotation."""
    __tablename__ = "holidays"

    id = Column(Integer, primary_key=True, index=True)
    date = Column(String, unique=True, nullable=False, index=True)  # YYYY-MM-DD
    description = Column(String, nullable=False, default="Campus Holiday")
    created_at = Column(DateTime, default=datetime.utcnow)


class UserInviteLog(Base):
    """Tracks bulk/single account invite email delivery status without storing plain passwords."""
    __tablename__ = "user_invite_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    email = Column(String, nullable=False, index=True)
    full_name = Column(String, nullable=False)
    role = Column(String, nullable=False)
    status = Column(String, nullable=False, default="queued")  # 'queued', 'emailed', 'failed'
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    user = relationship("User")


class PasswordResetToken(Base):
    """Stores hashed single-use password reset tokens expiring in 30 minutes."""
    __tablename__ = "password_reset_tokens"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    token_hash = Column(String, unique=True, nullable=False, index=True)
    expires_at = Column(DateTime, nullable=False)
    used = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User")

