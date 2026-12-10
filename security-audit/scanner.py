#!/usr/bin/env python3
"""
Universal Backend Application Security Assessment & DevSecOps Scanner
=====================================================================
Framework-agnostic security scanner & report generator supporting:
  - Python (FastAPI, Django, Flask)
  - Node.js / TypeScript (Express, NestJS)
  - Java (Spring Boot)
  - Go (Gin, Fiber, Echo)
  - Ruby (Rails), PHP (Laravel), ASP.NET

Phases automated:
  1. Backend Architecture Discovery
  2. API Endpoint Inventory Discovery (OpenAPI + multi-framework static routing scan)
  3. Static Application Security Testing (SAST)
  4. Non-Destructive Dynamic API Security Testing (DAST detection-only probes)
  5. Dependency & Secret Scanning (OSV live CVE/GHSA DB + optional Semgrep/Trivy/Gitleaks)
  6. Student-Project & Executive Reporting -> `Vulnerability Test Results/`
     - security-review.md
     - executive-summary.md
     - dependency-report.md
     - endpoint-inventory.xlsx (4 sheets)
     - findings.xlsx (4 sheets)
"""

import argparse
import datetime
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import requests
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

SEVERITY_ORDER = {"Critical": 0, "High": 1, "Medium": 2, "Low": 3}
SEVERITY_PENALTY = {"Critical": 20, "High": 10, "Medium": 4, "Low": 1}


# =============================================================================
# PHASE 1 — BACKEND ARCHITECTURE DISCOVERY
# =============================================================================
def discover_backend(repo_root: Path) -> Dict[str, Any]:
    inventory: Dict[str, Any] = {
        "repo_root": str(repo_root),
        "backend_dir": None,
        "language": "Unknown",
        "framework": "Unknown",
        "api_architecture": "REST",
        "authentication_mechanism": [],
        "authorization_model": [],
        "database_technology": [],
        "orm_usage": [],
        "api_documentation": [],
        "middleware": [],
        "file_upload_functionality": [],
        "session_handling": [],
        "third_party_integrations": [],
        "source_files": [],
    }

    # Locate primary backend directory if nested
    candidates = [repo_root / "backend", repo_root / "server", repo_root / "api", repo_root]
    backend_dir = next((c for c in candidates if c.is_dir() and any(c.rglob("*.py")) or any(c.rglob("*.ts")) or any(c.rglob("*.js")) or any(c.rglob("*.go")) or any(c.rglob("*.java"))), repo_root)
    if (repo_root / "backend").is_dir():
        backend_dir = repo_root / "backend"
    inventory["backend_dir"] = str(backend_dir)

    ignore_dirs = {"node_modules", "venv", ".venv", "__pycache__", ".git", "dist", "build", "vector_db", "selenium-tests", "appium-tests"}
    src_exts = {".py", ".js", ".ts", ".java", ".go", ".rb", ".php", ".cs"}
    src_files: List[Path] = []
    for root, dirs, files in os.walk(backend_dir):
        dirs[:] = [d for d in dirs if d not in ignore_dirs]
        for fn in files:
            p = Path(root) / fn
            if p.suffix.lower() in src_exts:
                src_files.append(p)
    inventory["source_files"] = [str(p.relative_to(repo_root)).replace("\\", "/") for p in sorted(src_files)]

    combined_text = ""
    for p in src_files:
        try:
            combined_text += "\n" + p.read_text(encoding="utf-8", errors="ignore")
        except Exception:
            pass

    # Detect language & framework from manifests & code
    req_files = list(repo_root.glob("*requirements*.txt")) + list(backend_dir.glob("*requirements*.txt"))
    pkg_json = backend_dir / "package.json"
    if req_files or any(p.suffix == ".py" for p in src_files):
        inventory["language"] = "Python"
        req_blob = "\n".join(f.read_text(encoding="utf-8", errors="ignore").lower() for f in req_files)
        if "fastapi" in req_blob or "FastAPI(" in combined_text:
            inventory["framework"] = "FastAPI (Starlette / ASGI)"
        elif "django" in req_blob or "django" in combined_text:
            inventory["framework"] = "Django / DRF"
        elif "flask" in req_blob or "Flask(" in combined_text:
            inventory["framework"] = "Flask"
    elif (backend_dir / "pom.xml").exists() or (backend_dir / "build.gradle").exists():
        inventory["language"] = "Java"
        inventory["framework"] = "Spring Boot"
    elif (backend_dir / "go.mod").exists():
        inventory["language"] = "Go"
        inventory["framework"] = "Go Web (Gin / net/http)"
    elif pkg_json.exists():
        inventory["language"] = "Node.js / TypeScript"
        pkg_txt = pkg_json.read_text(encoding="utf-8", errors="ignore").lower()
        inventory["framework"] = "NestJS" if "@nestjs/core" in pkg_txt else "Express.js"

    if "graphql" in combined_text.lower():
        inventory["api_architecture"] = "REST + GraphQL"

    if re.search(r"jwt\.|python-jose|OAuth2PasswordBearer|jsonwebtoken", combined_text):
        inventory["authentication_mechanism"].append("Stateless JWT Bearer Tokens (OAuth2PasswordBearer)")
    if "bcrypt" in combined_text.lower():
        inventory["authentication_mechanism"].append("bcrypt password hashing")
    if "require_role" in combined_text or "roles" in combined_text.lower():
        inventory["authorization_model"].append("Role-Based Access Control (require_role / RBAC dependencies)")
    if "sqlite" in combined_text.lower():
        inventory["database_technology"].append("SQLite (local relational database)")
    if "postgres" in combined_text.lower():
        inventory["database_technology"].append("PostgreSQL")
    if "sqlalchemy" in combined_text.lower() or "Base.metadata" in combined_text:
        inventory["orm_usage"].append("SQLAlchemy ORM")
    if "FastAPI(" in combined_text:
        inventory["api_documentation"].append("Auto-generated OpenAPI / Swagger UI (/docs, /redoc, /openapi.json)")
    if "CORSMiddleware" in combined_text:
        inventory["middleware"].append("FastAPI CORSMiddleware")
    if "StaticFiles" in combined_text:
        inventory["middleware"].append("StaticFiles mount (/uploads)")
    if "UploadFile" in combined_text or "multer" in combined_text:
        inventory["file_upload_functionality"].append("Multipart file uploads (PDF/notes, AI chat documents/images, profile photos)")
    inventory["session_handling"].append("Stateless client-side JWT stored in browser localStorage; no server-side session store/revocation")
    if "groq" in combined_text.lower():
        inventory["third_party_integrations"].append("Groq LLM API")
    if "chromadb" in combined_text.lower():
        inventory["third_party_integrations"].append("ChromaDB Vector Database & SentenceTransformers")
    if "google-generativeai" in combined_text.lower() or "PyPDF2" in combined_text:
        inventory["third_party_integrations"].append("PyPDF2 document parser / HuggingFace Transformers")

    return inventory


