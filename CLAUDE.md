# Working on Pathway

Checklist-style learning platform: React + Vite + Tailwind 4 in `client/`, Express 5 + Mongoose
in `server/`. `README.md` says what it does; this file says how to change it safely.

## Commands

```bash
npm install          # one install for both workspaces
npm run dev          # api :4000 (embedded Mongo unless MONGO_URI is set) + web :5173
npm run seed         # wipe and reload the demo data (refuses in production without --force)
npm test             # server tests; first run downloads a MongoDB binary (~1 min)
npm run build        # client production build
```

## Load-bearing ideas

- **Progress rules live in one place**: `server/src/lib/progress.js`. `computeProgress` is pure
  and unit-tested. Every route that changes a tick or a quiz attempt calls `applyProgress` so the
  denormalised fields on `Enrollment` (percent, points, stagesDone, completedAt) never drift.
- **Editing a course must recompute its enrolments.** `PUT /courses/:id/structure` and the
  importer call `recomputeCourseEnrollments`. Any new route that mutates `course.stages` must too.
- **Substage and stage `_id`s are the progress keys.** The editor round-trips `_id`s; never
  regenerate them on save or every student's ticks are orphaned. Completions pointing at deleted
  substages are ignored, not deleted.
- **Students never receive quiz answers.** `courseForStudent` strips `questions`; the quiz GET
  route builds its own answer-free payload. Keep it that way when adding fields.
- **Ownership checks must handle a populated owner.** Use `ownerIdOf(course)` in
  `routes/courses.js`; `String(course.ownerId)` is wrong once `populate('ownerId')` ran.
- **Everything is scoped by `institutionId`.** Every query filters by `req.institutionId`; every
  create sets it. Cross-institution reads are a bug.
- **Zod strips unknown keys**, which is why the client can send `_key` helpers freely.

## Conventions

- Routes throw `HttpError`s from `lib/errors.js`; Express 5 forwards async throws to
  `middleware/error.js`. No try/catch boilerplate in handlers.
- Validation with `validate({ body, query, params })`; parsed query lands on `req.validatedQuery`.
- Client data fetching goes through `useGet(path)`; the path is the cache key. After a mutation,
  `useInvalidate()('/api/prefix')` refreshes everything under that prefix.
- UI primitives are in `client/src/components/ui.jsx`; add there before inventing one-offs.
  Destructive controls use `ConfirmButton` (arm, then confirm).
- Tailwind 4: theme tokens in `client/src/index.css` under `@theme`.

## Gotchas

- The embedded MongoDB listens on a fixed port, 27117, with data in `server/.data/mongo`. A second
  process (`npm run seed`, `mongosh mongodb://127.0.0.1:27117/pathway`) connects to the running one
  instead of starting another. If a stale `mongod.lock` ever blocks startup, delete it from that folder.
- Rate limiting on login is per IP; `trust proxy` is on for Render.
- PDF uploads live in GridFS (bucket `uploads`) and are served through an authenticated route,
  so the client fetches them as blobs and shows them in an iframe. Plain `<a href>` will 401.

## Projects

- **Team progress rules live in `server/src/lib/projectProgress.js`.** `computeTeamProgress(project,
  entries, now, meetings)` is pure and unit-tested (`tests/projectProgress.test.js`). Nothing is
  denormalised: lists and the board recompute it on read. Projects award no leaderboard points.
- **Milestone `_id`s are the keys entries hang off**, like substage ids. `PUT /:id/milestones`
  keeps posted `_id`s that already exist and never invents new ones; entries pointing at a
  deleted milestone are ignored, not deleted.
- **A student is in at most one team per project.** That is checked in code, not by a unique
  index (empty teams would collide). Joining is an atomic conditional update on
  `memberIds.<teamSize-1>` so a full team can never take one more. A teacher assigning a student
  moves them out of any other team.
- **Teams with entries can't be deleted** (409). Remove or move their members instead.
- **Project files are a separate GridFS bucket, `project-uploads`**, with
  `metadata { institutionId, projectId, teamId, uploadedBy, kind }`. Uploads must match on both
  extension and mimetype. Entry attachments are looked up from that metadata, never trusted from
  the client. `GET /:id/files/:fileId` is 404 for anyone but the file's team, the owner or an
  admin. `/api/files` is untouched.
- Client pages live in `client/src/pages/projects/` and are lazy-loaded from `App.jsx`, so the
  main bundle stays under Vite's size warning. The PPTX/DOCX chips download through `fetchBlob`;
  PDFs open in the same blob-in-iframe viewer as `Resources.jsx`.
