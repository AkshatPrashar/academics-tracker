# Learn Pathway: the complete study guide

This document explains every part of the project so that anyone on the team can understand it,
defend it in a viva, and extend it. Read it top to bottom once, then use it as a reference. The
last section is a bank of likely viva questions with model answers.

Pathway is a **checklist-style self-learning platform for a college**. Teachers publish courses
split into modules (VTU style, five per course) and topics. Students enrol, work through the
checklist, tick topics off, and take a self-check quiz at the end of each module. Teachers get
analytics on their cohort. A leaderboard keeps students motivated. An admin creates every account,
so there is no public sign-up.

---

## Table of contents

1. [The big picture](#1-the-big-picture)
2. [The technology stack and why each piece was chosen](#2-the-technology-stack)
3. [Repository layout](#3-repository-layout)
4. [How the pieces talk: request lifecycle](#4-request-lifecycle)
5. [The database and data model](#5-the-database-and-data-model)
6. [Authentication and authorisation](#6-authentication-and-authorisation)
7. [The server, file by file](#7-the-server-file-by-file)
8. [The progress engine, the heart of the app](#8-the-progress-engine)
9. [Analytics and the leaderboard](#9-analytics-and-the-leaderboard)
10. [File uploads with GridFS](#10-file-uploads-with-gridfs)
11. [The client, file by file](#11-the-client-file-by-file)
12. [Walkthroughs of the main user journeys](#12-walkthroughs)
13. [Validation, error handling and security](#13-validation-error-handling-and-security)
14. [Testing](#14-testing)
15. [Seeding and the demo data](#15-seeding-and-demo-data)
16. [Running, building and deploying](#16-running-building-and-deploying)
17. [Design decisions and trade-offs](#17-design-decisions-and-trade-offs)
18. [Known limitations and future work](#18-known-limitations-and-future-work)
19. [Glossary](#19-glossary)
20. [Viva questions and answers](#20-viva-questions-and-answers)

---

## 1. The big picture

### The problem

Students who want to learn a subject outside of lectures usually get a list of YouTube links or
a PDF and no structure. They do not know what to do next, they lose track of what they have done,
and teachers have no idea who is progressing and who is stuck. Pathway turns a course into a
checklist that both sides can see.

### The three roles

| Role | Can do |
| --- | --- |
| **Admin** | Create, edit, deactivate and delete accounts, one by one or by CSV. Reset passwords. See platform-wide numbers. Edit any course. |
| **Teacher** | Create courses, split them into modules and topics, attach links, PDFs or LeetCode problems, add a quiz per module, publish or archive. See analytics for their courses and drill into one student. |
| **Student** | Browse published courses, enrol, tick topics, attempt quizzes, see their own progress, points and rank. |

### The core objects

```
Institution
 └── Users (admin / teacher / student)
 └── Courses  (owned by a teacher)
      └── Stages     ("modules" in the UI)      M1 ... M5
           └── Substages ("topics" in the UI)    each with resources (links, PDFs, LeetCode)
           └── Quiz (optional, multiple choice)
 └── Enrollments (student ↔ course, holds the ticks and quiz state)
 └── QuizAttempts (every single attempt, for history)
```

The word **stage** in the code is shown as **module** in the interface, and **substage** is
shown as **topic**. The code names come from the original idea of "stages of a journey"; the UI
names match what VTU students expect.

### The rules that make it a checklist, not a gate

1. A student ticks a topic manually. It is reversible and can be done in any order.
2. A module is **complete** when every required topic is ticked **and**, if the module has a
   quiz, the quiz has been **attempted at least once**. The score does not matter.
3. Quizzes are self-checks. A student can move on regardless of the score, but skipping the
   quiz means the module is not done.
4. Optional topics (for example the "hard" LeetCode problems) never block completion but still
   earn points.
5. Points: 10 per topic ticked, up to 50 per quiz (best percent divided by two), 25 per module
   completed.

---

## 2. The technology stack

The project is a **MERN** application: **M**ongoDB, **E**xpress, **R**eact, **N**ode. Everything
is plain JavaScript (ES modules), no TypeScript.

### Server side

| Piece | Version | What it does | Why this one |
| --- | --- | --- | --- |
| **Node.js** | 20+ | Runs JavaScript on the server. | The team knows JavaScript; one language for both ends. |
| **Express** | 5 | Web framework: routing, middleware, request and response objects. | Small and standard. Version 5 forwards errors thrown in `async` handlers to the error middleware automatically, so no try/catch boilerplate. |
| **Mongoose** | 8 | Object Document Mapper (ODM) for MongoDB: schemas, validation, models, queries, population. | Gives structure to a schemaless database and a clean query API. |
| **MongoDB** | 7 | Document database. | Course content is deeply nested (course → stages → substages → resources), which maps to one document naturally. Free hosting on Atlas. |
| **mongodb-memory-server** | 10 | Downloads a real `mongod` binary and runs it as a child process. | Zero-setup local development and tests. Nobody has to install MongoDB. |
| **jsonwebtoken** | 9 | Creates and verifies JSON Web Tokens. | Stateless sessions across two domains (Vercel and Render). |
| **bcryptjs** | 3 | Hashes passwords with bcrypt. | Slow, salted hashing designed for passwords. Pure JS, no native build step. |
| **zod** | 3 | Schema validation for request bodies, queries and params. | Declarative, gives good error messages, strips unknown fields. |
| **helmet** | 8 | Sets security-related HTTP headers. | One line of defence-in-depth. |
| **cors** | 2 | Cross-Origin Resource Sharing headers. | The client is served from a different origin than the API. |
| **express-rate-limit** | 7 | Limits repeated requests per IP. | Slows down password guessing on the login route. |
| **multer** | 2 | Parses `multipart/form-data` uploads. | Needed for PDF upload. |
| **csv-parse** | 5 | Parses CSV text. | Bulk user import. |
| **morgan** | 1 | Request logger in development. | Shows every request in the terminal. |
| **dotenv** | 16 | Loads `.env` into `process.env`. | Configuration without hard-coding secrets. |
| **supertest** | 7 | Makes HTTP requests against an Express app in tests without opening a port. | End-to-end API tests. |

### Client side

| Piece | Version | What it does | Why this one |
| --- | --- | --- | --- |
| **React** | 19 | Component-based UI library. | Industry standard, the team knows it. |
| **Vite** | 6 | Dev server with instant hot reload and a production bundler. | Much faster than Create React App; the dev server proxies `/api` to the backend. |
| **react-router-dom** | 7 | Client-side routing: URLs map to components without page reloads. | Standard for React single-page apps. Supports nested layouts and route guards. |
| **@tanstack/react-query** | 5 | Server-state management: caching, loading and error states, refetching, invalidation. | Removes dozens of `useEffect` + `useState` fetch patterns and keeps every screen fresh after a mutation. |
| **Tailwind CSS** | 4 | Utility-class CSS framework. | Consistent spacing, colour and typography without writing custom CSS files; fast to iterate. |
| **lucide-react** | | Icon set as React components. | Clean, consistent icons. |
| **clsx** | | Joins class names conditionally. | Tiny helper used by the `cn()` utility. |

### Hosting

| Piece | Role |
| --- | --- |
| **Vercel** | Serves the built client as static files. Root directory `client`. Rewrites every path to `index.html` so client-side routing works on refresh. |
| **Render** | Runs the Node API as a web service. Root directory `server`. Free tier sleeps when idle. |
| **MongoDB Atlas** | Hosted MongoDB. Free M0 tier is enough for one college. |

---

## 3. Repository layout

```
college project/
├── package.json          npm workspaces root: `npm run dev`, `seed`, `test`, `build`
├── README.md             what the product is and how to run and deploy it
├── CLAUDE.md             conventions for anyone (human or AI) changing the code
├── learn.md              this file
├── render.yaml           Render Blueprint for the API service
├── .claude/launch.json   dev-server definitions used by the Claude desktop app
├── client/               React app
│   ├── index.html        the single HTML page; loads /src/main.jsx
│   ├── vite.config.js    React plugin, Tailwind plugin, /api proxy to :4000
│   ├── vercel.json       SPA rewrite rule
│   ├── .env.example      VITE_API_URL, VITE_SHOW_DEMO
│   ├── public/favicon.svg
│   └── src/
│       ├── main.jsx      mounts React, wraps the app in providers
│       ├── App.jsx       route table and guards
│       ├── index.css     Tailwind import and theme tokens
│       ├── lib/          api.js, auth.jsx, queries.js, toast.jsx, utils.js
│       ├── components/   ui.jsx (design system), Layout.jsx (shell), Resources.jsx (viewer)
│       └── pages/
│           ├── Login.jsx, ChangePassword.jsx, Profile.jsx, Leaderboard.jsx, NotFound.jsx
│           ├── student/  Dashboard, Catalog, CoursePage, QuizPage
│           ├── teacher/  Dashboard, CourseEditor, CourseAnalytics, StudentDetail
│           └── admin/    Dashboard, Users
└── server/               Express API
    ├── package.json      `dev` (node --watch), `start`, `seed`, `test`
    ├── .env.example      PORT, MONGO_URI, JWT_SECRET, JWT_EXPIRES, CLIENT_ORIGIN
    ├── src/
    │   ├── index.js      entry point: connect DB, listen, graceful shutdown
    │   ├── app.js        builds the Express app: middleware, routes, error handler
    │   ├── config.js     reads environment variables into one object
    │   ├── db.js         connects to Mongo or starts the embedded one
    │   ├── models/       Institution, User, Course, Enrollment, QuizAttempt
    │   ├── middleware/   auth.js (JWT), validate.js (zod), error.js
    │   ├── lib/          progress.js, analytics.js, leaderboard.js, enrollments.js,
    │   │                 syllabus.js, users-csv.js, password.js, errors.js
    │   └── routes/       auth, users, admin, courses, files, me, teacher, leaderboard
    ├── seed/             seed.js and data/ (courses.js, people.js)
    └── tests/            progress.test.js, api.test.js
```

**npm workspaces** means the root `package.json` lists `client` and `server` as workspaces. One
`npm install` at the root installs both. `npm run dev -w server` runs a script inside one
workspace. The root `dev` script uses `concurrently` to run both at once with coloured prefixes.

---

## 4. Request lifecycle

Understanding one request end to end explains most of the architecture. Take "student ticks a
topic".

```
Browser (React)                              Server (Express)                      MongoDB
──────────────                               ────────────────                      ───────
1. Click the circle next to a topic
2. useMutation calls
   put('/api/courses/:id/substages/:sid', {done:true})
3. api() adds header
   Authorization: Bearer <jwt>
4. fetch() sends the request  ───────────►  5. helmet, cors, express.json parse body
                                            6. router matches PUT /api/courses/:id/substages/:sid
                                            7. requireAuth: verify JWT, load user  ──────────►  findById(user)
                                            8. requireRole('student')
                                            9. validate(): zod checks params and body
                                           10. handler: loadCourse  ──────────────────────────►  findOne(course)
                                           11. findSubstage: is that id inside the course?
                                           12. loadEnrollment  ─────────────────────────────►  findOne(enrollment)
                                           13. push/remove the completion entry
                                           14. applyProgress(enrollment, course)  ← pure function
                                           15. enrollment.save()  ────────────────────────────►  update
                                           16. res.json({ progress, enrollment, completedIds })
17. onSuccess: write the new progress   ◄───
   into the react-query cache
18. invalidate '/api/me' and '/api/leaderboard'
   so the dashboard and leaderboard refetch
19. React re-renders the checklist
```

Key ideas visible here:

- **Middleware chain.** Express runs functions in order; each either responds, throws, or calls
  `next()`. `requireAuth`, `requireRole`, and `validate` are middleware; the handler is last.
- **The token travels in a header**, not a cookie, because the client and API are on different
  domains in production.
- **The progress rules run on the server**, never in the browser, so they cannot be tampered
  with and every screen agrees.
- **Optimistic update.** The client flips the checkbox immediately (`onMutate`), then corrects
  itself from the server's answer, or reverts on error. That is why ticking feels instant.

---

## 5. The database and data model

### Why MongoDB and not SQL

A course is a tree: course → stages → substages → resources, plus a quiz with questions and
options per stage. In SQL this is five or six tables joined together for every read. In MongoDB
the entire course is **one document**, read in one query, and edited by replacing the `stages`
array. Course documents are small (a 60-topic course is a few tens of kilobytes; the limit is
16 MB). The trade-off is that analytics that cut across students need application code or
aggregation pipelines instead of a `GROUP BY`, which is fine at college scale.

### Collections

**institutions**
```js
{ _id, name: 'Demo Institute of Technology', slug: 'demo', createdAt, updatedAt }
```
Every other document carries `institutionId`. Today there is one institution; the field is there
so a second college is a data change, not a schema change.

**users**
```js
{
  _id, institutionId,
  name, email (lowercase), passwordHash,           // never the plain password
  role: 'admin' | 'teacher' | 'student',
  year: 1..4, section: 'A', rollNo: 'CS23A01',     // students only
  mustChangePassword: true,                        // set on creation and on reset
  active: true,                                    // false blocks sign-in without deleting
  lastActiveAt, createdAt, updatedAt
}
// indexes: { institutionId, email } unique; { institutionId, role, year, section }
```

**courses** (the big one)
```js
{
  _id, institutionId, ownerId (→ users),
  title, description, subject: 'BCS303', targetYear: 0..4,   // 0 = all years
  status: 'draft' | 'published' | 'archived', publishedAt,
  stages: [
    {
      _id, code: 'M1', title, groupLabel, description,
      substages: [
        {
          _id, title, description, difficulty: 'easy'|'medium'|'hard'|null, optional: false,
          resources: [ { _id, type: 'link'|'video'|'article'|'doc'|'pdf'|'leetcode', title, url, fileId } ]
        }
      ],
      quiz: null | {
        title,
        questions: [ { _id, text, options: ['...'], correctIndex: 2, explanation } ]
      }
    }
  ],
  createdAt, updatedAt
}
```
Order is the array order; there is no separate `position` field. Stage and substage `_id`s are
generated by Mongoose and are **the keys that progress refers to**, so they must never be
regenerated when a teacher saves.

**enrollments**
```js
{
  _id, institutionId, courseId, studentId,
  completed: [ { substageId, at } ],                       // the ticks
  quiz: [ { stageId, attempts, bestPercent, lastPercent, lastAt } ],
  // denormalised, recomputed on every change by applyProgress:
  percent, points, substagesDone, stagesDone, completedAt,
  lastActivityAt, createdAt (= enrolled at), updatedAt
}
// indexes: { courseId, studentId } unique; { studentId }; { courseId, points: -1 }
```
"Denormalised" means we store values that could be computed from `completed` and `quiz`, so that
lists, leaderboards and dashboards never have to recompute them. The risk of denormalisation is
drift; the fix is that **one function** (`applyProgress`) writes those fields and it is called on
every mutation.

**quizattempts**
```js
{ _id, institutionId, courseId, stageId, studentId, answers: [Number], correct, total, percent, createdAt }
```
Every attempt is kept for history and for the "avg attempts" analytics. The best score lives on
the enrollment.

**uploads.files / uploads.chunks** are created by GridFS for PDFs (section 10).

### Embedded versus referenced

| Data | Choice | Reason |
| --- | --- | --- |
| stages, substages, resources, quiz inside course | **embedded** | Always read and written together; one document per course. |
| enrollment ↔ course, ↔ student | **referenced** by id | Many students per course; independent lifecycle; unique index prevents double enrolment. |
| completions inside enrollment | **embedded** | Bounded size (at most the course's substage count); always needed with the enrollment. |
| quiz attempts | **separate collection** | Unbounded growth; only needed for history. |

### Mongoose concepts used

- **Schema**: the shape of a document plus validation (`required`, `enum`, `min`, `max`).
- **Model**: a class built from a schema (`User`, `Course`, ...) with `find`, `create`, `save`.
- **Sub-schemas**: `stageSchema`, `substageSchema` nested inside `courseSchema`; each nested
  element gets its own `_id`.
- **`.lean()`**: return plain objects instead of Mongoose documents, faster for read-only use.
- **`populate('ownerId', 'name')`**: replace an id with the referenced document's selected fields
  (a join in application code).
- **`timestamps: true`**: automatic `createdAt` and `updatedAt`.
- **`doc.stages.id(x)`**: find an embedded sub-document by `_id`.
- **Aggregation pipeline** (`$match`, `$group`, `$sum`, `$avg`, `$cond`, `$sort`): server-side
  computation used for enrolment stats and the global leaderboard.
- **`bulkWrite`**: many updates in one round trip, used when recomputing a course's enrolments.

---

## 6. Authentication and authorisation

**Authentication** answers "who are you?". **Authorisation** answers "are you allowed?".

### Passwords

Passwords are never stored. `bcryptjs` hashes them with a cost factor of 10. bcrypt is
deliberately slow (tens of milliseconds) and includes a random salt in the hash, so two users
with the same password have different hashes and rainbow tables do not work. Login compares with
`bcrypt.compare(plain, hash)`.

Because there is no public sign-up, the admin creates each account with a **temporary password**
(generated from an alphabet without ambiguous characters like `0/O` and `1/l`) that is shown
exactly once. `mustChangePassword` is `true` until the user sets their own. The client checks
this flag on every navigation and redirects to `/change-password`.

### JSON Web Tokens

On successful login the server signs a JWT:

```js
jwt.sign({ sub: userId, role, inst: institutionId }, JWT_SECRET, { expiresIn: '7d' })
```

A JWT has three base64url parts: header, payload, signature. The payload is **readable by anyone**
(it is only encoded, not encrypted) but cannot be **changed** without the secret, because the
signature would no longer verify. The server therefore trusts the `sub` claim to identify the
user.

The client stores the token in `localStorage` and sends it on every request in the header
`Authorization: Bearer <token>`. `requireAuth` verifies the signature and expiry, then loads the
user from the database. Loading the user every request costs one query but means that
deactivating an account or changing a role takes effect immediately, which a purely stateless
JWT could not do.

Why a header and not an httpOnly cookie? The client lives on `*.vercel.app` and the API on
`*.onrender.com`. Those are different sites, and browsers such as Safari block third-party
cookies by default, so cookie sessions would silently fail. If both were ever on one domain, an
httpOnly cookie would be the safer choice because JavaScript could not read it.

### Role checks

`requireRole('teacher', 'admin')` is a middleware factory. The routes compose:

```js
coursesRoutes.put('/:id/structure', requireRole('teacher', 'admin'), validate({...}), handler)
```

Inside course routes there is a second, finer check: `canEdit(req, course)` is true for admins
or the owning teacher. `assertCanEdit` throws a 403 otherwise. Note the helper `ownerIdOf`: when
`ownerId` has been `populate`d it is an object, so the comparison must use `ownerId._id`.

### Visibility rules

- Students can see only **published** courses (and archived ones they were enrolled in). Drafts
  return 404, not 403, so their existence is not leaked.
- Students never receive `correctIndex` or `explanation` before answering: `courseForStudent`
  replaces `quiz` with `{ title, questionCount }`, and the quiz GET route maps questions to
  `{ id, text, options }` only.
- Teachers see all published courses in the catalog but can edit only their own.
- Every query includes `institutionId: req.institutionId`, so users can never touch another
  institution's data.

### Rate limiting

`express-rate-limit` allows 40 login attempts per IP per 15 minutes. `app.set('trust proxy', 1)`
tells Express to read the real client IP from the `X-Forwarded-For` header that Render adds.

---

## 7. The server, file by file

### `src/index.js`
Creates the app, awaits `connectDb()`, listens on the port, and registers `SIGINT`/`SIGTERM`
handlers that close the HTTP server and stop the embedded MongoDB so `node --watch` restarts
cleanly. Uses top-level `await` (allowed in ES modules).

### `src/app.js`
`createApp()` builds and returns the Express app without listening, so tests can import it.
Middleware order matters:

1. `helmet()` security headers (with `crossOriginResourcePolicy: cross-origin` so PDFs can be
   fetched from the other origin).
2. `cors()` with an `origin` callback that accepts the configured origins, including wildcard
   entries such as `https://*.vercel.app` for preview deployments.
3. `express.json({ limit: '5mb' })` parses JSON bodies (large enough for a pasted CSV).
4. `morgan('dev')` logs requests, only outside production.
5. `/api/health` for uptime checks.
6. The eight routers mounted under `/api/...`.
7. `notFoundHandler` (404 JSON) and `errorHandler` (last, four arguments).

### `src/config.js`
Reads `process.env` once into a frozen-shape object. Warns loudly if the JWT secret is the
development default in production.

### `src/db.js`
`connectDb({ uri, persist })`:
- If `MONGO_URI` is set, connect to it (Atlas or a local mongod).
- Otherwise, try to connect to `mongodb://127.0.0.1:27117/pathway`. If something answers, use it
  (that is the dev server's embedded instance, and this is how `npm run seed` can run while the
  API is up). If nothing answers, start `mongodb-memory-server` on that fixed port with
  `dbPath = server/.data/mongo` and `storageEngine: 'wiredTiger'` so data survives restarts.
- Tests pass `persist: false` to get a throwaway instance on a random port.
`dropAll()` drops every collection (seed and tests).

### `src/models/*`
Described in section 5. `Course.js` also exports helpers:
- `stageHasQuiz(stage)`: true only if there is at least one question.
- `courseCounts(course)`: `{ stages, substages, quizzes }` for cards.
- `courseForStudent(course)`: the answer-free view.
`User.js` exports `publicUser(u)` which is the only shape ever sent to clients (no hash).

### `src/middleware/auth.js`
`signToken(user)`, `requireAuth`, `requireRole(...roles)`. `requireAuth` also updates
`lastActiveAt` at most once every five minutes (fire-and-forget) so "active this week" works
without a write per request.

### `src/middleware/validate.js`
`validate({ body, query, params })` runs zod schemas. On failure it throws a 400 whose message is
the first issue, for example `stages.0.title: Stage needs a title`. Parsed values replace the raw
ones; the parsed query goes to `req.validatedQuery` because Express 5 makes `req.query` a getter.

### `src/middleware/error.js`
Maps errors to HTTP statuses: `HttpError` keeps its status; Mongoose `CastError` (malformed id)
→ 400; duplicate key `11000` → 409 with the offending field name; Mongoose `ValidationError` →
400; multer `LIMIT_FILE_SIZE` → 413; anything else → 500 with the message hidden in production.

### `src/lib/errors.js`
`HttpError` plus factories: `badRequest`, `unauthorized`, `forbidden`, `notFound`, `conflict`.

### `src/lib/password.js`
`hashPassword`, `verifyPassword`, `generateTempPassword` (uses `crypto.randomBytes`, never
`Math.random`, for anything security related).

### `src/lib/progress.js`
Section 8.

### `src/lib/enrollments.js`
`recomputeCourseEnrollments(course)`: after a course's structure changes, load every enrollment,
run `applyProgress`, and `bulkWrite` the denormalised fields. Called by the structure PUT and the
importer.

### `src/lib/syllabus.js`
`parseSyllabus(text)` turns pasted text into stages. Rules: an un-indented line starts a stage;
a leading code like `M1:`, `S2 —`, or `3.` becomes the stage code; indented or bulleted lines
become substages; a URL on a substage line becomes a resource whose type is guessed from the URL
(`youtube` → video, `leetcode.com` → leetcode, `.pdf` → pdf, docs sites → doc); a flat list with
no indentation becomes one stage called "Imported". `guessResourceType` is exported and reused.

### `src/lib/users-csv.js`
Parses the CSV with `csv-parse`, normalising header names (`Roll No`, `rollno`, `roll_no` all
map to `rollNo`). Returns rows with their line number for error reporting.

### `src/lib/analytics.js` and `src/lib/leaderboard.js`
Section 9.

### `src/routes/auth.js`
- `POST /login` (rate limited): find by email, check `active`, compare password, return token
  and public user. The error message is the same for unknown email and wrong password so
  attackers cannot enumerate accounts.
- `GET /me`: the current user.
- `POST /change-password`: requires the current password, rejects reuse, clears
  `mustChangePassword`, returns a fresh token.

### `src/routes/users.js` (admin only)
List with filters and pagination, create (returns the temp password once), CSV import
(returns `created` with temp passwords and `skipped` with reasons), patch, reset password,
delete. Deleting a student cascades to their enrolments and attempts; deleting a teacher hands
their courses to the admin performing the delete. Self-protection: you cannot deactivate, demote
or delete your own account.

### `src/routes/admin.js`
`GET /admin/stats`: counts by role and status via aggregation, active users in seven days,
recent users, institution name.

### `src/routes/courses.js` (the largest file)
Sections: zod schemas; helpers (`loadCourse`, `canEdit`, `findStage`, `findSubstage`, `summary`,
`enrollmentStats`); listing; detail; meta patch; structure put; import and preview-import;
publish/unpublish/archive (generated in a loop from a table); delete; enrol/unenrol; substage
toggle; quiz get and attempt post; leaderboard; analytics; student detail.

Publishing is refused unless at least one stage has substages or a quiz, so an empty course can
never go live.

### `src/routes/files.js`
Section 10.

### `src/routes/me.js`
`GET /me/dashboard` for students: every enrollment with computed progress and the next item,
points and global rank, ticks in the last seven days, recent quiz attempts with course and
stage names resolved.

### `src/routes/teacher.js`
`GET /teacher/dashboard`: the teacher's courses (all courses for admins) with enrolment stats
from one aggregation, plus totals.

### `src/routes/leaderboard.js`
`GET /leaderboard`: the global board.

---

## 8. The progress engine

`server/src/lib/progress.js` is deliberately **pure**: it takes a course and an enrollment and
returns numbers. No database, no side effects. That is why it can be unit-tested with plain
objects and why every screen agrees on the numbers.

### `computeProgress(course, enrollment)`

```js
const completed = new Set(enrollment.completed.map(c => String(c.substageId)));
const quizByStage = new Map(enrollment.quiz.map(q => [String(q.stageId), q]));
```

For every stage it computes:

| Value | Meaning |
| --- | --- |
| `required` | substages with `optional === false` |
| `done` | all substages whose id is in `completed` (optional ones included) |
| `requiredDone` | required substages that are ticked |
| `hasQuiz` | the stage has at least one question |
| `quizAttempted` | `hasQuiz` and the enrollment's quiz entry has `attempts > 0` |
| `countable` | the stage has required substages or a quiz. An empty stage is ignored: it neither counts nor blocks. |
| `complete` | `countable && requiredDone == required && (!hasQuiz || quizAttempted)` |
| `status` | `done` if complete, `active` if anything is ticked or attempted, else `todo` |

Course-level numbers:

- **Units**: each required substage is one unit; each stage quiz is one unit.
  `percent = round(unitsDone / unitsTotal × 100)`. This makes 100% mean exactly "every countable
  stage is complete", which a plain substage ratio would not.
- **Points** = `10 × done substages (optional included) + min(50, floor(bestPercent / 2)) per quiz + 25 per complete stage`.
- **`next`**: the first countable, incomplete stage's first unticked required substage, or that
  stage's quiz if all substages are ticked. This drives "Next up" on the dashboard and "where
  students are right now" in analytics.
- **`complete`**: `unitsTotal > 0 && unitsDone === unitsTotal`.

Completions that point at a substage no longer in the course (the teacher deleted it) are simply
not in any stage, so they are ignored. They are not deleted, so if the teacher restores the
topic the tick comes back.

### `applyProgress(enrollment, course)`

Calls `computeProgress` and copies `percent`, `points`, `substagesDone`, `stagesDone` onto the
enrollment. Sets `completedAt` the first time the course becomes complete and clears it if the
course stops being complete (for example the teacher added a module). Returns the computed
progress so the route can send it back.

### `gradeQuiz(quiz, answers)`

`answers[i]` is the chosen option index or `null`. Compares each with `correctIndex`, counts
correct, computes percent, and returns per-question results including the correct index and the
explanation. Those are only sent **after** an attempt is stored.

### Worked example

Course: M1 has topics A, B and optional C plus a quiz; M2 has topic D. Units: A, B, quiz, D = 4.

| Student state | unitsDone | percent | M1 complete? | points |
| --- | --- | --- | --- | --- |
| nothing | 0 | 0 | no | 0 |
| A, B ticked | 2 | 50 | no, quiz not attempted | 20 |
| A, B ticked, quiz attempted scoring 0 | 3 | 75 | **yes** | 20 + 0 + 25 = 45 |
| A, B, C, D ticked, quiz best 100 | 4 | 100 | yes | 40 + 50 + 25 + 25 = 140 |

This exact table is what `tests/progress.test.js` asserts.

---

## 9. Analytics and the leaderboard

### Course analytics (`lib/analytics.js`)

Input: the course and every enrollment with the student populated (name, year, section).
Everything is computed in memory in one pass because a cohort is at most a few hundred rows.

Per student: `computeProgress`, days since `lastActivityAt`, average of best quiz percents,
current stage (from `next`).

Cohort numbers:
- **enrolled, activeLast7, avgPercent, completedCount**
- **distribution**: five buckets of percent (0–19, 20–39, ... 80–100), a histogram.
- **stages**: for each module, how many students have started it and completed it (a funnel),
  per-substage completion counts, and quiz stats (attempted count and percent, average best,
  average attempts, count below 50%).
- **hotspots**: group students by their `next` item and count. The biggest group is where the
  cohort is right now, which is the most honest "where are people stuck" signal available
  without timing data.
- **behind**: students who are not complete and are either inactive for 14+ days or in the
  bottom quartile while below the average. The second condition prevents flagging everyone when
  all students are at the same level. Each entry carries its reasons.

Filtering by year and section happens in the route before analytics runs, and the route also
returns the list of years and sections present so the UI can build its dropdowns.

### Leaderboards (`lib/leaderboard.js`)

- **Course**: all enrollments sorted by points, percent, then earliest activity; top ten shown;
  the viewer's rank computed as `1 + number of students with strictly more points`
  (competition ranking, ties share a rank).
- **Global**: an aggregation groups enrollments by student and sums points, counts courses and
  completions; top ten with names looked up in one query; the viewer's rank as above.

Only the top ten are shown, by decision, so students lower down are not publicly ranked against
each other. They still see their own position.

---

## 10. File uploads with GridFS

MongoDB documents are limited to 16 MB, and storing binary blobs in ordinary documents is
awkward, so MongoDB provides **GridFS**: a convention that splits a file into 255 KB chunks in a
`chunks` collection and stores metadata in a `files` collection. The driver exposes it as
`GridFSBucket`.

Why store PDFs in the database at all? Render's free tier has an **ephemeral disk**: anything
written to the filesystem disappears on redeploy or restart. Options were an object store such as
S3 or Cloudinary (another account and API key) or GridFS (no new service, and the free Atlas
tier's 512 MB is plenty for lecture PDFs). GridFS won on simplicity.

`POST /api/files` (teacher or admin): `multer` with memory storage accepts one field named `file`,
rejects anything that is not a PDF, caps at 10 MB. The buffer is streamed into
`bucket.openUploadStream(name, { contentType, metadata: { institutionId, uploadedBy } })`. The
response gives `{ id, name, size, url: '/api/files/<id>' }` and the editor adds a resource of
type `pdf` with that URL and `fileId`.

`GET /api/files/:id` (any signed-in user of the same institution): looks the file up, checks
`metadata.institutionId`, sets `Content-Type: application/pdf` and `Content-Disposition: inline`,
and pipes `openDownloadStream` to the response.

Because the route requires the `Authorization` header, a plain `<a href>` or `<iframe src>`
would get a 401. The client therefore `fetch`es the file with the header, turns the response into
a `Blob`, creates an object URL with `URL.createObjectURL`, and shows that in an `<iframe>`
inside a modal. The object URL is revoked when the modal closes. YouTube links are embedded the
same way using the privacy-friendly `youtube-nocookie.com` player.

---

## 11. The client, file by file

### `index.html` and `main.jsx`

One HTML page. `main.jsx` mounts React into `#root` inside a stack of providers:

```
QueryClientProvider  → react-query cache
  BrowserRouter      → URL-based routing
    ToastProvider    → notifications
      AuthProvider   → current user, login, logout
        App          → routes
```

Order matters: `AuthProvider` uses `useQueryClient` (to clear the cache on logout), so it must be
inside `QueryClientProvider`.

### `App.jsx`: routes and guards

```
/login                        Login (redirects away if already signed in)
RequireAuth ─┬─ /change-password
             └─ AppShell (sidebar + content)
                 /                    RoleHome → student dashboard, or redirect to /teach or /admin
                 /courses             Catalog
                 /courses/:id         CoursePage (student checklist; teachers see a preview)
                 /courses/:id/quiz/:stageId   QuizPage
                 /leaderboard         Leaderboard
                 /profile             Profile
                 RequireRole(teacher, admin)
                   /teach                          TeacherDashboard
                   /teach/courses/:id/edit         CourseEditor
                   /teach/courses/:id/analytics    CourseAnalytics
                   /teach/courses/:id/students/:studentId   StudentDetail
                 RequireRole(admin)
                   /admin             AdminDashboard
                   /admin/users       AdminUsers
                 *                    NotFound
```

`RequireAuth` renders a loader while the token is being checked, redirects to `/login` if there
is no user, and forces `/change-password` when `mustChangePassword` is set. `RequireRole`
redirects to the role's home. These are **layout routes** with `<Outlet />`, a react-router 7
pattern where a parent route renders shared UI or logic and the child route renders inside it.

Note that route guards are a convenience, not security. The server enforces every rule again.

### `lib/api.js`

A thin `fetch` wrapper. `api(path, { method, body })` adds the JSON content type (unless the body
is `FormData`), adds the `Authorization` header from `localStorage`, parses JSON, and throws an
`ApiError` with the server's message on non-2xx. A 401 while a token exists dispatches a global
`auth:expired` event so the app logs out from anywhere. `fetchBlob` is for PDFs. The base URL
comes from `VITE_API_URL` (empty in development, where Vite proxies `/api`).

### `lib/auth.jsx`

`AuthProvider` holds `user` and `loading`. On mount, if a token exists, it calls `/api/auth/me`
to restore the session. `login(email, password)` stores the token and user; `logout()` clears
both and the react-query cache. `homeFor(role)` maps a role to its landing page.

### `lib/queries.js`

`useGet(path)` wraps `useQuery` with the path as the cache key, so two components asking for the
same path share one request and one cache entry. `useInvalidate()` returns a function that marks
every cached query whose path starts with a prefix as stale, causing refetch. After a mutation
the pattern is `invalidate('/api/me', '/api/leaderboard')`.

### `lib/toast.jsx`

A tiny notification system: `useToast().success('Saved')` pushes a message that auto-dismisses.

### `lib/utils.js`

`cn` (class joiner), `timeAgo`, `formatDate`, `initials`, `yearLabel` (3 → "3rd year"),
`plural`, `courseTone` (a stable colour per course title via a string hash) and the Tailwind
class tables for tones.

### `components/ui.jsx`: the design system

Every visual primitive lives here so pages stay consistent: `Button` (variants primary,
secondary, ghost, danger, success; sizes; loading spinner; renders a `Link` when given `to`),
`IconButton`, `ConfirmButton` (arms on first click, confirms on second within four seconds, so a
stray click cannot delete anything), `Input`, `Textarea`, `Select`, `Checkbox`, `Card`,
`CardHeader`, `PageHeader`, `Badge`, `ProgressBar`, `StatTile`, `Avatar`, `Tabs`, `Modal`
(closes on Escape and backdrop click, locks body scroll), `EmptyState`, `ErrorState`,
`PageLoader`, `Table`/`Th`/`Td`.

### `components/Layout.jsx`

`AppShell`: a sticky sidebar on large screens with the role's navigation, and a top bar with a
hamburger drawer on small screens. The user panel shows name, email, role badge and sign out.
Navigation items per role are a small table at the top of the file.

### `components/Resources.jsx`

`ResourceChip` renders a resource as a coloured chip with an icon by type. External links open in
a new tab; uploaded PDFs and YouTube videos open in `ResourceViewer`, a modal with an iframe.
`ResourceList` wires the two together.

### Pages

**Login**: split layout, email and password, one-click demo buttons in development (controlled
by `VITE_SHOW_DEMO`).

**ChangePassword**: the forced first-login screen; also reachable from the profile.

**student/Dashboard**: greeting, four stat tiles (points, rank, courses, ticks this week),
"Continue learning" cards with progress bar and a "Next up" strip that deep-links to the module
or quiz, completed courses, recent quiz attempts, and a short explanation of the rules.

**student/Catalog**: search, tabs for "my year / all years / enrolled", course cards with counts
and either a progress bar or a call to action.

**student/CoursePage**: the checklist. Left: one card per module with a header (code, title,
counts, progress bar, collapse toggle), the topic rows (circle button to tick, title, difficulty
and optional badges, notes, resource chips) and the quiz row. The module containing the next item
is expanded and highlighted; completed modules start collapsed. Right: a sticky summary with a
progress ring (an SVG circle whose `stroke-dashoffset` is the percent), points, module and topic
counts, the next item, and either an enrol button or a leave-course confirm button. Teachers see
a banner and edit/analytics links instead of ticking. Ticks are optimistic (section 4).

**student/QuizPage**: questions as cards with radio options, an "N unanswered" notice, submit.
After submitting, a result banner (colour by score), each option marked correct or wrong with the
explanation, "Try again" and "Back to course". The side card lists previous attempts.

**Leaderboard** (all roles): a select for overall or one course, a card with your own rank, and
the top-ten table with medals for the first three.

**teacher/Dashboard**: stat tiles, tables of courses grouped by status with enrolled count,
average progress and actions, and a "New course" modal that creates a draft and opens the editor.

**teacher/CourseEditor**: the most complex screen. It holds a local copy of the course (`meta`
and `stages`) and a `dirty` flag. Left: the module list with reorder buttons, "Add module", and
"Import" (paste a syllabus, live preview via the server, add to the course). Right: the selected
module's fields, its topics (each with title, difficulty, notes, resources with type/label/URL,
"Add link", "Upload PDF", optional flag, reorder and delete), and the quiz editor (toggle, title,
questions with two to six options, a radio to mark the correct one, explanation). A sticky bar
appears when there are unsaved changes with Discard and Save; the browser warns before leaving.
Saving sends `PATCH` for meta if it changed and `PUT /structure` with the whole `stages` array;
the server replies with the saved course (new `_id`s for new items) which replaces the local
copy. Publish, unpublish and delete are in the header and the sidebar.

Every editable item carries a client-only `_key` for React list keys, because new items have no
`_id` yet. The server's zod schemas strip unknown keys, so `_key` can be sent without harm.

**teacher/CourseAnalytics**: filters (year, section), four stat tiles, the module funnel with
expandable per-topic bars and quiz stats, the students table (progress, current module, quiz
average, last active, link to detail), and side cards for the distribution histogram, hotspots
and the falling-behind list.

**teacher/StudentDetail**: one student's full checklist for one course, module by module, with
tick timestamps and their quiz attempt history.

**admin/Dashboard**: platform counts, recent users, quick actions and a CSV format reminder.

**admin/Users**: searchable, filterable, paginated table; add user modal; edit modal; CSV import
modal (file or paste); reset password; deactivate; delete with confirm; and a credentials modal
that shows temporary passwords once with copy and CSV download.

### Styling with Tailwind 4

`index.css` starts with `@import "tailwindcss";` and a `@theme` block that sets the font stack.
Components use utility classes directly, for example
`className="rounded-xl border border-slate-200 bg-white shadow-sm"`. The Vite plugin scans the
source files and generates only the classes that are used, so the production CSS is around 40 KB.
The palette is neutral slate with indigo as the single accent, emerald for success, amber for
warnings and rose for danger.

---

## 12. Walkthroughs

### A teacher creates and publishes a course

1. Teacher dashboard → "New course" → title, subject, target year → `POST /api/courses` creates
   a **draft** owned by that teacher → the editor opens.
2. "Import" → paste a syllabus → `POST /courses/:id/preview-import` shows the parsed modules →
   "Add" appends them locally. Or add modules and topics by hand.
3. For a topic, "Add link" with a URL, or "Upload PDF" → `POST /api/files` → a resource chip.
4. Tick "This module has a quiz", write questions, mark the correct radio.
5. "Save changes" → `PUT /courses/:id/structure` → zod validates every nested field → Mongoose
   saves → `recomputeCourseEnrollments` (none yet) → the course comes back with real `_id`s.
6. "Publish" → server refuses if no stage has content → status becomes `published`,
   `publishedAt` is set → the course appears in every student's catalog.

### A student learns

1. Catalog → open the course → "Enrol" → `POST /courses/:id/enroll` creates an enrollment with
   0% and the first topic as `next`.
2. Open the material via the chips, tick the topic → `PUT /courses/:id/substages/:sid` → the
   server recomputes and returns progress; the ring and bars update.
3. After the last topic of a module, the quiz row turns into the next item → "Take quiz" →
   answer → `POST .../attempts` → the attempt is stored, the enrollment's quiz state updated
   (attempts, best), progress recomputed → the module shows as done, 25 points appear.
4. The dashboard and leaderboard refetch because their cache keys were invalidated.

### A teacher edits a live course

Teacher renames a topic and adds two more to a module, saves. The server keeps every existing
`_id`, assigns new ones to the two new topics, then recomputes all 17 enrolments: percentages go
down slightly because there are more units, but no tick is lost. The response says how many
students were recomputed and the toast shows it.

### An admin onboards a class

Users → "Import CSV" → pick the file → `POST /api/users/import` → each row is validated with the
same zod schema as the single-create form → created rows come back with temporary passwords,
skipped rows with reasons (bad email, duplicate) → the credentials modal offers copy and CSV
download → the admin hands the passwords out → each student signs in and is forced to choose a
new password.

---

## 13. Validation, error handling and security

### Validation

Every route with input has a zod schema. Examples from `courses.js`:

- `objectId = z.string().regex(/^[0-9a-fA-F]{24}$/)` for every id in params.
- `resourceSchema` requires a title and either a URL or a `fileId`, and the URL must start with
  `http(s)://` or `/api/files/`.
- `questionSchema` requires two to six non-empty options and refines that `correctIndex` points
  inside them.
- `structureSchema` caps stages at 100 and substages at 400 per stage so a hostile client cannot
  send a gigabyte of JSON.

zod **strips** unknown keys by default. That is a security property (clients cannot inject
fields like `institutionId`) and a convenience (the editor's `_key` helpers are dropped).

### Error handling

Handlers `throw` and never build error responses themselves. Express 5 catches rejections from
async handlers and passes them to the four-argument `errorHandler`, which produces
`{ error: message, details? }` with the right status. In production, 500 messages are replaced
with a generic one so stack details never leak. In development, they are logged.

### Security checklist

| Threat | Defence |
| --- | --- |
| Password theft from the database | bcrypt hashes, never plaintext. |
| Password guessing | Rate limit on login; same error for wrong email and wrong password. |
| Token forgery | JWT signature with a secret; production warns if the secret is the default. |
| Using a deactivated account | `requireAuth` loads the user and checks `active` on every request. |
| Students reading quiz answers | Stripped on the server before sending. |
| Editing someone else's course | `assertCanEdit`, owner or admin only. |
| Seeing another college's data | Every query filtered by `institutionId`. |
| Malicious uploads | PDF only, 10 MB cap, served with a fixed content type. |
| Injection through ids | Ids validated as 24-hex ObjectIds; Mongoose casts and parameterises queries. |
| Regex injection in search | `escapeRegex` on the admin search string. |
| Cross-site requests | CORS restricted to configured origins; no cookies, so CSRF does not apply. |
| Clickjacking, MIME sniffing | `helmet` headers. |
| Self-lockout | Admins cannot deactivate, demote or delete themselves. |

What it does not do (be honest in a viva): no HTTPS enforcement in code (the hosts provide it),
no refresh tokens (a 7-day token in `localStorage` is a pragmatic trade-off for two domains), no
audit log, no two-factor authentication.

---

## 14. Testing

`npm test` runs Node's built-in test runner (`node --test`) on `server/tests/*.test.js`.

**`progress.test.js`** (pure unit tests, no database): fresh enrollment; a stage needs every
required substage and a quiz attempt; optional substages never block but earn points; ghost
completions are ignored; quiz grading with a blank answer; syllabus parsing with codes, bullets,
indentation, URLs; and the flat-list case.

**`api.test.js`** (end to end): starts a throwaway in-memory MongoDB, inserts an institution
and five users directly, logs each in through the real login route, then walks through: wrong
password → 401; teacher creates a course, cannot publish it empty, sets structure, another
teacher gets 403, a student gets 404 for the draft, publish; student must enrol before ticking,
ticks two topics, the stage is not complete without the quiz, attempts the quiz scoring 50%,
the stage completes, the dashboard rank is 1; a second student enrols and the leaderboard ranks
them 2; analytics are 403 for students and correct for the teacher, including the section
filter; editing the structure recomputes both students; the admin creates a user and imports a
CSV with one good, one invalid and one duplicate row, and the imported user can log in with the
temporary password and is flagged to change it.

`supertest` calls the Express app in-process, so the tests do not depend on a port and run in a
few seconds after the one-time MongoDB binary download.

---

## 15. Seeding and demo data

`npm run seed` wipes the database (it refuses in production unless `--force`) and loads:

- One institution.
- An admin, two teachers, and 36 students spread across years 2, 3 and 4 and sections A and B,
  with roll numbers. All demo accounts have `mustChangePassword: false` for convenience.
- Five courses from `seed/data/courses.js`, each with exactly five modules in the VTU pattern:
  Operating Systems (BCS303), Database Management Systems (BCS403), Computer Networks (BCS502),
  Data Structures & Algorithms Practice (LeetCode problems as topics, some optional), and a
  draft Web Technology course. Links point at public material such as the free OSTEP textbook,
  MDN, Wikipedia, Cloudflare Learning and LeetCode.
- Quiz options are rotated with a seeded random number generator so the correct answer is not
  always the first option, and `correctIndex` is adjusted to match.
- A simulated cohort: each student gets a "diligence" value; year decides which courses they
  pick; they tick a prefix of the topics with occasional gaps; finished modules usually get a
  quiz attempt with a score that depends on diligence, sometimes several attempts; some students
  are inactive for 15 to 40 days so the "falling behind" list has content. Every attempt is
  stored as a `QuizAttempt` and every enrollment goes through `applyProgress`, so the demo data
  obeys the same rules as real data.

The random number generator is seeded with a constant, so every run produces the same demo.

---

## 16. Running, building and deploying

### Locally

```bash
npm install        # both workspaces
npm run seed       # demo data (first run downloads a MongoDB binary, about a minute)
npm run dev        # API on :4000, app on :5173
npm test
npm run build      # client/dist
```

With `MONGO_URI` unset, the API starts an embedded MongoDB on port 27117 and keeps its data in
`server/.data/mongo`. The seeder and `mongosh mongodb://127.0.0.1:27117/pathway` connect to that
running instance. In development, Vite proxies `/api/*` to `http://localhost:4000`, so the
browser sees a single origin and CORS is not involved.

### Production

1. **Atlas**: create a free cluster, a database user, allow access from anywhere, copy the URI.
2. **Render**: web service, root `server`, build `npm install`, start `npm start`; set
   `NODE_ENV=production`, `MONGO_URI`, `JWT_SECRET` (`openssl rand -hex 32`), and
   `CLIENT_ORIGIN` to the Vercel URL. `render.yaml` describes this as a Blueprint.
3. **Seed once** from a laptop:
   `MONGO_URI="..." NODE_ENV=production node server/seed/seed.js --force`, then change or remove
   the demo accounts.
4. **Vercel**: import the repo, root `client`, framework Vite, env `VITE_API_URL=https://<render
   host>` and `VITE_SHOW_DEMO=false`. `vercel.json` rewrites all paths to `index.html`.

Both deploys are automatic on `git push` once connected.

---

## 17. Design decisions and trade-offs

**Embedded course document vs normalised tables.** One read per course, simple editor
(save the whole structure), natural nesting. Cost: analytics in application code, and care to
preserve sub-document ids on save.

**Denormalised progress on the enrollment.** Lists and leaderboards read stored numbers.
Cost: recompute on every mutation and on every course edit, centralised in `applyProgress` and
`recomputeCourseEnrollments`.

**Whole-structure PUT instead of per-item endpoints.** One endpoint, one validation schema,
one recompute, no partial-update ordering bugs. Cost: two teachers editing the same course at the
same time would overwrite each other. Courses have one owner, so this is acceptable.

**JWT in a header, not a cookie.** Works across Vercel and Render. Cost: readable by JavaScript
on the page, so an XSS bug could steal it; React's escaping and no `dangerouslySetInnerHTML`
mitigate this.

**Loading the user on every request.** One extra query, but deactivation and role changes are
instant. A pure stateless JWT would leave a deactivated user logged in for up to 7 days.

**GridFS for PDFs.** No third-party storage; works on ephemeral hosting. Cost: database space;
fine for lecture PDFs on a 512 MB free tier, would move to object storage at scale.

**Top-ten leaderboard.** Motivates the top without shaming the bottom. Everyone still sees their
own rank.

**No deadlines, no gating.** The product idea: help students who want to learn; the platform
does not police them. The quiz-attempt rule keeps "complete" meaningful without judging scores.

**Analytics in memory.** A cohort is small; JavaScript over a few hundred enrollments is
milliseconds and far easier to read and test than aggregation pipelines. The global leaderboard
uses a pipeline because it spans everything.

**Embedded MongoDB for development.** Nobody installs a database; tests are hermetic. Cost: a
100 MB binary download on first run.

**Plain JavaScript.** Team familiarity. Compensated with zod at the API boundary and small,
well-named modules.

---

## 18. Known limitations and future work

- One institution today; a super-admin and institution picker would enable many.
- No email: invites, resets and notifications go through the admin by hand.
- No refresh tokens; a stolen token is valid until expiry.
- No concurrent editing protection on a course.
- Multiple-choice only; no free text, multi-select or timed quizzes.
- No drag-and-drop reordering (up/down buttons instead).
- Analytics are recomputed on each request; a large institution would cache them.
- "Stuck" is inferred from where students are, not from time spent, since there is no
  per-topic timing.

---

## 19. Glossary

- **API**: the set of HTTP endpoints the client calls, all under `/api`.
- **Aggregation pipeline**: MongoDB's way of grouping and computing over documents on the server.
- **bcrypt**: a slow, salted password hashing function.
- **CORS**: browser rule that blocks requests to a different origin unless the server allows it.
- **Denormalisation**: storing derived values to make reads cheap.
- **ES modules**: `import`/`export` syntax; enabled by `"type": "module"` in `package.json`.
- **GridFS**: MongoDB's chunked file storage.
- **Hot module replacement**: Vite swaps changed code in the browser without a full reload.
- **JWT**: a signed token carrying claims such as the user id and role.
- **Middleware**: a function in the Express chain that runs before the handler.
- **ODM**: object document mapper, Mongoose's role.
- **Optimistic update**: update the UI before the server confirms, revert on failure.
- **Population**: Mongoose replacing a referenced id with the referenced document.
- **SPA**: single-page application; one HTML file, routing in the browser.
- **Stage / substage**: code names for module / topic.
- **Unit** (progress): one required topic or one module quiz; percent is units done over units total.
- **Workspace**: an npm feature to manage several packages in one repository.
- **zod**: a schema validation library.

---

## 20. Viva questions and answers

### About the project

**Q: What problem does Pathway solve?**
Self-learners lack structure and teachers lack visibility. Pathway turns a course into a shared
checklist: students always know what is next and what is done, and teachers see who is where.

**Q: Why is it called a checklist platform and not an LMS?**
It does not host lectures, grade assignments or enforce deadlines. It structures existing
material into modules and topics, tracks completion, and offers self-check quizzes. It is
lighter and closer to how students actually study.

**Q: Why no public sign-up?**
The platform is for one college. Admin-created accounts keep outsiders out, avoid email
verification and spam, and match how colleges already manage rosters (a CSV of the class).

**Q: How does a module count as complete?**
Every required topic is ticked and, if the module has a quiz, it has been attempted at least
once. The score is irrelevant.

**Q: Why does the quiz score not matter for completion?**
Quizzes are self-checks, not exams. Requiring an attempt makes "complete" meaningful (you
checked yourself) without turning the platform into a gatekeeper. Scores still affect points.

**Q: What is the VTU model in the course structure?**
Each course has exactly five modules, matching how VTU syllabi are organised, so a teacher can
map the official syllabus one-to-one.

**Q: How are points computed?**
10 per topic ticked, up to 50 per quiz (best percent divided by two), 25 per module completed.

**Q: Why show only the top ten on the leaderboard?**
To motivate without publicly ranking students near the bottom. Everyone still sees their own
rank privately.

### Architecture

**Q: Describe the architecture in one minute.**
A React single-page app talks over HTTPS to an Express REST API, which stores data in MongoDB
through Mongoose. The client is static files on Vercel; the API is a Node process on Render; the
database is Atlas. Authentication is a JWT sent in the Authorization header. The API enforces
all rules; the client is a view.

**Q: What is MERN?**
MongoDB, Express, React, Node. Database, web framework, UI library, runtime.

**Q: Why separate client and server instead of one server rendering pages?**
The API can serve other clients later (a mobile app), the client can be hosted on a CDN for
free, and the two can be developed and deployed independently.

**Q: What is a REST API?**
Resources identified by URLs, manipulated with HTTP methods: GET to read, POST to create, PUT to
replace, PATCH to modify, DELETE to remove, with status codes conveying results. Example:
`PUT /api/courses/:id/structure` replaces a course's structure.

**Q: How does a request flow from the click to the database?**
See section 4: React event → `api()` adds the token → Express middleware (helmet, cors, JSON) →
router → `requireAuth` → `requireRole` → `validate` → handler → Mongoose → response → react-query
cache → re-render.

**Q: What is middleware in Express?**
A function `(req, res, next)` that runs in sequence. It can end the response, modify `req`, or
call `next()` to continue. Authentication, validation and error handling are middleware here.

**Q: Why Express 5 specifically?**
It forwards rejected promises from async handlers to the error middleware automatically. Handlers
can simply `throw` and there is no try/catch boilerplate.

### Database

**Q: Why MongoDB over MySQL or PostgreSQL?**
The core data is a tree (course → modules → topics → resources, plus quizzes). A document
database stores it as one document, read in one query and edited as a unit. SQL would need
five or six tables and joins for every read. Also free hosting on Atlas and a JavaScript-native
driver.

**Q: What would the SQL design look like?**
Tables `courses`, `stages(course_id, position)`, `substages(stage_id, position)`,
`resources(substage_id)`, `questions(stage_id)`, `options(question_id)`, `enrollments`,
`completions(enrollment_id, substage_id)`, `quiz_attempts`. Reading a course would be a
six-table join or six queries.

**Q: What is Mongoose and why use it?**
An object document mapper. It adds schemas with types and validation, models with a query API,
population of references, sub-document ids, timestamps and middleware on top of the raw driver.

**Q: Explain embedding versus referencing and how you decided.**
Embed data that is read and written together and bounded in size (stages inside a course, ticks
inside an enrollment). Reference data with an independent lifecycle or many-to-many shape
(enrollment references course and student). Keep unbounded histories in their own collection
(quiz attempts).

**Q: What is denormalisation and where do you use it?**
Storing derived values. The enrollment stores `percent`, `points`, `stagesDone` and
`completedAt` so that lists and leaderboards do not recompute. One function, `applyProgress`,
writes them on every change to prevent drift.

**Q: Which indexes exist and why?**
Unique `{ institutionId, email }` on users (no duplicate accounts, fast login). Unique
`{ courseId, studentId }` on enrollments (no double enrolment, fast lookup). `{ courseId,
points: -1 }` for the course leaderboard. `{ studentId }` for a student's dashboard.
`{ institutionId, status }` for the catalog.

**Q: What is an aggregation pipeline? Where is one used?**
A sequence of stages (`$match`, `$group`, `$sort`) executed inside MongoDB. Used to count users
by role, courses by status, enrolment stats per course, and the global leaderboard (sum of
points per student).

**Q: What happens to a student's progress when a teacher deletes a topic?**
The completion entry stays in the enrollment but points at an id that is no longer in the
course, so `computeProgress` ignores it. If the topic is restored, the tick reappears. The
teacher's save triggers `recomputeCourseEnrollments`, so every percent is updated at once.

**Q: What is GridFS?**
MongoDB's convention for storing files larger than a document: chunks of 255 KB in one
collection and metadata in another. Used for uploaded PDFs so they survive Render's ephemeral
disk without a third-party storage service.

**Q: What is the 16 MB limit and does it affect you?**
The maximum size of one BSON document. A course with hundreds of topics is tens of kilobytes,
so no. PDFs bypass it through GridFS.

### Authentication and security

**Q: How does login work?**
The client posts email and password. The server finds the user, checks the account is active,
compares the password with the bcrypt hash, and returns a signed JWT plus the public user
profile. The client stores the token and sends it in the Authorization header thereafter.

**Q: What is bcrypt and why not SHA-256?**
bcrypt is a password hashing function that is deliberately slow and salted. SHA-256 is fast,
which is good for checksums and bad for passwords because an attacker can try billions of
guesses per second. bcrypt's cost factor makes each guess take tens of milliseconds.

**Q: What is a salt?**
Random data mixed into the hash so that identical passwords produce different hashes and
precomputed tables are useless. bcrypt stores the salt inside the hash string.

**Q: What is a JWT? What are its parts?**
A JSON Web Token: header, payload and signature, base64url-encoded and joined by dots. The
payload carries claims (`sub` user id, `role`, `inst`, `exp`). The signature is an HMAC of the
first two parts with the server secret; changing the payload invalidates it.

**Q: Is the JWT payload encrypted?**
No, only encoded. Anyone can read it. It is protected against tampering, not against reading,
so it never carries secrets.

**Q: How do you log a user out with JWTs?**
The client deletes the token. The server cannot revoke a signed token before expiry, which is
why the token is short-lived (7 days) and why `requireAuth` reloads the user each request, so
deactivating the account blocks them immediately.

**Q: Why store the token in localStorage rather than a cookie?**
The client and API are on different domains in production, and browsers block third-party
cookies. A header works everywhere. The trade-off is exposure to XSS, mitigated by React's
escaping.

**Q: What is CORS and how is it configured?**
A browser mechanism that blocks scripts from calling a different origin unless that server
sends `Access-Control-Allow-Origin`. The API allows only the origins in `CLIENT_ORIGIN`,
including wildcard entries for Vercel previews. In development Vite proxies `/api`, so the
browser sees one origin and CORS does not apply.

**Q: What is CSRF and does it apply?**
Cross-site request forgery tricks a browser into sending a user's cookies to your site from
another site. Because the token is in a header set by our JavaScript and not in a cookie, a
third-party page cannot attach it, so CSRF does not apply.

**Q: How do you stop a student from seeing quiz answers?**
`courseForStudent` replaces each quiz with `{ title, questionCount }`, and the quiz GET route
sends only `{ id, text, options }`. `correctIndex` and `explanation` are returned only in the
response to a submitted attempt.

**Q: How do you stop a teacher editing another teacher's course?**
`assertCanEdit` checks `req.user.role === 'admin' || ownerIdOf(course) === req.user._id` and
throws 403.

**Q: What is rate limiting and where is it applied?**
Capping requests per client per time window. The login route allows 40 attempts per IP per
15 minutes to slow password guessing.

**Q: What does helmet do?**
Sets HTTP headers such as `X-Content-Type-Options: nosniff`, `X-Frame-Options`, and a strict
referrer policy to reduce common browser-side attacks.

**Q: How is input validated?**
Every body, query and params object passes through a zod schema in the `validate` middleware.
Invalid input yields a 400 with the path and message. Unknown fields are stripped.

**Q: Is the app vulnerable to injection?**
Ids are validated as 24-hex strings; Mongoose casts values to schema types, so a string cannot
become an operator object; search terms are regex-escaped. There is no string concatenation
into queries.

**Q: What is multi-tenancy and how is it prepared?**
Serving several organisations from one deployment with isolated data. Every document has
`institutionId`, every query filters by the requester's institution, and every create sets it.
Adding a second college needs a super-admin UI, not a schema change.

### The progress engine

**Q: Where are the progress rules and why there?**
In `server/src/lib/progress.js`, a pure function. On the server so it cannot be tampered with;
in one function so every screen agrees; pure so it is unit-testable without a database.

**Q: Define "unit" and why percent uses units.**
A unit is one required topic or one module quiz. Percent is units done over units total, so
100% means every module is complete. A plain topic ratio would show 100% while quizzes were
still unattempted.

**Q: What does `next` mean and where is it used?**
The first unticked required topic of the first incomplete module, or that module's quiz if all
topics are ticked. It powers "Next up" on the dashboard, the highlighted row in the checklist,
and "where students are right now" in analytics.

**Q: How do optional topics behave?**
Excluded from the required set, so they never block completion or percent, but a tick still
earns 10 points.

**Q: What is an empty module?**
A stage with no required topics and no quiz. It is not countable: it neither adds units nor
blocks completion, so a teacher's placeholder module cannot freeze everyone at 99%.

**Q: What happens on a quiz submission?**
The server grades against the stored answers, stores a `QuizAttempt`, updates the enrollment's
per-stage quiz state (attempts, best, last), sets `lastActivityAt`, runs `applyProgress`, saves,
and returns the graded results, the best score and the new progress.

### Analytics

**Q: How do you find where students are stuck?**
Group students by their `next` item. The item with the most students is where the cohort is
currently sitting. The module funnel (started versus completed) and per-topic completion rates
show the drop-off.

**Q: How do you define "falling behind" without deadlines?**
Not complete and either inactive for 14 or more days, or in the bottom quartile of progress
while below the cohort average. The second guard prevents flagging everyone when all are equal.

**Q: Why compute analytics in application code rather than the database?**
A cohort is a few hundred enrollments; JavaScript computes everything in milliseconds and the
logic is readable and testable. The global leaderboard, which spans all enrollments, uses an
aggregation pipeline.

**Q: How is rank computed with ties?**
Competition ranking: rank equals one plus the number of students with strictly more points, so
equal points share a rank.

### Frontend

**Q: What is a single-page application?**
One HTML file; JavaScript renders every screen and updates the URL without reloading. Vercel
rewrites every path to `index.html` so refreshing on `/courses/123` still works.

**Q: What is React and what is a component?**
A library for building UIs from components: functions that take props and return elements.
State changes cause re-rendering of the affected components.

**Q: Which hooks do you use?**
`useState` (local state), `useEffect` (side effects such as event listeners and `beforeunload`),
`useMemo` (derived lists), `useRef` (file inputs), `useContext` (auth, toasts), and
react-query's `useQuery` and `useMutation`.

**Q: What does react-query do for you?**
Caching keyed by the API path, loading and error states, deduplication of identical requests,
invalidation after mutations so screens refresh, optimistic updates with rollback.

**Q: What is an optimistic update?**
Updating the UI before the server confirms. Ticking a topic flips instantly; if the server
fails, the cache is restored to the previous snapshot and an error toast appears.

**Q: How does routing work?**
`react-router-dom` maps URLs to components. Layout routes render an `Outlet`; `RequireAuth` and
`RequireRole` are layout routes that redirect instead of rendering when the user is missing or
has the wrong role.

**Q: Are client-side route guards security?**
No. They are user experience. The server re-checks every permission.

**Q: Why Vite?**
Instant start and hot module replacement in development, a fast production bundler, and a
built-in proxy so `/api` calls reach the backend without CORS in development.

**Q: Why Tailwind?**
Utility classes give consistent spacing and colour without writing and naming CSS; unused
classes are purged so the CSS stays small; it is fast to iterate on a large number of screens.

**Q: How does the PDF viewer work if the file route needs a token?**
The client fetches the file with the header, converts the response to a Blob, creates an object
URL and shows it in an iframe inside a modal. The URL is revoked on close.

**Q: How does the course editor save?**
It keeps a local copy with a dirty flag. Save sends a PATCH for metadata if changed and a PUT of
the whole `stages` array. The server validates, saves, recomputes enrolments and returns the
canonical course, which replaces the local copy. New items get `_id`s from the server.

**Q: What is `_key` in the editor?**
A client-only identifier for React list keys on items that have no `_id` yet. The server strips
it during validation.

### Testing and quality

**Q: What tests exist?**
Unit tests for the progress engine and syllabus parser, and end-to-end API tests using supertest
against an in-memory MongoDB that walk through the full teacher, student and admin flows. Thirteen
tests in total.

**Q: What is supertest?**
A library that sends HTTP requests to an Express app object directly, without binding a port,
and asserts on responses.

**Q: Why an in-memory MongoDB for tests?**
Tests are hermetic and reproducible; nothing touches a real database; no setup on any machine.

**Q: How would you test the frontend?**
React Testing Library for components, Playwright or Cypress for browser flows. Not implemented
yet; the API tests cover the logic.

### Deployment and operations

**Q: How is it deployed?**
Client: static build on Vercel. API: Node service on Render. Database: MongoDB Atlas. All three
free tiers. Environment variables carry the database URI, JWT secret and allowed origin.

**Q: What is an environment variable and why use them?**
A value provided by the runtime environment, read via `process.env`. Secrets and per-environment
settings stay out of the code and the repository.

**Q: What does `trust proxy` do?**
Tells Express that it sits behind a reverse proxy (Render's load balancer) and to read the real
client IP from `X-Forwarded-For`, which the rate limiter needs.

**Q: Why does the first request after a while take 30 seconds?**
Render's free tier spins the service down when idle and cold-starts it on the next request.

**Q: How does local development work without installing MongoDB?**
`mongodb-memory-server` downloads a real `mongod` binary once and runs it as a child process on
port 27117 with data in `server/.data`, so it persists between restarts. The seeder connects to
the running instance.

**Q: What is npm workspaces?**
A way to keep several packages (`client`, `server`) in one repository with one `npm install` and
scripts that target a workspace with `-w`.

### Design and reflection

**Q: What was the hardest design decision?**
Keeping progress consistent when teachers edit live courses. Solved by using stable sub-document
ids as the progress keys, ignoring orphaned ticks, and recomputing every enrollment on
structure changes.

**Q: What would you change with more time?**
Refresh tokens and httpOnly cookies on a shared domain, email invites, a super-admin for many
institutions, richer quiz types, drag-and-drop reordering, cached analytics, and a frontend test
suite.

**Q: How would it scale to many colleges?**
Data is already partitioned by `institutionId`. Add a super-admin role and an institution
picker, per-institution admins, and move PDFs to object storage. Indexes on `institutionId`
keep queries fast.

**Q: How does the platform motivate students?**
Visible progress (percent ring, bars), a clear "Next up", points for every action, module
completion bonuses, a top-ten leaderboard with personal rank, and immediate quiz feedback with
explanations.

**Q: Name one trade-off you consciously accepted.**
The whole-structure PUT means two teachers editing one course simultaneously would overwrite
each other. Courses have a single owner, so simplicity won.

---

*End of guide. If something here does not match the code, the code is right and this file
should be updated.*
