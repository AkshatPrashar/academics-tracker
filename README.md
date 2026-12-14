# Pathway

A checklist-style self-learning platform for a college. Teachers publish courses split into
modules (VTU style, five per course) and topics. Students enrol, work through the checklist,
tick topics off, and check themselves with a quiz at the end of each module. Teachers see who
is where, who is falling behind, and where students get stuck. A leaderboard keeps it moving.

Stack: React 19 + Vite + Tailwind 4 (client) · Express 5 + Mongoose 8 (server) · MongoDB.
Deployed as a static site on Vercel and a Node service on Render, with MongoDB Atlas.

## Run it locally

Requirements: Node 20 or newer. No MongoDB install needed: with `MONGO_URI` unset the server
starts an embedded MongoDB and keeps its data in `server/.data/` between restarts.

```bash
npm install
npm run seed      # demo institution, users, five courses, simulated progress
npm run dev       # API on http://localhost:4000, app on http://localhost:5173
```

Sign in with any of these (the login page has one-click buttons for them in development):

| Role    | Email                     | Password    |
| ------- | ------------------------- | ----------- |
| Admin   | admin@demo.edu            | Admin@123   |
| Teacher | priya.raman@demo.edu      | Teacher@123 |
| Teacher | ramesh.iyengar@demo.edu   | Teacher@123 |
| Student | aarav.sharma@demo.edu     | Student@123 |

Every seeded student is `firstname.lastname@demo.edu` with `Student@123`.

```bash
npm test          # server tests: progress engine, syllabus parser, and the API end to end
npm run build     # production build of the client into client/dist
```

To use a real MongoDB instead of the embedded one, copy `server/.env.example` to `server/.env`
and set `MONGO_URI`.

## How it works

**Roles.** `admin` creates and removes accounts (singly or by CSV), `teacher` designs and
publishes courses and reads cohort analytics, `student` enrols and learns. There is no public
sign-up. New accounts get a temporary password and must change it at first sign-in.

**Courses.** A course has stages (shown as modules) and each stage has substages (topics). A
topic links to material: web links, docs, articles, YouTube videos (played in-app), LeetCode
problems, or PDFs uploaded by the teacher (stored in MongoDB GridFS, viewed in-app). A stage
may end with a multiple-choice quiz. Courses move draft → published → archived; only published
courses are visible to students. A teacher can paste a syllabus and the importer turns it into
modules and topics.

**Progress rules** (see `server/src/lib/progress.js`, which is unit-tested):

- Ticking a topic is manual, reversible and in any order.
- A module is complete when every required topic is ticked and, if it has a quiz, the quiz has
  been attempted at least once. The score never gates anything.
- Optional topics never block completion but still earn points.
- Course percent counts units: each required topic and each module quiz is one unit.
- Points: 10 per topic ticked, up to 50 per quiz (best score ÷ 2), 25 per module completed.

**Analytics** are computed per course from enrolments: module funnel (started vs completed),
per-topic completion rates, quiz attempt rates and average best scores, a "where students are
right now" list built from each student's next item, and a "falling behind" list (inactive 14+
days, or bottom quartile when meaningfully below the average). Filter by year and section.

**Leaderboard.** Top ten per course and overall, plus the viewer's own rank.

**Tenancy.** Every document carries an `institutionId` and the seed creates one institution, so
adding more colleges later is a data change, not a schema change.

## Repository layout

```
client/            React app (Vite). Deployed to Vercel with root directory = client.
  src/pages/       student/, teacher/, admin/ pages plus Login, Leaderboard, Profile
  src/components/  ui.jsx (design system), Layout.jsx (shell), Resources.jsx (viewer)
  src/lib/         api.js, auth.jsx, queries.js, toast.jsx, utils.js
server/            Express API. Deployed to Render with root directory = server.
  src/models/      Institution, User, Course (stages/substages/quiz embedded), Enrollment, QuizAttempt
  src/routes/      auth, users, admin, courses (incl. quizzes, analytics), files, me, teacher, leaderboard
  src/lib/         progress.js (rules), analytics.js, leaderboard.js, syllabus.js, users-csv.js
  seed/            seed.js + data/ (five VTU-style demo courses)
  tests/           node:test + supertest against an in-memory MongoDB
```

## API overview

All routes are under `/api` and, except `POST /api/auth/login`, need `Authorization: Bearer <jwt>`.

| Area        | Routes |
| ----------- | ------ |
| Auth        | `POST /auth/login`, `GET /auth/me`, `POST /auth/change-password` |
| Admin       | `GET/POST /users`, `POST /users/import`, `PATCH/DELETE /users/:id`, `POST /users/:id/reset-password`, `GET /admin/stats` |
| Courses     | `GET/POST /courses`, `GET/PATCH/DELETE /courses/:id`, `PUT /courses/:id/structure`, `POST /courses/:id/{publish,unpublish,archive,import,preview-import}` |
| Learning    | `POST/DELETE /courses/:id/enroll`, `PUT /courses/:id/substages/:substageId`, `GET /courses/:id/quiz/:stageId`, `POST /courses/:id/quiz/:stageId/attempts` |
| Insight     | `GET /courses/:id/analytics?year&section`, `GET /courses/:id/students/:studentId`, `GET /courses/:id/leaderboard`, `GET /leaderboard`, `GET /me/dashboard`, `GET /teacher/dashboard` |
| Files       | `POST /files` (PDF, 10 MB), `GET /files/:id`, `DELETE /files/:id` |

## Deploying

1. **MongoDB Atlas.** Create a free M0 cluster, a database user, and allow access from
   anywhere (Render's IPs change). Copy the connection string.
2. **Render (API).** New Blueprint from this repo, or a Web Service with root directory
   `server`, build `npm install`, start `npm start`. Set `MONGO_URI`, `JWT_SECRET`
   (`openssl rand -hex 32`), `NODE_ENV=production`, and `CLIENT_ORIGIN` to your Vercel URL.
   Wildcards work: `https://pathway.vercel.app,https://*-yourteam.vercel.app`.
3. **Seed production once.** From your machine:
   `MONGO_URI="<atlas uri>" NODE_ENV=production node server/seed/seed.js --force`
   Then sign in as admin and change the demo passwords, or delete the demo users and add real ones.
4. **Vercel (client).** Import the repo, set root directory to `client`, framework Vite.
   Environment variables: `VITE_API_URL=https://<your-render-service>.onrender.com`,
   `VITE_SHOW_DEMO=false`.

Render's free tier sleeps after inactivity; the first request after a pause takes ~30 s.

## Notes for future work

- Multi-institution: add a super-admin role and an institution picker; everything is already
  scoped by `institutionId`.
- Email: invites and password resets currently go through the admin by hand.
- Auth uses a bearer JWT in localStorage because the client and API live on different domains.
  If they ever share a domain, switch to an httpOnly cookie.