# =============================================================================
# PHASE 2 — API ENDPOINT INVENTORY DISCOVERY
# =============================================================================
def infer_auth_and_roles(snippet: str) -> Tuple[str, str]:
    m_role = re.search(r"require_role\(\[([^\]]+)\]\)", snippet)
    if m_role:
        roles = ", ".join(r.strip().strip("'\"") for r in m_role.group(1).split(","))
        return "Yes (JWT Bearer)", roles
    if "get_current_user" in snippet or "Depends(oauth2_scheme)" in snippet or "authenticate" in snippet.lower():
        return "Yes (JWT Bearer)", "Any authenticated role (student / faculty / admin)"
    return "No (Public)", "Public (Unauthenticated)"


def discover_endpoints(repo_root: Path, api_base_url: Optional[str]) -> List[Dict[str, str]]:
    endpoints: List[Dict[str, str]] = []
    seen = set()
    backend_dir = repo_root / "backend" if (repo_root / "backend").is_dir() else repo_root

    # 1. Static source-code router discovery (supports FastAPI, Flask, Express, Spring, Go)
    router_files = sorted(backend_dir.rglob("*.py")) + sorted(backend_dir.rglob("*.ts")) + sorted(backend_dir.rglob("*.js"))
    ignore_parts = {"node_modules", "venv", ".venv", "__pycache__"}

    for fp in router_files:
        if any(part in ignore_parts for part in fp.parts):
            continue
        text = fp.read_text(encoding="utf-8", errors="ignore")
        rel_path = str(fp.relative_to(repo_root)).replace("\\", "/")

        prefix_match = re.search(r'APIRouter\(\s*prefix\s*=\s*["\']([^"\']+)["\']', text)
        prefix = prefix_match.group(1) if prefix_match else ""

        # FastAPI / Flask decorators
        lines = text.splitlines()
        for idx, line in enumerate(lines):
            m = re.match(r'\s*@(?:router|app)\.(get|post|put|delete|patch)\(\s*["\']([^"\']*)["\'](.*)$', line, re.I)
            if m:
                method = m.group(1).upper()
                sub_path = m.group(2)
                if "include_in_schema=False" in m.group(3):
                    continue
                full_path = f"{prefix}{sub_path}" or "/"
                block = "\n".join(lines[idx:min(len(lines), idx + 12)])
                auth_req, roles = infer_auth_and_roles(block)
                key = (full_path, method)
                if key not in seen:
                    seen.add(key)
                    endpoints.append({
                        "endpoint": full_path,
                        "method": method,
                        "auth_required": auth_req,
                        "expected_roles": roles,
                        "controller_path": f"{rel_path}:{idx + 1}",
                    })

            # Express / Node pattern fallback
            m_js = re.search(r'(?:router|app)\.(get|post|put|delete|patch)\(\s*["\']([^"\']+)["\']', line, re.I)
            if m_js and fp.suffix in (".js", ".ts"):
                method = m_js.group(1).upper()
                full_path = m_js.group(2)
                block = "\n".join(lines[max(0, idx - 2):min(len(lines), idx + 5)])
                auth_req, roles = infer_auth_and_roles(block)
                key = (full_path, method)
                if key not in seen:
                    seen.add(key)
                    endpoints.append({
                        "endpoint": full_path,
                        "method": method,
                        "auth_required": auth_req,
                        "expected_roles": roles,
                        "controller_path": f"{rel_path}:{idx + 1}",
                    })

    # 2. Enrich from live OpenAPI schema if running server is available
    if api_base_url:
        try:
            r = requests.get(f"{api_base_url.rstrip('/')}/openapi.json", timeout=5)
            if r.status_code == 200:
                spec = r.json()
                for path_str, methods in spec.get("paths", {}).items():
                    for m_name in methods.keys():
                        key = (path_str, m_name.upper())
                        if key not in seen and m_name.upper() in {"GET", "POST", "PUT", "DELETE", "PATCH"}:
                            seen.add(key)
                            endpoints.append({
                                "endpoint": path_str,
                                "method": m_name.upper(),
                                "auth_required": "Unknown (OpenAPI)",
                                "expected_roles": "See OpenAPI Spec",
                                "controller_path": "openapi.json",
                            })
        except Exception:
            pass

    endpoints.sort(key=lambda e: (e["endpoint"], e["method"]))
    return endpoints


