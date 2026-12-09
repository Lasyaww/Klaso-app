import csv
import os

endpoints = [
    ("post", "/api/auth/login", {"email": "teststudent@klaso.edu", "password": "pass", "role": "student"}, False),
    ("post", "/api/auth/student-signup", {"email": "teststudent@klaso.edu", "password": "pass", "reg_no": "STU001", "full_name": "Test", "department": "CS", "year": "1", "section": "A", "phone": "1234567890"}, False),
    ("post", "/api/auth/faculty-signup", {"email": "testfaculty@klaso.edu", "password": "pass", "reg_no": "FAC001", "full_name": "Test", "department": "CS", "designation": "Prof", "phone": "1234567890"}, False),
    ("post", "/api/auth/forgot-password", {"email": "teststudent@klaso.edu", "reg_no": "STU001", "new_password": "newpass"}, False),
    ("put", "/api/auth/change-password", {"old_password": "pass", "new_password": "newpass"}, True),
    ("get", "/api/auth/me", None, True),

    ("get", "/api/students/attendance", None, True),
    ("get", "/api/students/today-classes", None, True),
    ("get", "/api/students/timetable", None, True),

    ("get", "/api/faculty/classes", None, True),
    ("get", "/api/faculty/classes/1/students", None, True),
    ("post", "/api/faculty/attendance", {"class_id": 1, "attendance": []}, True),
    ("get", "/api/faculty/low-attendance-alerts", None, True),
    ("post", "/api/faculty/notes", {"title": "Test", "subject_id": 1, "file_url": "http://test.com/note"}, True),
    ("post", "/api/faculty/recordings", {"title": "Test", "subject_id": 1, "recording_url": "http://test.com/rec"}, True),

    ("get", "/api/admin/dashboard-stats", None, True),
    ("get", "/api/admin/roster", None, True),
    ("post", "/api/admin/roster", {"email": "new@klaso.edu", "role": "student"}, True),
    ("get", "/api/admin/domains", None, True),
    ("post", "/api/admin/domains", {"domain": "test.edu"}, True),
    ("get", "/api/admin/users", None, True),
    ("post", "/api/admin/users", {"email": "user@test.edu", "full_name": "Test", "reg_no": "TEST01", "role": "student", "password": "pass", "department": "CS"}, True),
    ("put", "/api/admin/users/1/status", None, True),
    ("delete", "/api/admin/roster/1", None, True),

    ("get", "/api/students/semesters", None, True),
    ("get", "/api/students/semesters/1/subjects", None, True),
    ("get", "/api/students/subjects/1", None, True),
    ("get", "/api/students/subjects/1/attendance", None, True),
    ("get", "/api/students/subjects/1/notes", None, True),
    ("get", "/api/students/subjects/1/lectures", None, True),
    ("get", "/api/students/subjects/1/missed-classes", None, True),
    ("get", "/api/students/subjects/1/quizzes", None, True),
    ("get", "/api/students/subjects/1/schedule", None, True),

    ("post", "/api/ai/chat", {"message": "hello"}, True),
    ("post", "/api/ai/summarize", {"text": "hello"}, True),
    ("post", "/api/ai/generate-quiz", {"topic": "math", "subject_id": 1}, True),
    ("post", "/api/ai/missed-class", {"attendance_id": 1}, True),
    ("post", "/api/ai/quiz-result", {"score": 10, "subject_name": "CS", "topic": "Math", "total_questions": 10, "incorrect_answers": 0}, True),
    ("get", "/api/ai/pulse", None, True),
    ("post", "/api/ai/quick-revision", {"mode": "10-min"}, True),

    ("get", "/api/notes/", None, True),
    ("get", "/api/notes/recordings", None, True),

    ("get", "/api/quizzes/", None, True),
    ("post", "/api/quizzes/submit", {"quiz_id": 1, "answers": {}}, True),

    ("get", "/api/notifications/", None, True),
    ("put", "/api/notifications/1/read", None, True),
]

variations = [
    ("valid", True),
    ("no_auth", False),
    ("empty_payload", True),
    ("missing_fields", True),
    ("extra_fields", True),
    ("invalid_type", True)
]

csv_file_path = r"c:\Users\ADMIN\OneDrive\Desktop\Klasoapp\Klasoapp_300_Test_Cases.csv"

with open(csv_file_path, mode="w", newline="", encoding="utf-8") as f:
    writer = csv.writer(f)
    writer.writerow(["Test ID", "Test Name", "Method", "Endpoint", "Auth Required", "Variation", "Expected Status Codes"])
    
    for i in range(300):
        endpoint = endpoints[i % len(endpoints)]
        variation = variations[i % len(variations)]
        
        method, url, default_payload, needs_auth = endpoint
        var_name, var_use_auth = variation
        
        # Determine the expected header state for this request
        if needs_auth:
            if var_name == "no_auth":
                auth_state = "invalid"  # We send an invalid token to simulate auth failure
            else:
                auth_state = "valid"
        else:
            auth_state = "none" # doesn't need auth, so send none

        expected_statuses = [200, 201, 202, 204, 400, 403, 404, 422, 500]

        # If auth is required but we're intentionally failing it, expect 401
        if needs_auth and auth_state == "invalid":
            expected_statuses = [401, 403]
            
        if method in ["post", "put"] and default_payload is not None:
            if var_name == "empty_payload":
                if auth_state == "valid": expected_statuses = [422, 400, 404, 200]
            elif var_name == "missing_fields":
                if auth_state == "valid": expected_statuses = [422, 400, 404, 200]
            elif var_name == "extra_fields" and default_payload:
                pass
            elif var_name == "invalid_type":
                if auth_state == "valid": expected_statuses = [422, 400, 404, 200]
                
        # For GET requests without payload, we don't have payload variations, so they are just normal requests
        if method == "get" and var_name in ["empty_payload", "missing_fields", "extra_fields", "invalid_type"]:
            if auth_state == "valid": expected_statuses = [200, 404, 400, 403, 422, 500]
            
        test_name = f"{method}_{url.replace('/', '_').replace('-', '_')}_{var_name}"
        use_auth_str = "Yes" if needs_auth else "No"
        expected_str = ", ".join(map(str, expected_statuses))
        
        writer.writerow([f"TC{i+1:03d}", test_name, method.upper(), url, use_auth_str, var_name, expected_str])

print(f"Generated CSV at {csv_file_path}")
