# Klaso — Smart Student Attendance & Missed Class Recovery App

Klaso is a full-stack Student Attendance Management System with role-based dashboards (**Student**, **Faculty**, and **Admin**) and an AI-powered **Missed Class Recovery Assistant** powered by Groq and ChromaDB.

## Tech Stack
- **Backend:** Python, FastAPI, SQLAlchemy, SQLite, JWT + bcrypt, Groq API, ChromaDB
- **Frontend:** React 18, Vite, React Router, Axios

---

## First-Time Setup

### 1. Configure Environment Variables
Copy `.env.example` into `backend/.env` and add your Groq API key:
```bash
cp .env.example backend/.env
```
Open `backend/.env` and set:
- `SECRET_KEY` — any long random secret string for JWT signing
- `GROQ_API_KEY` — your Groq API key from https://console.groq.com

### 2. Install Backend Dependencies
```powershell
cd backend
python -m venv venv
.\venv\Scripts\activate
pip install -r requirements.txt
```

### 3. Install Frontend Dependencies
```powershell
cd frontend
npm install
```

---

## How to Run the App

Open **two terminals** from the project root:

**Terminal 1 — Start the Backend (FastAPI):**
```powershell
cd backend
.\venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```
- API Docs: http://127.0.0.1:8000/docs

**Terminal 2 — Start the Frontend (React + Vite):**
```powershell
cd frontend
npm run dev
```
- Web App: http://localhost:5173

> On first launch with an empty database, Klaso automatically initializes SQLite tables and seeds default Student, Faculty, and Admin accounts. You can also run `backend\seed_demo.py` to generate a standalone 30-day demo dataset.

---

## Default Demo Accounts

| Role | Email | ID / Reg No | Password |
| :--- | :--- | :--- | :--- |
| **Student** | `lasya@klaso.edu` | `22ABC123` | `Student@123` |
| **Faculty** | `dr.kumar@klaso.edu` | `FAC001` | `Faculty@123` |
| **Admin** | `admin@klaso.edu` | `ADM001` | `Admin@123` |
