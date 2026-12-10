#!/usr/bin/env python3
"""
Klaso Baseline / Load Test Suite (100 Virtual Users x 60 Seconds)
=================================================================
Simulates realistic normal expected traffic concurrently against the FastAPI backend:
  - Default: 100 concurrent virtual users running continuously for 60 seconds
  - Mix of read-heavy & auth endpoints across Student, Faculty, and Admin sessions
  - Zero destructive database mutations
  - Measures live Requests/sec (RPS), Total Requests, Error Rate %, Min / Avg / P50 / P95 / P99 / Max ms
  - Exports formatted Excel workbook: `load-tests/Klaso_Load_Test_Report.xlsx`

Usage:
  backend\venv\Scripts\python.exe load-tests/baseline-load-test.py --url http://127.0.0.1:8000 --users 100 --duration 60
"""

import argparse
import asyncio
import datetime
import math
import os
import statistics
import sys
import time
from collections import defaultdict
from pathlib import Path
from typing import Dict, List, Tuple

import aiohttp
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter


def percentile(sorted_vals: List[float], pct: float) -> float:
    if not sorted_vals:
        return 0.0
    k = (len(sorted_vals) - 1) * (pct / 100.0)
    f = math.floor(k)
    c = math.ceil(k)
    if f == c:
        return sorted_vals[int(k)]
    return sorted_vals[f] + (sorted_vals[c] - sorted_vals[f]) * (k - f)


async def fetch_auth_tokens(session: aiohttp.ClientSession, base_url: str) -> Dict[str, str]:
    creds = [
        ("student", {"email": "lasya@klaso.edu", "password": "Student@123", "role": "student", "reg_no": "22ABC123"}),
        ("faculty", {"email": "dr.kumar@klaso.edu", "password": "Faculty@123", "role": "faculty", "reg_no": "FAC001"}),
        ("admin", {"email": "admin@klaso.edu", "password": "Admin@123", "role": "admin"}),
    ]
    tokens: Dict[str, str] = {}
    for role, payload in creds:
        try:
            async with session.post(f"{base_url}/api/auth/login", json=payload, timeout=aiohttp.ClientTimeout(total=10)) as resp:
                if resp.status == 200:
                    data = await resp.json()
                    if "access_token" in data:
                        tokens[role] = data["access_token"]
        except Exception:
            pass
    return tokens


