import html
import io
import re
from datetime import datetime, timedelta

from app.database.models import PasswordResetToken, User, UserInviteLog
from app.routers import bulk_users_router


def _login(client, email: str, password: str, role: str) -> dict:
    res = client.post("/api/auth/login", json={"email": email, "password": password, "role": role})
    assert res.status_code == 200, res.text
    return res.json()


def test_bulk_register_non_admin_denied(client):
    stu_tok = _login(client, "teststudent@klaso.edu", "pass", "student")["access_token"]
    fac_tok = _login(client, "testfaculty@klaso.edu", "pass", "faculty")["access_token"]

    csv_bytes = b"name,email,role,reg_number,semester,section\nA,a@klaso.edu,student,STU900,5th Semester,Section A\n"
    for tok in (stu_tok, fac_tok):
        hdr = {"Authorization": f"Bearer {tok}"}
        assert client.get("/api/admin/bulk-register/template", headers=hdr).status_code == 403
        assert client.post(
            "/api/admin/bulk-register/preview",
            files={"file": ("users.csv", io.BytesIO(csv_bytes), "text/csv")},
            headers=hdr,
        ).status_code == 403
        assert client.post("/api/admin/bulk-register/commit", json={"rows": []}, headers=hdr).status_code == 403


def test_bulk_register_preview_validation_duplicates_and_invalid_rows(client):
    bulk_users_router._rate_limit_buckets.clear()
    admin_tok = _login(client, "admin@klaso.edu", "adminpass", "admin")["access_token"]
    hdr = {"Authorization": f"Bearer {admin_tok}"}

    csv_text = (
        "name,email,role,reg_number,semester,section\n"
        "Aarav Kulkarni,aarav.k@klaso.edu,student,STU501,5th Semester,Section A\n"
        "Dr. Kavita,kavita@klaso.edu,faculty,,5th Semester,Section A\n"
        "Bad Email,not-an-email,student,STU502,5th Semester,Section A\n"
        "Dup In CSV,aarav.k@klaso.edu,student,STU503,5th Semester,Section A\n"
        "Dup Existing,teststudent@klaso.edu,student,STU504,5th Semester,Section A\n"
        "Bad Role,badrole@klaso.edu,principal,STU505,5th Semester,Section A\n"
        "Missing Reg,noreg@klaso.edu,student,,5th Semester,Section A\n"
    ).encode("utf-8")

    res = client.post(
        "/api/admin/bulk-register/preview",
        files={"file": ("users.csv", io.BytesIO(csv_text), "text/csv")},
        headers=hdr,
    )
    assert res.status_code == 200, res.text
    data = res.json()
    assert data["total_rows"] == 7
    assert data["valid_count"] == 2
    assert data["invalid_count"] == 5

    rows = data["rows"]
    assert rows[0]["is_valid"] is True
    assert rows[1]["is_valid"] is True
    assert any("Invalid email" in e for e in rows[2]["errors"])
    assert any("Duplicate email" in e for e in rows[3]["errors"])
    assert any("Duplicate email" in e for e in rows[4]["errors"])
    assert any("Role must be" in e for e in rows[5]["errors"])
    assert any("reg_number is required" in e for e in rows[6]["errors"])


def test_bulk_register_commit_must_change_password_and_mocked_email(client, db_session, monkeypatch):
    bulk_users_router._rate_limit_buckets.clear()
    sent_emails = []

    def fake_send_email(to_email: str, subject: str, html_body: str, max_retries: int = 2):
        sent_emails.append({"to": to_email, "subject": subject, "html": html_body})

    monkeypatch.setattr(bulk_users_router, "send_email_message", fake_send_email)

    admin_tok = _login(client, "admin@klaso.edu", "adminpass", "admin")["access_token"]
    hdr = {"Authorization": f"Bearer {admin_tok}"}

    payload_rows = [
        {"row_number": 1, "name": "Neha Singh", "email": "neha.singh@klaso.edu", "role": "student", "reg_number": "STU601", "semester": "5th Semester", "section": "Section A"},
        {"row_number": 2, "name": "Bad Row", "email": "invalid", "role": "student", "reg_number": "STU602", "semester": "5th Semester", "section": "Section A"},
    ]

    commit_res = client.post("/api/admin/bulk-register/commit", json={"rows": payload_rows}, headers=hdr)
    assert commit_res.status_code == 200, commit_res.text
    body = commit_res.json()
    assert body["created_count"] == 1
    assert body["skipped_count"] == 1

    # Mocked email captured cleanly with temporary password inside HTML (and NOT stored plaintext in DB)
    assert len(sent_emails) == 1
    assert sent_emails[0]["to"] == "neha.singh@klaso.edu"
    match = re.search(r"<code[^>]*>([^<]+)</code>", sent_emails[0]["html"])
    assert match, f"Temporary password not found in welcome email HTML: {sent_emails[0]['html']}"
    temp_password = html.unescape(match.group(1))
    assert len(temp_password) == 12

    log_row = db_session.query(UserInviteLog).filter(UserInviteLog.email == "neha.singh@klaso.edu").first()
    assert log_row is not None
    assert log_row.status == "emailed"
    assert temp_password not in (log_row.error_message or "")

    # First login with temporary password -> must_change_password is True
    first_login = _login(client, "neha.singh@klaso.edu", temp_password, "student")
    assert first_login["user"]["must_change_password"] is True

    # Set initial new password -> clears must_change_password
    stu_hdr = {"Authorization": f"Bearer {first_login['access_token']}"}
    set_res = client.post("/api/auth/set-initial-password", json={"new_password": "NewStrongPass!99"}, headers=stu_hdr)
    assert set_res.status_code == 200, set_res.text
    assert set_res.json()["user"]["must_change_password"] is False

    # Existing user default remains False; new user logs in with new password cleanly
    second_login = _login(client, "neha.singh@klaso.edu", "NewStrongPass!99", "student")
    assert second_login["user"]["must_change_password"] is False


