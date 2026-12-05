# CareerTrack AI

**CareerTrack AI** is a production-ready, full-stack personal job and internship tracking SaaS platform built for students, fresh graduates, and job seekers.

## Key Modules
- **Dashboard**: Live PostgreSQL KPI cards (Total, Monthly, Pending, Shortlisted, Interviews, Offers, Rejected, Deadlines), conversion rates, and Recharts analytics.
- **Applications Management**: Full CRUD, search, filtering, sorting, pagination, customizable stages, timestamped status history, and CSV/JSON export.
- **Drag-and-Drop Kanban Board**: Powered by `@dnd-kit/core` across 8 pipeline columns with automatic PostgreSQL persistence.
- **Calendar, Tasks & Reminders**: Interactive monthly calendar unifying interviews, assessments, deadlines, career tasks, and follow-up reminders.
- **Interviews & Assessments**: Schedule rounds (HR, Technical, Coding, Managerial, Final), prep notes, questions asked, feedback, and coding challenges.
- **Companies CRM**: Maintain target companies, recruiter contacts, career links, and associated applications.
- **Private Document Vault**: Upload PDF/DOC/DOCX resumes, cover letters, certificates, and offer letters with version tracking and authenticated private downloads.
- **Analytics & Career Goals**: Conversion funnels, weekly/monthly application velocity, response time, source performance, and progress-tracked goals.
- **Optional Gemini AI Career Assistant**: Resume analysis, JD parsing, Resume-Job compatibility scoring, interview prep, cover letter drafting, and skill-gap suggestions (strictly grounded; never fabricates experience).

## Quick Start
See [DEPLOYMENT.md](./DEPLOYMENT.md) for local setup, Docker Compose, and cloud deployment instructions (Vercel + Render/Railway + Neon/Supabase).

```bash
npm install
npm --prefix backend install
npm --prefix frontend install
npm --prefix backend run prisma:generate
npm --prefix backend run prisma:migrate
npm run dev
```