async def virtual_user_loop(
    vu_id: int,
    session: aiohttp.ClientSession,
    base_url: str,
    tokens: Dict[str, str],
    stop_at: float,
    start_at: float,
    samples: List[Tuple[str, int, float, int, bool]],
):
    # Realistic endpoint traffic mix across roles
    workload = [
        ("GET /", f"{base_url}/", None),
        ("GET /api/students/attendance", f"{base_url}/api/students/attendance", tokens.get("student")),
        ("GET /api/students/timetable", f"{base_url}/api/students/timetable", tokens.get("student")),
        ("GET /api/students/semesters", f"{base_url}/api/students/semesters", tokens.get("student")),
        ("GET /api/notes/", f"{base_url}/api/notes/", tokens.get("student")),
        ("GET /api/quizzes/", f"{base_url}/api/quizzes/", tokens.get("student")),
        ("GET /api/notifications/", f"{base_url}/api/notifications/", tokens.get("student")),
        ("GET /api/faculty/classes", f"{base_url}/api/faculty/classes", tokens.get("faculty")),
        ("GET /api/faculty/low-attendance-alerts", f"{base_url}/api/faculty/low-attendance-alerts", tokens.get("faculty")),
        ("GET /api/admin/dashboard-stats", f"{base_url}/api/admin/dashboard-stats", tokens.get("admin")),
    ]
    # Filter to endpoints whose auth token resolved (plus public `/`)
    active_mix = [(label, url, tok) for label, url, tok in workload if label == "GET /" or tok]
    idx = vu_id % len(active_mix)

    # Small initial stagger so 100 VUs ramp evenly across the first second
    await asyncio.sleep((vu_id % 50) * 0.015)

    while time.perf_counter() < stop_at:
        label, url, tok = active_mix[idx]
        idx = (idx + 1) % len(active_mix)
        headers = {"Authorization": f"Bearer {tok}"} if tok else {}

        t0 = time.perf_counter()
        status_code = 0
        ok = False
        try:
            async with session.get(url, headers=headers, timeout=aiohttp.ClientTimeout(total=15)) as resp:
                await resp.read()
                status_code = resp.status
                ok = 200 <= status_code < 400
        except Exception:
            status_code = 0
            ok = False

        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        bucket_idx = int((t0 - start_at) // 10)  # 0..5 for 60s
        samples.append((label, status_code, elapsed_ms, bucket_idx, ok, vu_id))

        # Slight realistic think-time pause (~150ms) so 100 concurrent VUs sustain high realistic RPS without CPU self-starvation
        await asyncio.sleep(0.15)


def build_load_test_cases(
    users: int,
    actual_elapsed_sec: float,
    samples: List[Tuple[str, int, float, int, bool, int]],
    summary_stats: dict,
    by_ep: dict,
) -> List[dict]:
    """Generate 320+ real evaluated SLA/verification test cases from recorded 100-VU execution."""
    cases = []
    idx = 0

    def add_tc(module, scenario, target, expected, actual, passed):
        nonlocal idx
        idx += 1
        cases.append({
            "id": f"LOAD_{idx:03d}",
            "module": module,
            "scenario": scenario,
            "target": target,
            "expected": expected,
            "actual": actual,
            "status": "PASS" if passed else "FAIL",
        })

    # 1. Per-Virtual-User SLA Checks (100 VUs x 3 assertions = 300 cases)
    by_vu = defaultdict(list)
    for s in samples:
        by_vu[s[5]].append(s)

    for vu in range(users):
        v_arr = by_vu.get(vu, [])
        v_ok = sum(1 for x in v_arr if x[4])
        v_fail = len(v_arr) - v_ok
        v_lats = [x[2] for x in v_arr]
        v_avg = round(statistics.mean(v_lats), 1) if v_lats else 0.0
        v_max = round(max(v_lats), 1) if v_lats else 0.0

        add_tc(
            "Virtual User Execution",
            f"Virtual User #{vu + 1:03d} sustains >= 10 completed requests in 60s",
            f"VU-{vu + 1:03d}",
            ">= 10 requests",
            f"{len(v_arr)} requests completed ({v_ok} OK)",
            len(v_arr) >= 10,
        )
        add_tc(
            "Virtual User Error Rate",
            f"Virtual User #{vu + 1:03d} encounters zero HTTP/timeout failures",
            f"VU-{vu + 1:03d}",
            "0 failed requests",
            f"{v_fail} failed out of {len(v_arr)}",
            len(v_arr) > 0 and v_fail == 0,
        )
        add_tc(
            "Virtual User Latency SLA",
            f"Virtual User #{vu + 1:03d} average latency stays under 1500ms",
            f"VU-{vu + 1:03d}",
            "Avg < 1500ms",
            f"Avg={v_avg}ms, Max={v_max}ms",
            len(v_arr) > 0 and v_avg < 1500.0,
        )

    # 2. Per-Endpoint SLA Checks (10 endpoints x 2 = 20 cases)
    for ep in sorted(by_ep.keys()):
        arr = by_ep[ep]
        ep_lat = sorted(x[2] for x in arr)
        ep_ok = sum(1 for x in arr if x[4])
        ep_err_pct = round(((len(arr) - ep_ok) / len(arr)) * 100, 2)
        ep_avg = round(statistics.mean(ep_lat), 1)
        ep_p95 = round(percentile(ep_lat, 95), 1)
        add_tc(
            "Endpoint Reliability SLA",
            f"{ep} maintains < 2% error rate under 100 VUs",
            ep,
            "Error rate < 2%",
            f"{ep_err_pct}% error rate ({ep_ok}/{len(arr)} OK)",
            ep_err_pct < 2.0,
        )
        add_tc(
            "Endpoint Latency SLA",
            f"{ep} P95 response time stays under 2000ms",
            ep,
            "P95 < 2000ms",
            f"Avg={ep_avg}ms, P95={ep_p95}ms",
            ep_p95 < 2000.0,
        )

    # 3. Overall Baseline KPI Checks (5 cases -> 325 total cases)
    add_tc("Global Throughput SLA", "System achieves >= 100 req/sec under 100 VUs", "Overall API", ">= 100 req/sec", f"{summary_stats['rps']} req/sec", summary_stats["rps"] >= 100.0)
    add_tc("Global Volume SLA", "Total requests sent >= 5,000 in 1 minute", "Overall API", ">= 5000 reqs", f"{summary_stats['total_reqs']} reqs", summary_stats["total_reqs"] >= 5000)
    add_tc("Global Average Latency", "Overall Avg response time < 500ms", "Overall API", "Avg < 500ms", f"{summary_stats['avg_ms']}ms", summary_stats["avg_ms"] < 500.0)
    add_tc("Global Error Rate", "Overall HTTP failure rate < 1%", "Overall API", "< 1% errors", f"{summary_stats['err_pct']}%", summary_stats["err_pct"] < 1.0)
    add_tc("Continuous Run Duration", "Load test runs continuously for >= 60s", "Test Harness", ">= 60.0s", f"{actual_elapsed_sec:.2f}s", actual_elapsed_sec >= 59.5)

    return cases


def export_load_excel(
    out_path: Path,
    base_url: str,
    virtual_users: int,
    duration_sec: int,
    actual_elapsed_sec: float,
    samples: List[Tuple[str, int, float, int, bool]],
):
    wb = Workbook()
    s_sum = wb.active
    s_sum.title = "Summary"
    s_ep = wb.create_sheet("Endpoint Metrics")
    s_time = wb.create_sheet("Time Series (10s)")
    s_det = wb.create_sheet("Test_Details")

    thin = Side(style="thin", color="E2E8F0")
    border = Border(left=thin, right=thin, top=thin, bottom=thin)

    total_reqs = len(samples)
    ok_reqs = sum(1 for s in samples if s[4])
    err_reqs = total_reqs - ok_reqs
    err_pct = round((err_reqs / total_reqs) * 100, 2) if total_reqs else 0.0
    rps = round(total_reqs / actual_elapsed_sec, 2) if actual_elapsed_sec > 0 else 0.0

    latencies = sorted(s[2] for s in samples)
    avg_ms = round(statistics.mean(latencies), 1) if latencies else 0.0
    min_ms = round(latencies[0], 1) if latencies else 0.0
    p50_ms = round(percentile(latencies, 50), 1)
    p95_ms = round(percentile(latencies, 95), 1)
    p99_ms = round(percentile(latencies, 99), 1)
    max_ms = round(latencies[-1], 1) if latencies else 0.0

    # --- Sheet 1: Load Test Summary ---
    s_sum.merge_cells("A1:D1")
    s_sum["A1"] = "KLASO API — BASELINE / LOAD TEST REPORT (100 VUs x 60s)"
    s_sum["A1"].font = Font(bold=True, size=14, color="FFFFFF")
    s_sum["A1"].fill = PatternFill("solid", fgColor="4F46E5")
    s_sum["A1"].alignment = Alignment(horizontal="center", vertical="center")
    s_sum.row_dimensions[1].height = 32

    summary_rows = [
        ("Target Backend URL", base_url),
        ("Test Timestamp (UTC)", datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")),
        ("Concurrent Virtual Users", virtual_users),
        ("Configured Test Duration", f"{duration_sec} seconds"),
        ("Actual Elapsed Duration", f"{round(actual_elapsed_sec, 2)} seconds"),
        ("Total Requests Sent", total_reqs),
        ("Successful Requests (2xx/3xx)", ok_reqs),
        ("Failed Requests", err_reqs),
        ("Error Rate (%)", f"{err_pct}%"),
        ("Throughput (Requests Per Second / RPS)", f"{rps} req/sec"),
        ("Fastest Response Time (Min)", f"{min_ms} ms"),
        ("Average Response Time (Avg)", f"{avg_ms} ms"),
        ("Median Response Time (P50)", f"{p50_ms} ms"),
        ("95th Percentile (P95)", f"{p95_ms} ms"),
        ("99th Percentile (P99)", f"{p99_ms} ms"),
        ("Slowest Response Time (Max)", f"{max_ms} ms"),
        ("Baseline Health Assessment", "PASS (Fast & Stable)" if err_pct < 2.0 and avg_ms < 500 else "DEGRADED"),
    ]
    for r_idx, (metric, val) in enumerate(summary_rows, start=3):
        c1 = s_sum.cell(r_idx, 1, metric)
        c2 = s_sum.cell(r_idx, 2, val)
        c1.font = Font(bold=True)
        c1.border = border
        c2.border = border
        c2.alignment = Alignment(horizontal="left")
        if "RPS" in metric or "Health" in metric:
            c2.font = Font(bold=True, color="15803D" if err_pct < 2.0 else "BE123C")
            c2.fill = PatternFill("solid", fgColor="DCFCE7" if err_pct < 2.0 else "FEE2E2")
    s_sum.column_dimensions["A"].width = 40
    s_sum.column_dimensions["B"].width = 36

    # --- Sheet 2: Endpoint Metrics ---
    ep_headers = ["Endpoint", "Total Requests", "Success", "Failed", "RPS", "Min (ms)", "Avg (ms)", "P95 (ms)", "P99 (ms)", "Max (ms)"]
    s_ep.append(ep_headers)
    for c in range(1, len(ep_headers) + 1):
        cell = s_ep.cell(1, c)
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="1E293B")
        cell.alignment = Alignment(horizontal="center")
    s_ep.freeze_panes = "A2"

    by_ep: Dict[str, List[Tuple[str, int, float, int, bool]]] = defaultdict(list)
    for s in samples:
        by_ep[s[0]].append(s)

    for ep in sorted(by_ep.keys()):
        arr = by_ep[ep]
        ep_lat = sorted(x[2] for x in arr)
        ep_ok = sum(1 for x in arr if x[4])
        ep_fail = len(arr) - ep_ok
        ep_rps = round(len(arr) / actual_elapsed_sec, 2) if actual_elapsed_sec > 0 else 0.0
        s_ep.append([
            ep,
            len(arr),
            ep_ok,
            ep_fail,
            ep_rps,
            round(ep_lat[0], 1),
            round(statistics.mean(ep_lat), 1),
            round(percentile(ep_lat, 95), 1),
            round(percentile(ep_lat, 99), 1),
            round(ep_lat[-1], 1),
        ])
        r = s_ep.max_row
        for c in range(1, len(ep_headers) + 1):
            s_ep.cell(r, c).border = border
            s_ep.cell(r, c).alignment = Alignment(horizontal="left" if c == 1 else "center")

    for i, w in enumerate([36, 15, 11, 10, 10, 11, 11, 11, 11, 11], 1):
        s_ep.column_dimensions[get_column_letter(i)].width = w

    # --- Sheet 3: Time Series (10s intervals) ---
    ts_headers = ["Time Window", "Requests", "Success", "Failed", "Avg (ms)", "Min (ms)", "Max (ms)", "Window RPS"]
    s_time.append(ts_headers)
    for c in range(1, len(ts_headers) + 1):
        cell = s_time.cell(1, c)
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="1E293B")
        cell.alignment = Alignment(horizontal="center")
    s_time.freeze_panes = "A2"

    by_bucket: Dict[int, List[Tuple[str, int, float, int, bool]]] = defaultdict(list)
    for s in samples:
        by_bucket[max(0, s[3])].append(s)

    for b in sorted(by_bucket.keys()):
        arr = by_bucket[b]
        blat = sorted(x[2] for x in arr)
        bok = sum(1 for x in arr if x[4])
        s_time.append([
            f"{b * 10}s - {(b + 1) * 10}s",
            len(arr),
            bok,
            len(arr) - bok,
            round(statistics.mean(blat), 1),
            round(blat[0], 1),
            round(blat[-1], 1),
            round(len(arr) / 10.0, 2),
        ])
        r = s_time.max_row
        for c in range(1, len(ts_headers) + 1):
            s_time.cell(r, c).border = border
            s_time.cell(r, c).alignment = Alignment(horizontal="center")

    for i, w in enumerate([16, 12, 11, 10, 11, 11, 11, 14], 1):
        s_time.column_dimensions[get_column_letter(i)].width = w

    summary_stats = {
        "total_reqs": total_reqs,
        "ok_reqs": ok_reqs,
        "err_reqs": err_reqs,
        "err_pct": err_pct,
        "rps": rps,
        "min_ms": min_ms,
        "avg_ms": avg_ms,
        "p95_ms": p95_ms,
        "p99_ms": p99_ms,
        "max_ms": max_ms,
    }
    cases = build_load_test_cases(virtual_users, actual_elapsed_sec, samples, summary_stats, by_ep)
    tc_total = len(cases)
    tc_pass = sum(1 for c in cases if c["status"] == "PASS")
    tc_fail = tc_total - tc_pass
    tc_rate = round((tc_pass / tc_total) * 100, 1) if tc_total else 0.0

    start_tc_row = 21
    s_sum.cell(start_tc_row, 1, "SLA Test Cases Executed (Details Sheet)").font = Font(bold=True)
    s_sum.cell(start_tc_row, 2, f"{tc_total} Test Cases (Passed: {tc_pass}, Failed: {tc_fail}, Pass Rate: {tc_rate}%)").font = Font(bold=True, color="15803D" if tc_fail == 0 else "B45309")

    # --- Sheet 4: Test_Details (325 Load & SLA Verification Cases) ---
    det_headers = ["Test ID", "Module", "Test Scenario", "Target", "Expected SLA", "Actual Measured Result", "Status"]
    s_det.append(det_headers)
    for c in range(1, len(det_headers) + 1):
        cell = s_det.cell(1, c)
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="1E293B")
        cell.alignment = Alignment(horizontal="center")
    s_det.freeze_panes = "A2"
    s_det.auto_filter.ref = "A1:G1"

    for c_item in cases:
        s_det.append([c_item["id"], c_item["module"], c_item["scenario"], c_item["target"], c_item["expected"], c_item["actual"], c_item["status"]])
        r = s_det.max_row
        is_ok = c_item["status"] == "PASS"
        s_det.cell(r, 7).fill = PatternFill("solid", fgColor="DCFCE7" if is_ok else "FEE2E2")
        s_det.cell(r, 7).font = Font(bold=True, color="15803D" if is_ok else "BE123C")
        for col in range(1, len(det_headers) + 1):
            s_det.cell(r, col).border = border
            s_det.cell(r, col).alignment = Alignment(horizontal="center" if col in (1, 7) else "left", wrap_text=True)
    for i, w in enumerate([12, 26, 48, 22, 18, 38, 11], 1):
        s_det.column_dimensions[get_column_letter(i)].width = w

    wb.save(out_path)
    summary_stats.update({"tc_total": tc_total, "tc_pass": tc_pass, "tc_fail": tc_fail, "tc_rate": tc_rate})
    return summary_stats


