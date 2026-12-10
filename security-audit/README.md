# Klaso Security Assessment Toolkit & DevSecOps Automation

This directory provides the reusable, framework-agnostic security scanner and report generator (`scanner.py`) plus generated compliance/student-friendly outputs inside `Vulnerability Test Results/`.

## Components

- `security-audit/scanner.py` — Universal multi-phase security assessment runner:
  1. **Backend Discovery** (auto-detects FastAPI, Django, Flask, Express, NestJS, Spring Boot, Go, Rails, Laravel, ASP.NET).
  2. **API Endpoint Discovery** (OpenAPI + static router AST/pattern scan).
  3. **SAST Code Analysis** (Authentication, RBAC/IDOR, File Uploads, CORS, Crypto, Rate Limiting, Headers, Session Management).
  4. **Detection-Only DAST** (Non-destructive live HTTP auth, JWT validation, CORS preflight reflection, security header & throttling probes).
  5. **Dependency & OSV Vulnerability Scan** (Queries live `api.osv.dev` advisories + invokes Semgrep/Trivy/Gitleaks/pip-audit when installed).
  6. **Markdown & Excel Reports** (`Vulnerability Test Results/`).
- `.github/workflows/security-review.yml` — Automated GitHub Actions DevSecOps workflow triggering on `push`, `pull_request`, and `workflow_dispatch` (fails build **only** on Critical vulnerabilities).

## Quick Local Run

```bash
# Ensure dependencies (requests, openpyxl) are available
backend\venv\Scripts\python.exe security-audit/scanner.py --repo-root . --api-url http://127.0.0.1:8000
```

Add `--fail-on-critical` in CI/CD pipelines to exit non-zero when Critical findings > 0.

## Outputs (`Vulnerability Test Results/`)

- `security-review.md` — Full technical findings, DAST observations, endpoint inventory, and fixes
- `executive-summary.md` — Severity breakdown, top critical risks, and overall `/100` score
- `dependency-report.md` — Vulnerable packages, OSV advisory IDs, and fixed versions
- `endpoint-inventory.xlsx` & `findings.xlsx` — Multi-sheet Excel workbooks (`Security Findings`, `Endpoint Inventory`, `Dependency Vulnerabilities`, `Risk Summary`)