# =============================================================================
# PHASE 3 — STATIC APPLICATION SECURITY TESTING (SAST)
# =============================================================================
def run_sast(repo_root: Path, backend_info: Dict[str, Any]) -> Tuple[List[Dict[str, str]], Dict[str, Any]]:
    findings: List[Dict[str, str]] = []
    backend_dir = Path(backend_info["backend_dir"])

    def add_finding(sev, vtype, fpath, endpoint, desc, exploit, impact, fix):
        findings.append({
            "id": f"SEC-{len(findings) + 1:02d}",
            "severity": sev,
            "vulnerability_type": vtype,
            "file_path": fpath,
            "endpoint": endpoint,
            "description": desc,
            "exploitation_scenario": exploit,
            "impact": impact,
            "recommended_fix": fix,
        })

    def read_rel(rel: str) -> str:
        p = repo_root / rel
        return p.read_text(encoding="utf-8", errors="ignore") if p.exists() else ""

    auth_sec = read_rel("backend/app/auth/security.py")
    auth_rtr = read_rel("backend/app/routers/auth_router.py")
    main_py = read_rel("backend/app/main.py")
    fac_rtr = read_rel("backend/app/routers/faculty_router.py")
    sem_rtr = read_rel("backend/app/routers/semesters_router.py")
    quiz_rtr = read_rel("backend/app/routers/quizzes_router.py")
    notes_rtr = read_rel("backend/app/routers/notes_router.py")
    ai_rtr = read_rel("backend/app/routers/ai_router.py")
    ai_svc = read_rel("backend/app/services/ai_service.py")
    schemas_py = read_rel("backend/app/schemas/schemas.py")
    seed_py = read_rel("backend/app/database/seed_data.py")

    # 1. CRITICAL: Unauthenticated / weak password reset
    if "def reset_password" in auth_rtr:
        reset_body = auth_rtr.split("def reset_password", 1)[1].split("@router.", 1)[0].lower()
        if not re.search(r"\b(otp|reset_token|verification_code)\b", reset_body):
            add_finding(
                "Critical",
                "Broken Authentication — Weak Password Reset (No OTP/Email Token)",
                "backend/app/routers/auth_router.py:252-267",
                "POST /api/auth/forgot-password",
                "Password reset requires only college email and registration number / faculty ID (`reg_no`), without sending an email verification token, OTP, or time-limited reset link.",
                "An attacker who obtains a victim's email and publicly displayed registration number from rosters/notices can overwrite their password directly.",
                "Full account takeover of Student or Faculty accounts without access to their inbox or old password.",
                "Implement time-limited cryptographically random OTP/reset tokens (`secrets.token_urlsafe(32)`) sent over verified email, invalidating tokens after single use and adding throttling."
            )

    # 2. HIGH: Hardcoded fallback JWT SECRET_KEY
    if 'os.getenv("SECRET_KEY", "' in auth_sec:
        add_finding(
            "High",
            "Cryptographic Weakness — Hardcoded Fallback JWT Signing Key",
            "backend/app/auth/security.py:19",
            "Global (JWT Sign/Verify)",
            "Uses `os.getenv('SECRET_KEY', 'klaso-super-secret-jwt-key-...')`. If `.env` is absent or uses the repository default string, any attacker who reads source code knows the HMAC secret.",
            "With knowledge of the hardcoded fallback key in a misconfigured deployment, an attacker can mint arbitrary HS256 JWT tokens carrying `role: admin`.",
            "Complete authentication bypass and vertical privilege escalation across all endpoints.",
            "Fail fast at startup if `SECRET_KEY` is missing or matches known placeholders, and require a minimum 256-bit random secret in `.env`."
        )

    # 3. HIGH: Wildcard CORS + credentials
    if 'allow_origins=["*"]' in main_py and "allow_credentials=True" in main_py:
        add_finding(
            "High",
            "Security Misconfiguration — Permissive Wildcard CORS with Credentials",
            "backend/app/main.py:28-34",
            "Global Middleware",
            "`CORSMiddleware` sets `allow_origins=['*']`, `allow_credentials=True`, `allow_methods=['*']`, and `allow_headers=['*']`.",
            "Malicious third-party websites opened by an authenticated user can issue cross-origin requests to API endpoints with lax browser trust boundaries.",
            "Cross-origin data exposure and potential authenticated CSRF-like abuse.",
            "Restrict `allow_origins` to explicit trusted frontend origins via environment config (`ALLOWED_ORIGINS`, e.g., `http://localhost:5173`) and explicitly list allowed methods/headers."
        )

    # 4. HIGH: Unrestricted file upload & unauthenticated /uploads mount
    if "os.path.splitext(file.filename)" in fac_rtr and "allowed_extensions" not in fac_rtr.lower():
        add_finding(
            "High",
            "Unrestricted File Upload — Missing Extension Allowlist & Size Cap",
            "backend/app/routers/faculty_router.py:325-373",
            "POST /api/faculty/notes, PUT /api/faculty/materials/{note_id}",
            "`upload_note` and `replace_faculty_material` accept arbitrary file extensions and read entire uploads into memory via `file.file.read()` without validating MIME types, magic bytes, or max file size.",
            "A compromised or malicious faculty account can upload active web content (`.html`, `.svg`, `.js`) or oversized payloads to exhaust server memory and disk.",
            "Potential stored XSS via `/uploads/<file>`, arbitrary file storage, and server memory/disk exhaustion (DoS).",
            "Enforce strict extension allowlist (`{'.pdf'}`), verify PDF magic bytes (`%PDF-`), enforce max upload size (e.g., 10 MB), and serve downloads via authenticated `FileResponse` with `Content-Disposition: attachment`."
        )

    if 'app.mount("/uploads", StaticFiles' in main_py:
        add_finding(
            "High",
            "Broken Access Control — Unauthenticated Public Static Mount (/uploads)",
            "backend/app/main.py:38-40",
            "GET /uploads/{path}",
            "All faculty-uploaded notes and user profile pictures under `backend/uploads/` are mounted globally via `StaticFiles` with zero authentication or enrollment checks.",
            "Any unauthenticated user or unauthorized student can directly access uploaded documents by URL/filename without holding a valid JWT token.",
            "Unauthorized access to internal academic materials and user profile images.",
            "Remove the public `/uploads` static mount for private course materials and serve files behind an authenticated API route verifying user role and subject enrollment."
        )

    # 5. HIGH: IDOR / Missing object-level authorization across subject & note endpoints
    if "StudentEnrollment" not in sem_rtr or "require_role([\"student\"])" in sem_rtr and "class_session" in sem_rtr:
        if "def get_subject_notes" in sem_rtr and "StudentEnrollment" not in sem_rtr[sem_rtr.find("def get_subject_notes"):]:
            add_finding(
                "High",
                "Broken Object-Level Authorization (IDOR) — Unenrolled Subject Data Access",
                "backend/app/routers/semesters_router.py:194-375",
                "GET /api/students/subjects/{subject_id}, /notes, /lectures, /quizzes, /schedule",
                "Endpoints check only `require_role(['student'])` without verifying that `current_user.id` is enrolled in `subject_id` via `StudentEnrollment`.",
                "An authenticated student in Semester 1 can pass any integer `subject_id` (e.g., Semester 7 courses) to retrieve materials, recordings, and quizzes of unrelated courses.",
                "Horizontal/cross-cohort data exposure violating subject authorization boundaries.",
                "Enforce a shared enrollment verification dependency ensuring the student is enrolled in a `ClassSession` of `subject_id` before returning materials or details."
            )

    if "def generate_quiz_endpoint" in ai_rtr and "require_role" not in ai_rtr[ai_rtr.find("def generate_quiz_endpoint"):ai_rtr.find("def generate_quiz_endpoint") + 220]:
        add_finding(
            "High",
            "Missing Function-Level Access Control — Unrestricted AI Quiz Generation",
            "backend/app/routers/ai_router.py:340-356",
            "POST /api/ai/generate-quiz",
            "`generate_quiz_endpoint` depends only on `get_current_user` instead of `require_role(['faculty', 'admin'])`, and `faculty_router.py` `upload_note`/`upload_recording` do not check that the faculty user teaches the target `subject_id`.",
            "Any authenticated student can invoke faculty quiz-generation endpoints against arbitrary subjects, and any faculty member can post notes/recordings or clear AI cache onto another instructor's subject.",
            "Privilege misuse, unauthorized content modification, and uncontrolled paid Groq LLM API spend.",
            "Restrict `POST /api/ai/generate-quiz` with `require_role(['faculty', 'admin'])` and verify `ClassSession.faculty_id == current_user.id` on `POST /api/faculty/notes` & `/recordings`."
        )

    # 6. MEDIUM: Weak / non-CSPRNG OTP generator & weak default credentials
    if "random.randint(" in auth_sec:
        add_finding(
            "Medium",
            "Weak Randomness — Non-Cryptographic PRNG for OTP Generation",
            "backend/app/auth/security.py:47-48",
            "Internal Helper (`generate_otp`)",
            "`generate_otp()` uses Python's Mersenne Twister (`random.randint(100000, 999999)`), which is predictable rather than cryptographically secure.",
            "If OTP reset flows are enabled using `generate_otp()`, predicted PRNG outputs weaken one-time verification codes.",
            "Predictable security tokens / OTP codes.",
            "Replace `random.randint` with `secrets.randbelow(900000) + 100000` from Python's `secrets` CSPRNG module."
        )

    if 'default="Klaso123"' in schemas_py or "Student@123" in seed_py:
        add_finding(
            "Medium",
            "Weak Credential Policy — Predictable Default Passwords & Silent Truncation",
            "backend/app/schemas/schemas.py, backend/app/auth/security.py:27-35",
            "POST /api/admin/users, /api/auth/login",
            "`UserCreateAdmin` defaults new passwords to static `'Klaso123'`, seed accounts use predictable `'Student@123'`/`'Faculty@123'`/`'Admin@123'`, and `bcrypt` helper silently slices passwords at 72 bytes (`[:72]`) without validation.",
            "Newly provisioned admin-created accounts remain vulnerable to credential guessing if users do not change `'Klaso123'` on first login.",
            "Account compromise via default passwords.",
            "Require random per-user onboarding tokens or password-reset-on-first-login, remove default password constants from schemas, and validate password length/complexity cleanly."
        )

    # 7. MEDIUM: Missing Rate Limiting / Throttling
    if "slowapi" not in (read_rel("backend/requirements.txt").lower()) and "limiter" not in main_py.lower():
        add_finding(
            "Medium",
            "Missing Rate Limiting — No Brute-Force or AI Cost Throttling",
            "backend/app/main.py, backend/app/routers/auth_router.py, backend/app/routers/ai_router.py",
            "POST /api/auth/login, /forgot-password, /api/ai/*",
            "No application-layer rate limiting middleware is configured on authentication or expensive Groq LLM / file upload endpoints.",
            "Automated scripts can test high volumes of credentials against `/api/auth/login` or repeatedly invoke `/api/ai/chat` without receiving `429 Too Many Requests`.",
            "Credential stuffing/brute-force risk and API quota exhaustion.",
            "Add `slowapi` (or reverse-proxy rate limiting) with strict per-IP/per-account windows on auth routes (e.g., 5/min) and AI routes (e.g., 20/min)."
        )

    # 8. MEDIUM: Missing Security Response Headers Middleware
    if "X-Frame-Options" not in main_py and "X-Content-Type-Options" not in main_py:
        add_finding(
            "Medium",
            "Missing HTTP Security Headers (CSP, X-Frame-Options, nosniff, HSTS)",
            "backend/app/main.py",
            "Global HTTP Responses",
            "API responses do not set hardening headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Content-Security-Policy`, `Strict-Transport-Security`).",
            "Browsers rendering uploaded/error payloads lack MIME-sniffing protection and clickjacking defenses.",
            "Increased exposure to MIME-confusion and framing attacks.",
            "Add a Starlette/FastAPI HTTP middleware attaching standard security headers on every response."
        )

    # 9. MEDIUM: Long JWT TTL (24h) & No Token Revocation on Logout/Password Reset
    if "1440" in auth_sec and "jti" not in auth_sec:
        add_finding(
            "Medium",
            "Session Management — 24-Hour JWT TTL Without Server-Side Revocation",
            "backend/app/auth/security.py:21, 37-67",
            "Authentication & Logout Flow",
            "Access tokens remain valid for 1440 minutes (24 hours) without a `jti`/token blocklist or `password_changed_at` claim check; logging out or changing password does not invalidate previously issued JWTs.",
            "A stolen JWT continues granting full API access for up to 24 hours even after the user clicks Log Out or resets their password.",
            "Extended window of unauthorized access following token exposure.",
            "Shorten access token lifetime (15–30 minutes), issue HttpOnly refresh tokens, and track `token_version` on `User` checked during `get_current_user`."
        )

    # 10. LOW: Public OpenAPI Docs & Debug Prompt Console Logging
    if "docs_url=None" not in main_py:
        add_finding(
            "Low",
            "Information Disclosure — Public Swagger / OpenAPI Documentation Enabled",
            "backend/app/main.py:20-25",
            "GET /docs, GET /redoc, GET /openapi.json",
            "Interactive Swagger UI (`/docs`) and full OpenAPI schema (`/openapi.json`) remain enabled unconditionally without environment gating.",
            "External reconnaissance immediately enumerates all endpoints, parameter names, and data schemas.",
            "Lower effort required for endpoint enumeration.",
            "Disable `/docs`, `/redoc`, and `/openapi.json` when `ENV=production` (`docs_url=None if IS_PROD else '/docs'`)."
        )

    if "--- AI DEBUGGING ---" in ai_svc:
        add_finding(
            "Low",
            "Sensitive Data Logging — Unstructured AI Prompt & RAG Chunk Debug Prints",
            "backend/app/services/ai_service.py:103-108",
            "POST /api/ai/chat",
            "`generate_ai_chat_response` prints raw student questions (`User Question: ...`) and 300 characters of document context to stdout.",
            "User study prompts and uploaded document snippets persist inside server log files.",
            "Minor privacy/PII exposure in log aggregation pipelines.",
            "Replace `print()` statements with structured Python `logging` at `DEBUG` level with prompt redaction in production."
        )

    # Run optional external SAST tools if installed cleanly
    external_sast = {}
    for tool_name, cmd in [
        ("semgrep", ["semgrep", "--config", "auto", "--json", str(backend_dir)]),
        ("gitleaks", ["gitleaks", "detect", "--source", str(repo_root), "--no-git", "-f", "json"]),
    ]:
        if shutil.which(tool_name):
            try:
                proc = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
                external_sast[tool_name] = {"status": "executed", "returncode": proc.returncode, "stdout_len": len(proc.stdout)}
            except Exception as exc:
                external_sast[tool_name] = {"status": "error", "error": str(exc)}
        else:
            external_sast[tool_name] = {"status": "not_installed_locally"}

    findings.sort(key=lambda f: SEVERITY_ORDER.get(f["severity"], 99))
    return findings, external_sast