def test_bulk_register_failure_and_resend_and_500_row_cap(client, db_session, monkeypatch):
    bulk_users_router._rate_limit_buckets.clear()
    admin_tok = _login(client, "admin@klaso.edu", "adminpass", "admin")["access_token"]
    hdr = {"Authorization": f"Bearer {admin_tok}"}

    # CSV template download
    tpl = client.get("/api/admin/bulk-register/template", headers=hdr)
    assert tpl.status_code == 200
    assert "name,email,role,reg_number,semester,section" in tpl.text

    # 501 rows rejected cleanly
    over_limit = ["name,email,role,reg_number,semester,section"] + [
        f"User {i},u{i}@klaso.edu,student,STU{1000+i},5th Semester,Section A" for i in range(501)
    ]
    cap_res = client.post(
        "/api/admin/bulk-register/preview",
        files={"file": ("too_big.csv", io.BytesIO("\n".join(over_limit).encode("utf-8")), "text/csv")},
        headers=hdr,
    )
    assert cap_res.status_code == 400
    assert "500" in cap_res.json()["detail"]

    # Mock email failure on single user add -> status becomes 'failed'
    def fail_email(*args, **kwargs):
        raise RuntimeError("Mocked SMTP outage")

    monkeypatch.setattr(bulk_users_router, "send_email_message", fail_email)
    single = client.post(
        "/api/admin/users/single",
        json={"name": "Retry Student", "email": "retry@klaso.edu", "role": "student", "reg_number": "STU701", "semester": "5th Semester", "section": "Section A"},
        headers=hdr,
    )
    assert single.status_code == 200, single.text
    uid = single.json()["result"]["user_id"]

    logs = client.get("/api/admin/bulk-register/logs", headers=hdr).json()
    failed_entry = next(l for l in logs if l["user_id"] == uid)
    assert failed_entry["status"] == "failed"

    # Mock success on Resend -> status becomes 'emailed'
    resent = []
    monkeypatch.setattr(bulk_users_router, "send_email_message", lambda to_email, subject, html_body, **kw: resent.append(to_email))
    resend_res = client.post(f"/api/admin/bulk-register/resend/{uid}", headers=hdr)
    assert resend_res.status_code == 200
    assert resent == ["retry@klaso.edu"]

    logs_after = client.get("/api/admin/bulk-register/logs", headers=hdr).json()
    latest = logs_after[0]
    assert latest["user_id"] == uid
    assert latest["status"] == "emailed"


def test_forgot_password_email_token_and_30min_expiry(client, db_session, monkeypatch):
    from app.routers import auth_router

    reset_emails = []
    monkeypatch.setattr(
        auth_router,
        "send_email_message",
        lambda to_email, subject, html_body, **kw: reset_emails.append({"to": to_email, "html": html_body}),
    )

    req_res = client.post("/api/auth/forgot-password-email", json={"email": "teststudent@klaso.edu"})
    assert req_res.status_code == 200
    assert len(reset_emails) == 1

    tok_match = re.search(r"token=([A-Za-z0-9_\-]+)", reset_emails[0]["html"])
    assert tok_match
    raw_token = tok_match.group(1)

    # Confirm valid token resets password and cannot be reused
    ok_reset = client.post("/api/auth/reset-password-token", json={"token": raw_token, "new_password": "ResetPass!2026"})
    assert ok_reset.status_code == 200
    _login(client, "teststudent@klaso.edu", "ResetPass!2026", "student")

    reuse = client.post("/api/auth/reset-password-token", json={"token": raw_token, "new_password": "AnotherPass!9"})
    assert reuse.status_code == 400

    # Confirm expired token (>30 min) is rejected
    req2 = client.post("/api/auth/forgot-password-email", json={"email": "teststudent@klaso.edu"})
    assert req2.status_code == 200
    raw_token2 = re.search(r"token=([A-Za-z0-9_\-]+)", reset_emails[1]["html"]).group(1)
    latest_tok_row = db_session.query(PasswordResetToken).order_by(PasswordResetToken.id.desc()).first()
    latest_tok_row.expires_at = datetime.utcnow() - timedelta(minutes=1)
    db_session.commit()

    exp_res = client.post("/api/auth/reset-password-token", json={"token": raw_token2, "new_password": "ExpiredTry!9"})
    assert exp_res.status_code == 400