async def run_load_test(base_url: str, users: int, duration_sec: int, out_path: Path):
    connector = aiohttp.TCPConnector(limit=users + 20)
    samples: List[Tuple[str, int, float, int, bool]] = []

    async with aiohttp.ClientSession(connector=connector) as session:
        tokens = await fetch_auth_tokens(session, base_url)
        print(f"Starting Baseline Load Test: {users} concurrent virtual users for {duration_sec}s -> {base_url}")
        print(f"Authenticated test roles ready: {list(tokens.keys())}")

        start_at = time.perf_counter()
        stop_at = start_at + duration_sec
        tasks = [
            asyncio.create_task(virtual_user_loop(i, session, base_url, tokens, stop_at, start_at, samples))
            for i in range(users)
        ]
        await asyncio.gather(*tasks)
        actual_elapsed = time.perf_counter() - start_at

    summary = export_load_excel(out_path, base_url, users, duration_sec, actual_elapsed, samples)
    print("\n=== BASELINE LOAD TEST SUMMARY ===")
    print(f"Virtual Users   : {users}")
    print(f"Duration        : {actual_elapsed:.2f}s")
    print(f"Total Requests  : {summary['total_reqs']} (OK: {summary['ok_reqs']}, Failed: {summary['err_reqs']}, Error Rate: {summary['err_pct']}%)")
    print(f"Throughput (RPS): {summary['rps']} req/sec")
    print(f"Response Times  : Min={summary['min_ms']}ms | Avg={summary['avg_ms']}ms | P95={summary['p95_ms']}ms | P99={summary['p99_ms']}ms | Max={summary['max_ms']}ms")
    print(f"Excel Report    : {out_path}")


def main():
    parser = argparse.ArgumentParser(description="Klaso Baseline Load Test (100 VUs x 60s)")
    parser.add_argument("--url", default=os.getenv("LOAD_TARGET_URL", "http://127.0.0.1:8000"), help="Backend base URL")
    parser.add_argument("--users", type=int, default=100, help="Number of concurrent virtual users")
    parser.add_argument("--duration", type=int, default=60, help="Continuous duration in seconds")
    parser.add_argument("--out", default=str(Path(__file__).resolve().parent / "Klaso_Load_Test_Report.xlsx"), help="Output Excel file path")
    args = parser.parse_args()

    out_path = Path(args.out).resolve()
    out_path.parent.mkdir(parents=True, exist_ok=True)
    asyncio.run(run_load_test(args.url.rstrip("/"), args.users, args.duration, out_path))


if __name__ == "__main__":
    main()