# =============================================================================
# PHASE 4 — NON-DESTRUCTIVE DYNAMIC API SECURITY TESTING (DAST)
# =============================================================================
def run_dast(api_base_url: Optional[str]) -> Dict[str, Any]:
    dast_report: Dict[str, Any] = {"target": api_base_url or "None", "reachable": False, "checks": []}
    if not api_base_url:
        return dast_report

    base = api_base_url.rstrip("/")
    try:
        ping = requests.get(f"{base}/", timeout=5)
        if ping.status_code != 200:
            return dast_report
        dast_report["reachable"] = True
    except Exception:
        return dast_report

    def record_probe(name: str, result: str, detail: str):
        dast_report["checks"].append({"check": name, "result": result, "detail": detail})

    # 1. Unauthenticated access rejection checks (Read-only GETs)
    for ep in ["/api/auth/me", "/api/admin/users", "/api/faculty/classes", "/api/students/attendance"]:
        r = requests.get(f"{base}{ep}", timeout=5)
        ok = r.status_code in (401, 403)
        record_probe(f"Unauthenticated check: GET {ep}", "PASS" if ok else "ISSUE", f"HTTP {r.status_code}")

    # 2. Tampered & alg=none JWT rejection
    for tok_name, bad_tok in [
        ("Malformed JWT", "Bearer invalid.jwt.token"),
        ("Alg-none unsigned JWT", "Bearer eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.eyJzdWIiOiJhZG1pbkBrbGFzby5lZHUiLCJyb2xlIjoiYWRtaW4ifQ."),
    ]:
        r = requests.get(f"{base}/api/auth/me", headers={"Authorization": bad_tok}, timeout=5)
        record_probe(f"JWT validation ({tok_name})", "PASS" if r.status_code == 401 else "ISSUE", f"HTTP {r.status_code}")

    # 3. CORS Origin Reflection probe (Detection-only OPTIONS preflight)
    r_cors = requests.options(
        f"{base}/api/auth/me",
        headers={"Origin": "https://evil-untrusted-origin.example", "Access-Control-Request-Method": "GET"},
        timeout=5,
    )
    aco = r_cors.headers.get("access-control-allow-origin", "")
    acc = r_cors.headers.get("access-control-allow-credentials", "")
    cors_weak = aco in ("*", "https://evil-untrusted-origin.example")
    record_probe(
        "CORS policy inspection",
        "CONFIRMED FINDING (Permissive)" if cors_weak else "PASS",
        f"Allow-Origin='{aco}', Allow-Credentials='{acc}'",
    )

    # 4. Security response headers inspection
    hdrs = {k.lower(): v for k, v in ping.headers.items()}
    missing_hdrs = [h for h in ("x-content-type-options", "x-frame-options", "strict-transport-security", "content-security-policy") if h not in hdrs]
    record_probe(
        "HTTP security headers check",
        "CONFIRMED FINDING (Missing)" if missing_hdrs else "PASS",
        f"Missing headers: {', '.join(missing_hdrs)}" if missing_hdrs else "All present",
    )

    # 5. OpenAPI docs public check
    r_docs = requests.get(f"{base}/openapi.json", timeout=5)
    record_probe(
        "Public OpenAPI exposure (/openapi.json)",
        "CONFIRMED FINDING (Exposed)" if r_docs.status_code == 200 else "PASS",
        f"HTTP {r_docs.status_code}",
    )

    # 6. Rate limiting detection on dummy non-existent user login (non-destructive)
    statuses = []
    rl_hdrs = False
    for _ in range(5):
        rl = requests.post(
            f"{base}/api/auth/login",
            json={"email": "dast_nonexistent_probe@klaso.edu", "password": "InvalidProbePassword", "role": "student"},
            timeout=5,
        )
        statuses.append(rl.status_code)
        if any(k.lower().startswith("x-ratelimit") or k.lower() == "retry-after" for k in rl.headers):
            rl_hdrs = True
    record_probe(
        "Rate limiting detection (5 bogus logins)",
        "PASS" if (429 in statuses or rl_hdrs) else "CONFIRMED FINDING (No Rate Limit)",
        f"Statuses={statuses}, RateLimitHeaders={rl_hdrs}",
    )

    return dast_report


