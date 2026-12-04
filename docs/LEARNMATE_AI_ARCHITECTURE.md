# LearnMate AI — System Architecture Reference

This document provides a visual and structural reference for the **LearnMate AI** production architecture, database entity relationships, and AI/authentication request flows.

---

## 1. High-Level Deployment & System Architecture

```mermaid
flowchart TB
    subgraph Clients["Client Browsers"]
        STU["Student Web / Mobile"]
        TCH["Teacher Web / Mobile"]
    end

    subgraph Vercel["Vercel — Frontend SPA"]
        REACT["React 19 + TypeScript + Vite"]
        APICLIENT["services/api.ts (credentials: include, X-XSRF-TOKEN)"]
        PROXY["vercel.json (/backend/* -> Render)"]
        REACT --> APICLIENT --> PROXY
    end

    subgraph Render["Render — Laravel 13 Docker Container"]
        SANCTUM["Sanctum Stateful Auth + CSRF + EnsureRole + Throttling"]
        CONTROLLERS["Controllers: StudyMaterial, ClassroomMaterial, TeacherQuiz, StudentAssignedQuiz, AiLearning, Notification, Pet, Reward"]
        EXTRACTOR["MaterialTextExtractor (PDF / DOCX / PPTX / TXT)"]
        GEMINI["Gemini Service (GEMINI_API_KEY & GEMINI_CHATBOT_API_KEY)"]
        NOTIF["NotificationService (Active Enrollment Filtering)"]
        STORAGE["Private Disk (storage/app/private)"]

        SANCTUM --> CONTROLLERS
        CONTROLLERS --> EXTRACTOR
        CONTROLLERS --> GEMINI
        CONTROLLERS --> NOTIF
        CONTROLLERS --> STORAGE
    end

    subgraph Railway["Railway — MySQL"]
        MYSQL[("users, pets, subjects, study_materials, flashcards, generated_quizzes, learning_sessions, learning_activities, reward_claims, pet_cosmetics, classrooms, classroom_enrollments, classroom_materials, assignments, assignment_submissions, notifications, sessions, cache")]
    end

    subgraph Google["External Google APIs"]
        GENAI["Google Gemini API (v1beta generateContent)"]
        OAUTH["Google OAuth 2.0 (Socialite)"]
    end

    STU --> REACT
    TCH --> REACT
    PROXY -->|"HTTPS"| SANCTUM
    CONTROLLERS --> MYSQL
    NOTIF --> MYSQL
    GEMINI -->|"JSON Schema"| GENAI
    SANCTUM -->|"OAuth"| OAUTH
```

---

## 2. Database Entity Relationship Overview

```mermaid
erDiagram
    users ||--o| pets : owns
    users ||--o{ subjects : creates
    users ||--o{ study_materials : uploads
    subjects ||--o{ study_materials : categorizes
    users ||--o{ flashcards : owns
    users ||--o{ generated_quizzes : creates
    users ||--o{ learning_sessions : attempts
    users ||--o{ learning_activities : logs
    users ||--o{ reward_claims : claims
    users ||--o{ pet_cosmetics : unlocks
    users ||--o{ classrooms : teaches
    classrooms ||--o{ classroom_enrollments : has
    users ||--o{ classroom_enrollments : enrolls
    classrooms ||--o{ classroom_materials : contains
    classrooms ||--o{ assignments : assigns
    classroom_materials ||--o{ assignments : backs
    generated_quizzes ||--o{ assignments : powers
    assignments ||--o{ learning_sessions : tracks
    users ||--o{ notifications : receives
```

---

## 3. Authentication & Same-Origin Rewrite Flow
1. The frontend calls `GET /backend/sanctum/csrf-cookie` (`VITE_API_URL=/backend`).
2. Vercel rewrites `/backend/*` to `https://learnmate-ai-fo15.onrender.com/*`, keeping cookies and `XSRF-TOKEN` on the Vercel origin.
3. On login/registration (`POST /backend/login`, `POST /backend/register`) or Google OAuth (`/backend/auth/google/redirect` → `/backend/auth/google/callback`), Laravel creates a database-backed session (`sessions` table) and regenerates the session ID.
4. All `/api/*` endpoints require `auth:sanctum`, with teacher routes additionally gated by `role:teacher` and student classroom/quiz routes gated by `role:student`.

---

## 4. Document Processing & AI Key Separation
- **Text Extraction:** `MaterialTextExtractor` validates MIME types via `finfo`, parses PDFs in an isolated child process (`scripts/extract-pdf.php` using `smalot/pdfparser`), and parses `.docx`/`.pptx` via `ZipArchive` + `phpoffice/phpword` / `phpoffice/phppresentation`. Extracted plain text (up to 1 MB) is stored in `study_materials.content` or `classroom_materials.extracted_text`.
- **AI Key Separation:**
  - `POST /api/ai/assistant` → uses `GEMINI_CHATBOT_API_KEY`.
  - `POST /api/ai/explain`, `POST /api/ai/quizzes`, `POST /api/ai/flashcards`, `POST /api/study-materials/{material}/ocr`, and `TeacherQuizGenerator` → use `GEMINI_API_KEY`.
