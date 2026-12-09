from fastapi import APIRouter, Depends, HTTPException, File, UploadFile, Form
import io
try:
    import PyPDF2
except ImportError:
    PyPDF2 = None
from sqlalchemy.orm import Session
from typing import Optional, Dict, Any
from datetime import datetime

from app.database.connection import get_db
from app.database.models import (
    User, Subject, Note, AIConversation, AIMessage, Attendance, ClassSession, TopicProgress,
    MissedClassRecord, LectureAIContent
)
from app.schemas.schemas import (
    AIChatRequest, AISummarizeRequest, AIQuizGenerateRequest, AIQuizResultRequest,
    AIQuickRevisionRequest, MissedClassRequest, RecoveryProgressUpdateRequest
)
from app.auth.security import get_current_user
from app.services.ai_service import (
    generate_ai_chat_response, summarize_notes_ai, generate_ai_quiz, ACADEMIC_REFUSAL_RESPONSE,
    generate_quick_revision_cards, generate_recovery_material_from_notes
)
import json
import os

router = APIRouter(prefix="/api/ai", tags=["AI Study Buddy"])

@router.post("/chat")
def ai_chat(
    message: str = Form(...),
    subject_id: Optional[int] = Form(None),
    missed_class_id: Optional[int] = Form(None),
    conversation_id: Optional[int] = Form(None),
    is_missed_class_context: Optional[bool] = Form(False),
    file: UploadFile = File(None),
    image: UploadFile = File(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    student_id = current_user.id
    
    # Resolve or create conversation
    conv = None
    if conversation_id:
        conv = db.query(AIConversation).filter(
            AIConversation.id == conversation_id,
            AIConversation.student_id == student_id
        ).first()

    if not conv:
        # Check if there is an existing recent conversation for this student and subject
        if subject_id:
            conv = db.query(AIConversation).filter(
                AIConversation.student_id == student_id,
                AIConversation.subject_id == subject_id
            ).order_by(AIConversation.created_at.desc()).first()

    if not conv:
        # Build descriptive title
        subj_name = ""
        if subject_id:
            subj = db.query(Subject).filter(Subject.id == subject_id).first()
            if subj:
                subj_name = f" - {subj.name}"
        title_prefix = "Missed Class Recovery" if is_missed_class_context else "Study Session"
        conv = AIConversation(
            student_id=student_id,
            subject_id=subject_id,
            title=f"{title_prefix}{subj_name} ({datetime.now().strftime('%b %d')})"
        )
        db.add(conv)
        db.commit()
        db.refresh(conv)

    # Save user message
    user_msg = AIMessage(
        conversation_id=conv.id,
        sender="user",
        content=message,
        is_missed_class_context=is_missed_class_context
    )
    db.add(user_msg)
    db.commit()

    # Get subject & missed class context
    subject_context = None
    notes_context = None
    missed_class_context = None

    # Handle missed class context if requested
    if missed_class_id:
        missed = db.query(MissedClassRecord).filter(
            MissedClassRecord.id == missed_class_id,
            MissedClassRecord.student_id == student_id
        ).first()
        if missed:
            session = db.query(ClassSession).filter(ClassSession.id == missed.class_session_id).first()
            m_subj = db.query(Subject).filter(Subject.id == missed.subject_id).first()
            
            note_content = ""
            note = None
            if session:
                note = db.query(Note).filter(Note.class_session_id == session.id).first()
            if not note and m_subj:
                note = db.query(Note).filter(Note.subject_id == m_subj.id).order_by(Note.created_at.desc()).first()
            if note:
                note_content = extract_text_from_note(note) or note.content_text or ""

            missed_class_context = {
                "subject_name": m_subj.name if m_subj else (missed.subject_name or "Academic Subject"),
                "subject_code": m_subj.code if m_subj else (missed.subject_code or ""),
                "lecture_topic": missed.lecture_topic or "Class Notes",
                "session_date": missed.lecture_date or "",
                "lecture_notes": note_content[:2500] if note_content else ""
            }
            if not subject_context and m_subj:
                subject_context = f"{m_subj.code}: {m_subj.name}"
            if not notes_context and note_content:
                notes_context = f"Topic: {missed_class_context['lecture_topic']}\n{note_content[:2000]}"

    if subject_id and not subject_context:
        subj = db.query(Subject).filter(Subject.id == subject_id).first()
        if subj:
            subject_context = f"{subj.code}: {subj.name}"
            note = db.query(Note).filter(Note.subject_id == subj.id).order_by(Note.created_at.desc()).first()
            if note and not notes_context:
                notes_context = f"Title: {note.title}\n{note.content_text}"

    # Extract text from uploaded file if present
    uploaded_text = None
    if file:
        if file.filename.endswith(".pdf") and PyPDF2:
            try:
                pdf_reader = PyPDF2.PdfReader(file.file)
                uploaded_text = ""
                for page in pdf_reader.pages:
                    text = page.extract_text()
                    if text:
                        uploaded_text += text + "\n"
            except Exception as e:
                print(f"Error parsing PDF in chat: {e}")
        else:
            try:
                uploaded_text = file.file.read().decode('utf-8', errors='ignore')
            except Exception as e:
                print(f"Error parsing file in chat: {e}")
                
    # Extract image bytes if present
    uploaded_image_bytes = None
    uploaded_image_mime = None
    if image:
        try:
            uploaded_image_bytes = image.file.read()
            uploaded_image_mime = image.content_type
        except Exception as e:
            print(f"Error reading image in chat: {e}")

    # Generate response
    try:
        ai_reply_text = generate_ai_chat_response(
            message=message,
            subject_context=subject_context,
            notes_context=notes_context,
            missed_class_context=missed_class_context,
            uploaded_text=uploaded_text,
            uploaded_image_bytes=uploaded_image_bytes,
            uploaded_image_mime=uploaded_image_mime
        )
    except Exception as e:
        print(f"Error generating AI chat response: {e}")
        # Do not save incomplete or fabricated assistant response in DB
        raise HTTPException(
            status_code=503,
            detail="The AI assistant is temporarily unavailable. Please click Retry to try again."
        )

    # Save AI message
    ai_msg = AIMessage(
        conversation_id=conv.id,
        sender="ai",
        content=ai_reply_text,
        is_missed_class_context=is_missed_class_context
    )
    db.add(ai_msg)
    db.commit()
    db.refresh(ai_msg)

    return {
        "conversation_id": conv.id,
        "message_id": ai_msg.id,
        "reply": ai_reply_text,
        "created_at": ai_msg.created_at.isoformat() if ai_msg.created_at else None,
        "is_refusal": ai_reply_text == ACADEMIC_REFUSAL_RESPONSE
    }


@router.get("/conversations")
def get_conversations(
    subject_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Fetch student's conversations list."""
    query = db.query(AIConversation).filter(AIConversation.student_id == current_user.id)
    if subject_id:
        query = query.filter(AIConversation.subject_id == subject_id)
    convs = query.order_by(AIConversation.created_at.desc()).all()
    
    result = []
    for c in convs:
        last_msg = db.query(AIMessage).filter(AIMessage.conversation_id == c.id).order_by(AIMessage.created_at.desc()).first()
        result.append({
            "id": c.id,
            "title": c.title,
            "subject_id": c.subject_id,
            "subject_name": c.subject.name if c.subject else None,
            "last_message": last_msg.content[:80] if last_msg else "",
            "message_count": len(c.messages),
            "created_at": c.created_at.isoformat() if c.created_at else None
        })
    return result


@router.get("/conversations/{conversation_id}/messages")
def get_conversation_messages(
    conversation_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Fetch all messages for a specific conversation."""
    conv = db.query(AIConversation).filter(
        AIConversation.id == conversation_id,
        AIConversation.student_id == current_user.id
    ).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found.")
        
    msgs = db.query(AIMessage).filter(
        AIMessage.conversation_id == conversation_id
    ).order_by(AIMessage.created_at.asc()).all()
    
    return {
        "conversation_id": conv.id,
        "title": conv.title,
        "subject_id": conv.subject_id,
        "messages": [
            {
                "id": m.id,
                "sender": m.sender,
                "text": m.content,
                "created_at": m.created_at.isoformat() if m.created_at else None
            }
            for m in msgs
        ]
    }


@router.get("/chat/history")
def get_chat_history(
    subject_id: Optional[int] = None,
    conversation_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Fetch most recent conversation and messages for the student."""
    conv = None
    if conversation_id:
        conv = db.query(AIConversation).filter(
            AIConversation.id == conversation_id,
            AIConversation.student_id == current_user.id
        ).first()
    elif subject_id:
        conv = db.query(AIConversation).filter(
            AIConversation.student_id == current_user.id,
            AIConversation.subject_id == subject_id
        ).order_by(AIConversation.created_at.desc()).first()
    else:
        conv = db.query(AIConversation).filter(
            AIConversation.student_id == current_user.id
        ).order_by(AIConversation.created_at.desc()).first()

    if not conv:
        return {"conversation_id": None, "messages": []}

    msgs = db.query(AIMessage).filter(
        AIMessage.conversation_id == conv.id
    ).order_by(AIMessage.created_at.asc()).all()

    return {
        "conversation_id": conv.id,
        "title": conv.title,
        "subject_id": conv.subject_id,
        "messages": [
            {
                "id": m.id,
                "sender": m.sender,
                "text": m.content,
                "created_at": m.created_at.isoformat() if m.created_at else None
            }
            for m in msgs
        ]
    }


@router.post("/summarize")
def summarize_notes(
    file: UploadFile = File(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    note_title = "Class Notes"
    content_text = ""
    subject_name = "Computer Science"

    if file:
        note_title = file.filename
        if file.filename.endswith(".pdf") and PyPDF2:
            try:
                pdf_reader = PyPDF2.PdfReader(file.file)
                for page in pdf_reader.pages:
                    text = page.extract_text()
                    if text:
                        content_text += text + "\n"
            except Exception as e:
                print(f"Error parsing PDF: {e}")
        else:
            content_text = file.file.read().decode('utf-8', errors='ignore')

    summary_data = summarize_notes_ai(
        note_title=note_title,
        content_text=content_text,
        subject_name=subject_name
    )

    return summary_data


@router.post("/generate-quiz")
def generate_quiz_endpoint(
    req: AIQuizGenerateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    subj = db.query(Subject).filter(Subject.id == req.subject_id).first()
    subject_name = subj.name if subj else "Computer Science"

    quiz_data = generate_ai_quiz(
        subject_name=subject_name,
        topic=req.topic or "Key Lecture Concepts",
        difficulty=req.difficulty,
        num_questions=req.num_questions
    )

    return quiz_data


def extract_text_from_note(note: Note) -> str:
    """Extracts text from uploaded PDF or note text content."""
    backend_dir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    if note.file_url:
        filename = os.path.basename(note.file_url)
        local_path = os.path.join(backend_dir, "uploads", filename)
        if os.path.exists(local_path) and filename.endswith(".pdf") and PyPDF2:
            try:
                reader = PyPDF2.PdfReader(local_path)
                extracted = ""
                for page in reader.pages:
                    txt = page.extract_text()
                    if txt:
                        extracted += txt + "\n"
                if extracted.strip():
                    return extracted.strip()
            except Exception as e:
                print(f"Error reading local PDF {local_path}: {e}")
    # Fallback to note content_text or description
    return (note.content_text or note.description or note.title or "").strip()


@router.get("/recovery/{missed_class_id}")
def get_missed_class_recovery(
    missed_class_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # Lookup by MissedClassRecord.id or MissedClassRecord.attendance_id
    missed_rec = db.query(MissedClassRecord).filter(
        (MissedClassRecord.id == missed_class_id) | (MissedClassRecord.attendance_id == missed_class_id)
    ).first()

    if not missed_rec:
        # Check if there is an Attendance record with status 'absent'
        att = db.query(Attendance).filter(Attendance.id == missed_class_id).first()
        if att and att.status.lower() == "absent" and att.class_session:
            session = att.class_session
            subj = session.subject
            fac = session.faculty
            missed_rec = MissedClassRecord(
                student_id=att.student_id,
                attendance_id=att.id,
                class_session_id=session.id,
                subject_id=session.subject_id,
                faculty_id=session.faculty_id,
                subject_name=subj.name if subj else "Subject",
                subject_code=subj.code if subj else "SUBJ",
                faculty_name=fac.full_name if fac else "Faculty",
                lecture_topic=f"Lecture on {subj.name if subj else 'Subject'}",
                lecture_date=att.date,
                lecture_time=f"{session.start_time} – {session.end_time}",
                attendance_status="Absent",
                completion_percentage=0
            )
            db.add(missed_rec)
            db.commit()
            db.refresh(missed_rec)

    if not missed_rec:
        raise HTTPException(status_code=404, detail="Missed class recovery record not found.")

    # Authorization check
    if current_user.role == "student" and missed_rec.student_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to access this missed class recovery.")

    # Find notes associated with this session or subject
    note = db.query(Note).filter(Note.class_session_id == missed_rec.class_session_id).order_by(Note.created_at.desc()).first()
    if not note:
        note = db.query(Note).filter(Note.subject_id == missed_rec.subject_id).order_by(Note.created_at.desc()).first()

    has_materials = note is not None
    note_data = None
    ai_summary = None
    key_topics = []
    practice_quiz = []
    error_msg = None

    if note:
        note_data = {
            "id": note.id,
            "title": note.title,
            "description": note.description,
            "file_url": note.file_url,
            "created_at": note.created_at.strftime("%Y-%m-%d") if note.created_at else None,
            "faculty_name": note.faculty.full_name if note.faculty else missed_rec.faculty_name
        }

        # Check cached AI content in LectureAIContent
        cached_ai = db.query(LectureAIContent).filter(
            (LectureAIContent.note_id == note.id) | 
            ((LectureAIContent.class_session_id == missed_rec.class_session_id) & (LectureAIContent.subject_id == missed_rec.subject_id))
        ).order_by(LectureAIContent.updated_at.desc()).first()

        if cached_ai:
            ai_summary = cached_ai.lecture_summary
            try:
                key_topics = json.loads(cached_ai.key_topics_json)
            except Exception:
                key_topics = []
            try:
                practice_quiz = json.loads(cached_ai.quiz_json)
            except Exception:
                practice_quiz = []
        else:
            # Extract text from note / PDF and generate with Groq
            doc_text = extract_text_from_note(note)
            if doc_text:
                try:
                    generated = generate_recovery_material_from_notes(
                        pdf_text=doc_text,
                        subject_name=missed_rec.subject_name,
                        lecture_topic=note.title or missed_rec.lecture_topic or "Core Concepts"
                    )
                    ai_summary = generated["lecture_summary"]
                    key_topics = generated["key_topics"]
                    practice_quiz = generated["practice_quiz"]

                    # Cache into LectureAIContent
                    new_cached = LectureAIContent(
                        class_session_id=missed_rec.class_session_id,
                        subject_id=missed_rec.subject_id,
                        note_id=note.id,
                        lecture_topic=note.title,
                        source_filename=os.path.basename(note.file_url) if note.file_url else "note.txt",
                        lecture_summary=ai_summary,
                        key_topics_json=json.dumps(key_topics),
                        quiz_json=json.dumps(practice_quiz)
                    )
                    db.add(new_cached)
                    db.commit()
                except Exception as e:
                    print(f"Error calling Groq for recovery material: {e}")
                    error_msg = "The AI service is temporarily unavailable. Please retry in a few moments."
            else:
                has_materials = False

    # Backwards compatible alias for old quiz key if needed
    recap_text = ai_summary or "Please review the attached lecture notes to catch up on what you missed."

    return {
        "missed_class": {
            "id": missed_rec.id,
            "missed_class_id": missed_rec.id,
            "attendance_id": missed_rec.attendance_id,
            "subject_name": missed_rec.subject_name,
            "subject_code": missed_rec.subject_code,
            "faculty_name": missed_rec.faculty_name,
            "lecture_topic": missed_rec.lecture_topic,
            "date": missed_rec.lecture_date,
            "time": missed_rec.lecture_time,
            "status": missed_rec.attendance_status
        },
        "class_notes": note_data,
        "notes": [note_data] if note_data else [],
        "ai_recap": recap_text,
        "ai_summary": ai_summary,
        "key_topics": key_topics,
        "practice_quiz": practice_quiz,
        "quiz": {"questions": practice_quiz} if practice_quiz else None,
        "progress": {
            "read_notes_completed": missed_rec.read_notes_completed,
            "review_summary_completed": missed_rec.review_summary_completed,
            "review_topics_completed": missed_rec.review_topics_completed,
            "practice_quiz_completed": missed_rec.practice_quiz_completed,
            "quiz_score": missed_rec.quiz_score,
            "quiz_total": missed_rec.quiz_total,
            "completion_percentage": missed_rec.completion_percentage
        },
        "has_materials": has_materials,
        "error": error_msg
    }


@router.put("/recovery/{missed_class_id}/progress")
def update_missed_class_progress(
    missed_class_id: int,
    req: RecoveryProgressUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    missed_rec = db.query(MissedClassRecord).filter(
        (MissedClassRecord.id == missed_class_id) | (MissedClassRecord.attendance_id == missed_class_id)
    ).first()

    if not missed_rec:
        raise HTTPException(status_code=404, detail="Missed class recovery record not found.")

    if current_user.role == "student" and missed_rec.student_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to update this progress.")

    if req.read_notes_completed is not None:
        missed_rec.read_notes_completed = req.read_notes_completed
    if req.review_summary_completed is not None:
        missed_rec.review_summary_completed = req.review_summary_completed
    if req.review_topics_completed is not None:
        missed_rec.review_topics_completed = req.review_topics_completed
    if req.practice_quiz_completed is not None:
        missed_rec.practice_quiz_completed = req.practice_quiz_completed
    if req.quiz_score is not None:
        missed_rec.quiz_score = req.quiz_score
        missed_rec.practice_quiz_completed = True

    # 4 distinct catch-up tasks, each 25%
    tasks = [
        missed_rec.read_notes_completed,
        missed_rec.review_summary_completed,
        missed_rec.review_topics_completed,
        missed_rec.practice_quiz_completed
    ]
    completed_count = sum(1 for t in tasks if t)
    missed_rec.completion_percentage = completed_count * 25

    db.commit()
    db.refresh(missed_rec)

    return {
        "id": missed_rec.id,
        "completion_percentage": missed_rec.completion_percentage,
        "read_notes_completed": missed_rec.read_notes_completed,
        "review_summary_completed": missed_rec.review_summary_completed,
        "review_topics_completed": missed_rec.review_topics_completed,
        "practice_quiz_completed": missed_rec.practice_quiz_completed,
        "quiz_score": missed_rec.quiz_score,
        "quiz_total": missed_rec.quiz_total
    }


@router.post("/missed-class")
def get_missed_class_ai_help(
    payload: MissedClassRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return get_missed_class_recovery(payload.attendance_id, db, current_user)

@router.post("/quiz-result")
def submit_ai_quiz_result(
    req: AIQuizResultRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    student_id = current_user.id
    
    tp = db.query(TopicProgress).filter(
        TopicProgress.student_id == student_id,
        TopicProgress.subject_name == req.subject_name,
        TopicProgress.topic_name == req.topic
    ).first()
    
    if not tp:
        tp = TopicProgress(
            student_id=student_id,
            subject_name=req.subject_name,
            topic_name=req.topic,
            weakness_score=0
        )
        db.add(tp)
        
    tp.quiz_attempts += 1
    tp.correct_answers += (req.total_questions - req.incorrect_answers)
    tp.incorrect_answers += req.incorrect_answers
    tp.last_studied = datetime.utcnow()
    
    # Calculate weakness score logic:
    # Base starts at current score
    # Wrong answer adds 20, correct answer subtracts 15
    score_change = (req.incorrect_answers * 20) - ((req.total_questions - req.incorrect_answers) * 15)
    
    new_score = tp.weakness_score + score_change
    new_score = max(0, min(100, new_score)) # Clamp between 0 and 100
    tp.weakness_score = new_score
    
    db.commit()
    return {"status": "success", "new_weakness_score": tp.weakness_score}


@router.get("/pulse")
def get_learning_pulse(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    student_id = current_user.id
    
    progress = db.query(TopicProgress).filter(TopicProgress.student_id == student_id).all()
    
    # Aggregate subject progress
    subject_stats = {}
    for p in progress:
        if p.subject_name not in subject_stats:
            subject_stats[p.subject_name] = {"total": 0, "weakness": 0, "count": 0}
        subject_stats[p.subject_name]["weakness"] += p.weakness_score
        subject_stats[p.subject_name]["count"] += 1
        
    subjects_res = []
    for subj_name, stats in subject_stats.items():
        avg_weakness = stats["weakness"] / stats["count"]
        # Progress is inverse of weakness
        prog_percent = 100 - int(avg_weakness)
        subjects_res.append({
            "subject_name": subj_name,
            "progress_percentage": prog_percent
        })
        
    # Get top 3 weak topics
    weak_topics = []
    for p in sorted(progress, key=lambda x: x.weakness_score, reverse=True)[:3]:
        if p.weakness_score <= 25:
            status = "🟢 Strong"
        elif p.weakness_score <= 50:
            status = "🟡 Improving"
        elif p.weakness_score <= 75:
            status = "🟠 Needs Practice"
        else:
            status = "🔴 Needs Attention"
            
        weak_topics.append({
            "subject_name": p.subject_name,
            "topic_name": p.topic_name,
            "weakness_score": p.weakness_score,
            "status": status
        })
        
    return {
        "subjects": subjects_res,
        "topics_to_review": weak_topics
    }

@router.post("/quick-revision")
def generate_quick_revision(
    req: AIQuickRevisionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    student_id = current_user.id
    
    # Identify topics based on mode
    num_topics = 5
    if req.mode == "2-min":
        num_topics = 2
    elif req.mode == "10-min":
        num_topics = 8
        
    # Get top weak topics, or recent topics if not enough weak ones
    progress = db.query(TopicProgress).filter(
        TopicProgress.student_id == student_id
    ).order_by(TopicProgress.weakness_score.desc(), TopicProgress.last_studied.desc()).limit(num_topics).all()
    
    topics = [f"{p.subject_name} - {p.topic_name}" for p in progress]
    
    if not topics:
        topics = ["General Computer Science Concepts"]
        
    cards = generate_quick_revision_cards(topics)
    return {"cards": cards, "topics": [p.topic_name for p in progress]}