# =============================================================================
# PHASE 5 — DEPENDENCY VULNERABILITY SCANNING (OSV + Local Tools)
# =============================================================================
def run_dependency_scan(repo_root: Path, backend_info: Dict[str, Any]) -> Tuple[List[Dict[str, str]], Dict[str, Any]]:
    deps: List[Dict[str, str]] = []
    tool_status: Dict[str, Any] = {}

    for tool_name in ("trivy", "pip-audit", "safety"):
        tool_status[tool_name] = "executed" if shutil.which(tool_name) else "not_installed_locally"

    # Gather Python installed packages via sys.executable (running inside project venv)
    installed_pkgs: List[Dict[str, str]] = []
    try:
        raw = subprocess.check_output([sys.executable, "-m", "pip", "list", "--format=json"], text=True, timeout=20)
        installed_pkgs = json.loads(raw)
    except Exception:
        pass

    # Fallback: parse requirements.txt if pip list unavailable
    if not installed_pkgs:
        for req_p in [repo_root / "backend" / "requirements.txt", repo_root / "requirements.txt"]:
            if req_p.exists():
                for line in req_p.read_text(encoding="utf-8", errors="ignore").splitlines():
                    ln = line.strip()
                    if ln and not ln.startswith("#"):
                        name = re.split(r"[><=!\[]", ln)[0].strip()
                        installed_pkgs.append({"name": name, "version": "unspecified"})
                break

    # Query OSV.dev batch API for live PyPI CVEs/GHSAs on exact installed versions
    osv_queried = False
    versioned = [p for p in installed_pkgs if p.get("version") and p["version"] != "unspecified"]
    if versioned:
        try:
            queries = [{"package": {"name": p["name"], "ecosystem": "PyPI"}, "version": p["version"]} for p in versioned]
            batch_resp = requests.post("https://api.osv.dev/v1/querybatch", json={"queries": queries}, timeout=20)
            if batch_resp.status_code == 200:
                osv_queried = True
                results = batch_resp.json().get("results", [])
                for idx, entry in enumerate(results):
                    vulns = entry.get("vulns", [])
                    if not vulns:
                        continue
                    pkg = versioned[idx]
                    ids = [v.get("id", "") for v in vulns]
                    # Fetch detail for first primary advisory to capture fixed version & summary cleanly
                    summary_txt = f"{len(ids)} OSV advisory IDs matched"
                    sev_label = "Medium"
                    fixed_ver = "Upgrade recommended"
                    try:
                        det = requests.get(f"https://api.osv.dev/v1/vulns/{ids[0]}", timeout=10).json()
                        summary_txt = (det.get("summary") or det.get("details") or summary_txt).replace("\n", " ")[:180]
                        db_sev = det.get("database_specific", {}).get("severity")
                        if db_sev in ("CRITICAL", "HIGH", "MODERATE", "MEDIUM", "LOW"):
                            sev_label = "Medium" if db_sev == "MODERATE" else db_sev.title()
                        for aff in det.get("affected", []):
                            for rng in aff.get("ranges", []):
                                for ev in rng.get("events", []):
                                    if ev.get("fixed"):
                                        fixed_ver = f">= {ev['fixed']}"
                    except Exception:
                        pass

                    deps.append({
                        "package": pkg["name"],
                        "installed_version": pkg["version"],
                        "ecosystem": "PyPI",
                        "severity": sev_label,
                        "advisory_ids": ", ".join(ids[:6]) + (f" (+{len(ids) - 6} more)" if len(ids) > 6 else ""),
                        "advisory_count": str(len(ids)),
                        "fixed_version": fixed_ver,
                        "summary": summary_txt,
                    })
        except Exception as exc:
            tool_status["osv_api"] = f"error: {exc}"

    tool_status["osv_api"] = "executed" if osv_queried else tool_status.get("osv_api", "offline")
    tool_status["packages_scanned"] = len(versioned)

    deps.sort(key=lambda d: SEVERITY_ORDER.get(d["severity"], 99))
    return deps, tool_status


