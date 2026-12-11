import html
import os
import smtplib
import time
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from dotenv import load_dotenv

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
env_file = os.path.join(BACKEND_DIR, ".env")
if os.path.exists(env_file):
    load_dotenv(env_file)
else:
    load_dotenv()


def _get_email_config() -> dict:
    return {
        "mode": os.getenv("EMAIL_MODE", "console").strip().lower(),
        "smtp_host": os.getenv("SMTP_HOST", "smtp.gmail.com").strip(),
        "smtp_port": int(os.getenv("SMTP_PORT", "587")),
        "smtp_user": os.getenv("SMTP_USER", "").strip(),
        "smtp_password": os.getenv("SMTP_PASSWORD", "").strip(),
        "smtp_from": os.getenv("SMTP_FROM", "Klaso <noreply@klaso.edu>").strip(),
        "frontend_url": os.getenv("FRONTEND_URL", "http://localhost:5173").rstrip("/"),
    }


def build_welcome_email_html(
    full_name: str,
    role: str,
    email: str,
    temp_password: str,
    login_url: str,
) -> str:
    safe_name = html.escape(full_name)
    safe_role = html.escape(role.title())
    safe_email = html.escape(email)
    safe_pwd = html.escape(temp_password)
    safe_url = html.escape(login_url)
    return f"""
    <div style="font-family: Inter, Arial, sans-serif; max-width: 560px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 28px; color: #1e293b;">
      <h2 style="color: #4f46e5; margin-top: 0;">Welcome to Klaso</h2>
      <p>Hello <strong>{safe_name}</strong>,</p>
      <p>Your Klaso <strong>{safe_role}</strong> account has been created by campus administration.</p>
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin: 18px 0;">
        <p style="margin: 4px 0;"><strong>Role:</strong> {safe_role}</p>
        <p style="margin: 4px 0;"><strong>Login URL:</strong> <a href="{safe_url}">{safe_url}</a></p>
        <p style="margin: 4px 0;"><strong>Email:</strong> {safe_email}</p>
        <p style="margin: 4px 0;"><strong>Temporary Password:</strong> <code style="background: #eef2ff; padding: 2px 6px; border-radius: 4px;">{safe_pwd}</code></p>
      </div>
      <p style="color: #b45309; font-weight: 600;">Important: For your security, you will be required to change this temporary password on your first login.</p>
      <p style="font-size: 12px; color: #64748b; margin-top: 24px;">Klaso Smart Student Companion</p>
    </div>
    """


def build_reset_email_html(full_name: str, reset_url: str) -> str:
    safe_name = html.escape(full_name)
    safe_url = html.escape(reset_url)
    return f"""
    <div style="font-family: Inter, Arial, sans-serif; max-width: 560px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 28px; color: #1e293b;">
      <h2 style="color: #4f46e5; margin-top: 0;">Reset Your Klaso Password</h2>
      <p>Hello <strong>{safe_name}</strong>,</p>
      <p>We received a request to reset your Klaso account password. Click the button below within <strong>30 minutes</strong> to choose a new password:</p>
      <p style="margin: 22px 0;">
        <a href="{safe_url}" style="background: #6366f1; color: #ffffff; padding: 12px 22px; text-decoration: none; border-radius: 10px; font-weight: 700; display: inline-block;">Set New Password</a>
      </p>
      <p style="font-size: 13px; color: #64748b;">Or open this link: <a href="{safe_url}">{safe_url}</a></p>
      <p style="font-size: 12px; color: #64748b; margin-top: 24px;">This reset link expires in 30 minutes. If you did not request a reset, you can safely ignore this email.</p>
    </div>
    """


def send_email_message(to_email: str, subject: str, html_body: str, max_retries: int = 2) -> None:
    """Send an HTML email via SMTP or print to terminal when EMAIL_MODE=console."""
    cfg = _get_email_config()
    if cfg["mode"] == "console":
        print(
            f"\n========== [EMAIL_MODE=console] ==========\n"
            f"From: {cfg['smtp_from']}\n"
            f"To: {to_email}\n"
            f"Subject: {subject}\n"
            f"{html_body}\n"
            f"==========================================\n"
        )
        return

    if not cfg["smtp_user"] or not cfg["smtp_password"]:
        raise RuntimeError("SMTP credentials (SMTP_USER / SMTP_PASSWORD) are not configured.")

    last_err = None
    for attempt in range(max_retries + 1):
        try:
            msg = MIMEMultipart("alternative")
            msg["Subject"] = subject
            msg["From"] = cfg["smtp_from"]
            msg["To"] = to_email
            msg.attach(MIMEText(html_body, "html", "utf-8"))

            with smtplib.SMTP(cfg["smtp_host"], cfg["smtp_port"], timeout=15) as server:
                server.ehlo()
                server.starttls()
                server.ehlo()
                server.login(cfg["smtp_user"], cfg["smtp_password"])
                server.sendmail(cfg["smtp_from"], [to_email], msg.as_string())
            return
        except Exception as exc:
            last_err = exc
            if attempt < max_retries:
                time.sleep(1.0)
    raise RuntimeError(f"SMTP delivery failed: {last_err}")