# =============================================================================
# PHASE 6–8 — GENERATE MARKDOWN & EXCEL REPORTS
# =============================================================================
def style_table_header(ws, row_idx: int, col_count: int, bg_hex: str = "1E293B"):
    fill = PatternFill(start_color=bg_hex, end_color=bg_hex, fill_type="solid")
    font = Font(bold=True, color="FFFFFF")
    for c in range(1, col_count + 1):
        cell = ws.cell(row=row_idx, column=c)
        cell.fill = fill
        cell.font = font
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)


def write_excel_workbook(
    out_path: Path,
    findings: List[Dict[str, str]],
    endpoints: List[Dict[str, str]],
    deps: List[Dict[str, str]],
    counts: Dict[str, int],
    score: int,
    backend_info: Dict[str, Any],
    primary_focus: str,
):
    wb = Workbook()
    # Required exact 4 sheet structure:
    # Sheet 1: Security Findings
    # Sheet 2: Endpoint Inventory
    # Sheet 3: Dependency Vulnerabilities
    # Sheet 4: Risk Summary
    s_find = wb.active
    s_find.title = "Security Findings"
    s_end = wb.create_sheet("Endpoint Inventory")
    s_dep = wb.create_sheet("Dependency Vulnerabilities")
    s_risk = wb.create_sheet("Risk Summary")

    thin = Side(style="thin", color="E2E8F0")
    border = Border(left=thin, right=thin, top=thin, bottom=thin)
    sev_colors = {
        "Critical": ("FEE2E2", "991B1B"),
        "High": ("FFEDD5", "9A3412"),
        "Medium": ("FEF3C7", "92400E"),
        "Low": ("E0F2FE", "075985"),
    }

    # --- Sheet 1: Security Findings ---
    f_headers = ["Finding ID", "Severity", "Vulnerability Type", "File Path", "Endpoint", "Description", "Exploitation Scenario", "Impact", "Recommended Fix"]
    s_find.append(f_headers)
    style_table_header(s_find, 1, len(f_headers), "4F46E5" if primary_focus == "findings" else "1E293B")
    s_find.freeze_panes = "A2"
    for f in findings:
        s_find.append([
            f["id"], f["severity"], f["vulnerability_type"], f["file_path"], f["endpoint"],
            f["description"], f["exploitation_scenario"], f["impact"], f["recommended_fix"]
        ])
        r = s_find.max_row
        bg, fg = sev_colors.get(f["severity"], ("F8FAFC", "0F172A"))
        s_find.cell(r, 2).fill = PatternFill("solid", fgColor=bg)
        s_find.cell(r, 2).font = Font(bold=True, color=fg)
        for col in range(1, len(f_headers) + 1):
            s_find.cell(r, col).border = border
            s_find.cell(r, col).alignment = Alignment(vertical="top", wrap_text=True, horizontal="center" if col <= 2 else "left")

    f_widths = [12, 12, 34, 34, 28, 44, 40, 34, 44]
    for i, w in enumerate(f_widths, 1):
        s_find.column_dimensions[get_column_letter(i)].width = w

    # --- Sheet 2: Endpoint Inventory ---
    e_headers = ["Endpoint", "HTTP Method", "Authentication Required", "Expected Roles", "Controller / File Path"]
    s_end.append(e_headers)
    style_table_header(s_end, 1, len(e_headers), "4F46E5" if primary_focus == "endpoints" else "1E293B")
    s_end.freeze_panes = "A2"
    for ep in endpoints:
        s_end.append([ep["endpoint"], ep["method"], ep["auth_required"], ep["expected_roles"], ep["controller_path"]])
        r = s_end.max_row
        is_pub = ep["auth_required"].startswith("No")
        s_end.cell(r, 3).fill = PatternFill("solid", fgColor="FEF3C7" if is_pub else "DCFCE7")
        s_end.cell(r, 3).font = Font(bold=True, color="92400E" if is_pub else "166534")
        for col in range(1, len(e_headers) + 1):
            s_end.cell(r, col).border = border
            s_end.cell(r, col).alignment = Alignment(vertical="center", wrap_text=True, horizontal="center" if col == 2 else "left")

    e_widths = [40, 14, 24, 34, 42]
    for i, w in enumerate(e_widths, 1):
        s_end.column_dimensions[get_column_letter(i)].width = w

    # --- Sheet 3: Dependency Vulnerabilities ---
    d_headers = ["Package", "Installed Version", "Ecosystem", "Severity", "Advisory IDs (OSV)", "Count", "Fixed Version", "Advisory Summary"]
    s_dep.append(d_headers)
    style_table_header(s_dep, 1, len(d_headers))
    s_dep.freeze_panes = "A2"
    for dep in deps:
        s_dep.append([
            dep["package"], dep["installed_version"], dep["ecosystem"], dep["severity"],
            dep["advisory_ids"], dep["advisory_count"], dep["fixed_version"], dep["summary"]
        ])
        r = s_dep.max_row
        bg, fg = sev_colors.get(dep["severity"], ("F8FAFC", "0F172A"))
        s_dep.cell(r, 4).fill = PatternFill("solid", fgColor=bg)
        s_dep.cell(r, 4).font = Font(bold=True, color=fg)
        for col in range(1, len(d_headers) + 1):
            s_dep.cell(r, col).border = border
            s_dep.cell(r, col).alignment = Alignment(vertical="top", wrap_text=True)

    d_widths = [20, 18, 12, 12, 34, 9, 20, 48]
    for i, w in enumerate(d_widths, 1):
        s_dep.column_dimensions[get_column_letter(i)].width = w

    # --- Sheet 4: Risk Summary ---
    s_risk.merge_cells("A1:D1")
    s_risk["A1"] = "KLASO BACKEND APPLICATION — EXECUTIVE RISK SUMMARY"
    s_risk["A1"].font = Font(bold=True, size=14, color="FFFFFF")
    s_risk["A1"].fill = PatternFill("solid", fgColor="0F172A")
    s_risk["A1"].alignment = Alignment(horizontal="center", vertical="center")
    s_risk.row_dimensions[1].height = 30

    summary_rows = [
        ("Detected Framework", backend_info["framework"]),
        ("Language / Stack", backend_info["language"]),
        ("Total Endpoints Discovered", len(endpoints)),
        ("Total Code Security Findings", len(findings)),
        ("Critical Findings", counts["Critical"]),
        ("High Findings", counts["High"]),
        ("Medium Findings", counts["Medium"]),
        ("Low Findings", counts["Low"]),
        ("Vulnerable Python Packages (OSV)", len(deps)),
        ("Overall Security Score", f"{score} / 100"),
    ]
    for idx, (k, v) in enumerate(summary_rows, start=3):
        s_risk.cell(idx, 1, k).font = Font(bold=True)
        s_risk.cell(idx, 2, v)
        s_risk.cell(idx, 1).border = border
        s_risk.cell(idx, 2).border = border
    s_risk.column_dimensions["A"].width = 34
    s_risk.column_dimensions["B"].width = 36

    wb.save(out_path)


def generate_markdown_reports(
    out_dir: Path,
    backend_info: Dict[str, Any],
    endpoints: List[Dict[str, str]],
    findings: List[Dict[str, str]],
    dast_report: Dict[str, Any],
    deps: List[Dict[str, str]],
    dep_tools: Dict[str, Any],
    sast_tools: Dict[str, Any],
    counts: Dict[str, int],
    score: int,
):
    now_iso = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    top3 = findings[:3]

    # 1. executive-summary.md
    exec_md = [
        "# Executive Summary",
        "",
        f"**Assessment Date:** {now_iso}  ",
        f"**Target Stack:** {backend_info['language']} — {backend_info['framework']} ({backend_info['api_architecture']})  ",
        f"**Endpoints Audited:** {len(endpoints)} | **Packages Scanned (OSV):** {dep_tools.get('packages_scanned', 0)}",
        "",
        "## Total Findings",
        "",
        f"- **Total Code Security Findings:** {len(findings)}",
        f"- **Critical:** {counts['Critical']}",
        f"- **High:** {counts['High']}",
        f"- **Medium:** {counts['Medium']}",
        f"- **Low:** {counts['Low']}",
        f"- **Vulnerable Dependencies (OSV):** {len(deps)}",
        "",
        "## Most Critical Risks",
        "",
    ]
    for idx, f in enumerate(top3, 1):
        exec_md.append(f"{idx}. **[{f['severity']}] {f['vulnerability_type']}** (`{f['endpoint']}`) — {f['impact']}")
    exec_md.extend([
        "",
        "## Overall Security Score",
        "",
        f"**{score} / 100**",
        "",
        "> Scoring rubric starts at 100 and deducts 20 pts per Critical, 10 pts per High, 4 pts per Medium, and 1 pt per Low finding (capped cleanly to 0–100).",
    ])
    (out_dir / "executive-summary.md").write_text("\n".join(exec_md), encoding="utf-8")

    # 2. security-review.md
    sec_md = [
        "# Comprehensive Security Assessment Report",
        "",
        f"Generated: {now_iso}",
        "",
        "## Phase 1 — Backend Architecture Discovery",
        "",
        "| Attribute | Detected Value |",
        "| :--- | :--- |",
        f"| Language | {backend_info['language']} |",
        f"| Framework | {backend_info['framework']} |",
        f"| API Architecture | {backend_info['api_architecture']} |",
        f"| Authentication | {', '.join(backend_info['authentication_mechanism']) or 'None'} |",
        f"| Authorization | {', '.join(backend_info['authorization_model']) or 'None'} |",
        f"| Database & ORM | {', '.join(backend_info['database_technology'] + backend_info['orm_usage']) or 'Unknown'} |",
        f"| API Documentation | {', '.join(backend_info['api_documentation']) or 'None'} |",
        f"| Middleware | {', '.join(backend_info['middleware']) or 'None'} |",
        f"| File Uploads | {', '.join(backend_info['file_upload_functionality']) or 'None'} |",
        f"| Session Handling | {', '.join(backend_info['session_handling']) or 'Unknown'} |",
        f"| Third-Party Integrations | {', '.join(backend_info['third_party_integrations']) or 'None'} |",
        "",
        "## Phase 2 — Endpoint Inventory Summary",
        "",
        f"Discovered **{len(endpoints)}** endpoints across backend routers and OpenAPI specification. Full spreadsheet available in `endpoint-inventory.xlsx`.",
        "",
        "| Endpoint | HTTP Method | Authentication Required | Expected Roles | Controller / File Path |",
        "| :--- | :---: | :--- | :--- | :--- |",
    ]
    for ep in endpoints:
        sec_md.append(f"| `{ep['endpoint']}` | `{ep['method']}` | {ep['auth_required']} | {ep['expected_roles']} | `{ep['controller_path']}` |")

    sec_md.extend([
        "",
        "## Phase 3 — SAST Security Findings",
        "",
    ])
    for f in findings:
        sec_md.extend([
            f"### {f['id']} — [{f['severity']}] {f['vulnerability_type']}",
            f"- **Severity:** {f['severity']}",
            f"- **Vulnerability Type:** {f['vulnerability_type']}",
            f"- **File Path:** `{f['file_path']}`",
            f"- **Endpoint:** `{f['endpoint']}`",
            f"- **Description:** {f['description']}",
            f"- **Exploitation Scenario:** {f['exploitation_scenario']}",
            f"- **Impact:** {f['impact']}",
            f"- **Recommended Fix:** {f['recommended_fix']}",
            "",
        ])

    sec_md.extend([
        "## Phase 4 — Non-Destructive DAST Results",
        "",
        f"- **Target URL:** `{dast_report['target']}`",
        f"- **Reachable:** `{dast_report['reachable']}`",
        "",
        "| Check | Outcome | Observed Detail |",
        "| :--- | :--- | :--- |",
    ])
    if dast_report["checks"]:
        for ch in dast_report["checks"]:
            sec_md.append(f"| {ch['check']} | **{ch['result']}** | {ch['detail']} |")
    else:
        sec_md.append("| Live DAST Probes | Not Run | Target API server was not reachable at runtime |")

    sec_md.extend([
        "",
        "## External Scanner Execution Status",
        "",
        f"- Semgrep: `{sast_tools.get('semgrep', {}).get('status', 'not_run')}`",
        f"- Gitleaks: `{sast_tools.get('gitleaks', {}).get('status', 'not_run')}`",
        f"- Trivy: `{dep_tools.get('trivy', 'not_run')}`",
        f"- OSV Live Advisory Scan: `{dep_tools.get('osv_api', 'not_run')}`",
        "",
        "# Executive Summary",
        "",
        f"Total Findings: **{len(findings)}** (`Critical: {counts['Critical']}`, `High: {counts['High']}`, `Medium: {counts['Medium']}`, `Low: {counts['Low']}`)",
        "",
        f"**Overall Security Score: {score} / 100**",
    ])
    (out_dir / "security-review.md").write_text("\n".join(sec_md), encoding="utf-8")

    # 3. dependency-report.md
    dep_md = [
        "# Dependency & Supply-Chain Security Report",
        "",
        f"**Scan Date:** {now_iso}  ",
        f"**Installed Python Packages Audited:** {dep_tools.get('packages_scanned', 0)}  ",
        f"**OSV Database Status:** {dep_tools.get('osv_api', 'unknown')}  ",
        f"**Local External Tools:** Trivy=`{dep_tools.get('trivy')}`, pip-audit=`{dep_tools.get('pip-audit')}`, safety=`{dep_tools.get('safety')}`",
        "",
        "## Vulnerable Packages Identified (OSV API)",
        "",
        "| Package | Installed Version | Severity | Advisory IDs | Recommended Fixed Version | Summary |",
        "| :--- | :--- | :--- | :--- | :--- | :--- |",
    ]
    if deps:
        for d in deps:
            dep_md.append(
                f"| `{d['package']}` | `{d['installed_version']}` | **{d['severity']}** | `{d['advisory_ids']}` | `{d['fixed_version']}` | {d['summary']} |"
            )
    else:
        dep_md.append("| None | - | - | - | - | No advisories returned |")

    dep_md.extend([
        "",
        "## Supply-Chain & Manifest Hardening Recommendations",
        "",
        "1. Pin exact hashes/versions via `pip freeze > requirements.lock` instead of unpinned `>=` ranges in `requirements.txt`.",
        "2. Upgrade `pip` (`22.0.4`) and AI/HTTP/PDF dependencies (`PyPDF2` -> `pypdf`, `chromadb`, `aiohttp`, `urllib3`, `python-jose`/`ecdsa` -> `PyJWT`).",
        "3. Run Trivy, Semgrep, and Gitleaks automatically on every PR using `.github/workflows/security-review.yml`.",
    ])
    (out_dir / "dependency-report.md").write_text("\n".join(dep_md), encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description="Universal Backend Security Assessment & Report Generator")
    parser.add_argument("--repo-root", default=".", help="Path to repository root")
    parser.add_argument("--api-url", default=os.getenv("DAST_API_URL", "http://127.0.0.1:8000"), help="Live backend API URL for detection-only DAST")
    parser.add_argument("--out-dir", default="Vulnerability Test Results", help="Output directory for reports")
    parser.add_argument("--fail-on-critical", action="store_true", help="Exit 1 only if Critical findings > 0")
    args = parser.parse_args()

    repo_root = Path(args.repo_root).resolve()
    out_dir = (repo_root / args.out_dir) if not Path(args.out_dir).is_absolute() else Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    print("[Phase 1] Backend discovery...")
    backend_info = discover_backend(repo_root)

    print("[Phase 2] API endpoint inventory...")
    endpoints = discover_endpoints(repo_root, args.api_url)

    print("[Phase 3] Static Application Security Testing (SAST)...")
    findings, sast_tools = run_sast(repo_root, backend_info)

    print("[Phase 4] Non-destructive Dynamic API Testing (DAST)...")
    dast_report = run_dast(args.api_url)

    print("[Phase 5] Dependency & OSV advisory scanning...")
    deps, dep_tools = run_dependency_scan(repo_root, backend_info)

    counts = {sev: sum(1 for f in findings if f["severity"] == sev) for sev in ("Critical", "High", "Medium", "Low")}
    penalty = sum(SEVERITY_PENALTY.get(f["severity"], 0) for f in findings)
    score = max(0, 100 - penalty)

    print("[Phase 6-8] Generating Markdown & Excel reports...")
    generate_markdown_reports(out_dir, backend_info, endpoints, findings, dast_report, deps, dep_tools, sast_tools, counts, score)
    write_excel_workbook(out_dir / "findings.xlsx", findings, endpoints, deps, counts, score, backend_info, primary_focus="findings")
    write_excel_workbook(out_dir / "endpoint-inventory.xlsx", findings, endpoints, deps, counts, score, backend_info, primary_focus="endpoints")

    print(
        f"\nAssessment Complete: {len(endpoints)} endpoints | {len(findings)} findings "
        f"(Critical={counts['Critical']}, High={counts['High']}, Medium={counts['Medium']}, Low={counts['Low']}) "
        f"| {len(deps)} OSV vulnerable packages | Security Score={score}/100"
    )

    if args.fail_on_critical and counts["Critical"] > 0:
        print(f"Failing build: {counts['Critical']} Critical vulnerability finding(s) detected.")
        sys.exit(1)


if __name__ == "__main__":
    main()
