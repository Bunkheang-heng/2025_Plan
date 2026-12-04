# Period Task Kanban Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Daily / Weekly / Monthly detail boards match Working Project (Next / In Progress / Done kanban, name + description + status only, Project light UI) via a shared `TaskBoard`, without restyling picker pages.

**Architecture:** Extract Project’s kanban into `TaskBoard`. Working Project and the three period detail pages render it. Period pages keep Firestore collections (`daily` / `weekly` / `monthly`) and adapt `title` ↔ board `name`, normalizing legacy statuses on read. No migration job; stop writing priority/time fields; remove clock auto-complete.

**Tech Stack:** Next.js App Router, React client components, Firebase/Firestore, existing Tailwind stone/emerald Project styles.

---

## File map

| File | Responsibility |
|------|----------------|
| Create `src/lib/periodTaskStatus.ts` | Normalize legacy status; detect “done” for progress counts |
| Create `src/components/tasks/TaskBoard.tsx` | Shared kanban UI (columns, drag-drop, add modal, inline edit/delete) |
| Create `src/components/tasks/types.ts` | `TaskBoardItem`, `TaskBoardStatus` types |
| Modify `src/app/working_project/[projectId]/page.tsx` | Keep project fetch/header; delegate board UI to `TaskBoard` |
| Rewrite `src/app/task/daily/[date]/page.tsx` | Firestore adapter + `TaskBoard`; drop priority/time/auto-complete |
| Rewrite `src/app/task/weekly/[slug]/page.tsx` | Same pattern for `weekly` |
| Rewrite `src/app/task/monthly/[slug]/page.tsx` | Same pattern for `monthly` |
| Modify `src/app/task/daily/page.tsx` | Remove auto-complete; count `done`/`Done` as completed |

**Out of scope:** Restyle `/task/daily`, `/task/weekly`, `/task/monthly` pickers (beyond progress-count correctness). Firestore rules. Data migration scripts.

---

### Task 1: Status helpers

**Files:**
- Create: `src/lib/periodTaskStatus.ts`

- [ ] **Step 1: Add helpers**

```ts
export type TaskBoardStatus = 'next' | 'in-progress' | 'done'

export function normalizePeriodTaskStatus(raw: unknown): TaskBoardStatus {
  if (raw === 'next' || raw === 'in-progress' || raw === 'done') return raw
  if (raw === 'Done') return 'done'
  if (raw === 'Not Started') return 'next'
  return 'next'
}

export function isPeriodTaskDone(raw: unknown): boolean {
  return normalizePeriodTaskStatus(raw) === 'done'
}
```

- [ ] **Step 2: Smoke-check in Node**

Run:

```bash
node --input-type=module -e "
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
// quick inline assert without TS build:
const map = (raw) => {
  if (raw === 'next' || raw === 'in-progress' || raw === 'done') return raw;
  if (raw === 'Done') return 'done';
  if (raw === 'Not Started') return 'next';
  return 'next';
};
const assert = (c, m) => { if (!c) throw new Error(m); };
assert(map('Not Started') === 'next', 'Not Started');
assert(map('Done') === 'done', 'Done');
assert(map('in-progress') === 'in-progress', 'keep');
assert(map(undefined) === 'next', 'missing');
console.log('ok');
"
```

Expected: `ok`

- [ ] **Step 3: Commit** (only if user asked to commit)

```bash
git add src/lib/periodTaskStatus.ts
git commit -m "feat: add period task status normalization helpers"
```

---

### Task 2: Shared TaskBoard types + component

**Files:**
- Create: `src/components/tasks/types.ts`
- Create: `src/components/tasks/TaskBoard.tsx`

- [ ] **Step 1: Add types**

```ts
// src/components/tasks/types.ts
export type TaskBoardStatus = 'next' | 'in-progress' | 'done'

export type TaskBoardItem = {
  id: string
  name: string
  description?: string
  status: TaskBoardStatus
}
```

- [ ] **Step 2: Create `TaskBoard`**

Port the kanban + add modal from `src/app/working_project/[projectId]/page.tsx` (columns, drag-drop, inline edit, delete, add modal). Use `getFeatureStatusColor` from `@/components/projects`.

Props:

```ts
type TaskBoardProps = {
  items: TaskBoardItem[]
  isSaving?: boolean
  headerLeft?: React.ReactNode
  headerRight?: React.ReactNode
  onCreate: (input: { name: string; description: string; status: TaskBoardStatus }) => Promise<void> | void
  onUpdate: (id: string, patch: { name: string; description?: string; status: TaskBoardStatus }) => Promise<void> | void
  onDelete: (id: string) => Promise<void> | void
  onStatusChange: (id: string, status: TaskBoardStatus) => Promise<void> | void
}
```

Behavior:
- Group items into `next` / `in-progress` / `done`
- Drag-drop between columns → `onStatusChange`
- Inline edit → `onUpdate`; delete button → `onDelete`
- Add Task button opens modal (name*, description, status default `next`) → `onCreate`
- Visual styles must match current Project board (stone bg columns, emerald CTA, dashed empty state)

Keep component self-contained for board chrome; parents pass `headerLeft` / `headerRight` for back link + extras. Include a default “Add Task” in `headerRight` area if `headerRight` is omitted, or always render Add Task next to `headerRight`.

Recommended header layout inside `TaskBoard`:

```tsx
<div className="flex items-center justify-between gap-4 flex-wrap">
  <div>{headerLeft}</div>
  <div className="flex items-center gap-2">
    {isSaving && <span className="text-xs text-stone-400">Saving...</span>}
    {headerRight}
    <button /* Add Task opens modal */>...</button>
  </div>
</div>
```

Do **not** include Project info card (type/tech stack) inside `TaskBoard` — that stays on the Project page only.

- [ ] **Step 3: Commit** (only if user asked)

```bash
git add src/components/tasks/types.ts src/components/tasks/TaskBoard.tsx
git commit -m "feat: extract shared TaskBoard kanban component"
```

---

### Task 3: Refactor Working Project to use TaskBoard

**Files:**
- Modify: `src/app/working_project/[projectId]/page.tsx`

- [ ] **Step 1: Replace inline kanban + add modal with `TaskBoard`**

Keep: auth, `fetchProject`, `persistFeatures`, project info card, not-found state.

Map features ↔ `TaskBoardItem` (already `name` / `status` / `description`).

Wire:

```tsx
<TaskBoard
  items={features.map((f) => ({
    id: f.id,
    name: f.name,
    description: f.description,
    status: (f.status || 'next') as TaskBoardStatus,
  }))}
  isSaving={isSaving}
  headerLeft={/* back to /working_project */}
  headerRight={/* project status badge */}
  onCreate={async ({ name, description, status }) => { /* append + persistFeatures */ }}
  onUpdate={async (id, patch) => { /* map + persistFeatures */ }}
  onDelete={async (id) => { /* filter + persistFeatures */ }}
  onStatusChange={async (id, status) => { /* map + persistFeatures */ }}
/>
```

Remove local drag/edit/add-modal state that `TaskBoard` now owns.

- [ ] **Step 2: Manual verify Project board**

Run `npm run dev`. Open an existing Working Project:
- Add / edit / delete / drag still work
- Project info card still shows above the board

- [ ] **Step 3: Commit** (only if user asked)

```bash
git add src/app/working_project/[projectId]/page.tsx
git commit -m "refactor: use shared TaskBoard on working project detail"
```

---

### Task 4: Daily detail → TaskBoard

**Files:**
- Rewrite: `src/app/task/daily/[date]/page.tsx`

- [ ] **Step 1: Replace list UI with adapter + TaskBoard**

Keep route param `date`, auth redirect, Loading, invalid/missing handling as needed.

Fetch:

```ts
query(collection(db, 'daily'), where('date', '==', dateStr))
```

Map docs → board items:

```ts
{
  id: doc.id,
  name: data.title || '',
  description: data.description || undefined,
  status: normalizePeriodTaskStatus(data.status),
}
```

**Remove** `autoCompletePlans` entirely from this file.

Creates (`addDoc` to `daily`):

```ts
{
  title: name,
  description: description.trim() || null,
  date: dateStr,
  planType: 'daily',
  status, // 'next' | 'in-progress' | 'done'
  order: nextOrder, // optional: keep max(order)+1 for stable sort
  createdAt: new Date(),
}
```

Do **not** write `priority`, `timePeriod`, `startTime`.

Updates: `updateDoc` with `{ title, description, status }` (and status-only for drag).

Deletes: `deleteDoc`.

Header:
- Back link → `/task/daily`
- Title: formatted date (keep existing date label style if present)

- [ ] **Step 2: Manual verify**

Open `/task/daily/<today>`:
- Legacy “Not Started” tasks appear in Next
- Legacy “Done” in Done
- Create task → Firestore status is `next` (or chosen status)
- Drag to Done → status `done`
- No priority/time controls visible

- [ ] **Step 3: Commit** (only if user asked)

```bash
git add src/app/task/daily/[date]/page.tsx
git commit -m "feat: daily detail uses Project-style TaskBoard"
```

---

### Task 5: Weekly detail → TaskBoard

**Files:**
- Rewrite: `src/app/task/weekly/[slug]/page.tsx`

- [ ] **Step 1: Same adapter pattern**

Collection: `weekly`. Query: `where('weekStart', '==', weekStart)`.

Create payload:

```ts
{
  title: name,
  description: description.trim() || null,
  weekStart,
  planType: 'weekly',
  status,
  createdAt: new Date(),
}
```

No `priority`. Header back → `/task/weekly`; title = week range (`formatWeekRange`). Keep invalid-slug empty state + Link back.

- [ ] **Step 2: Manual verify** one week board (add / drag / edit / delete)

- [ ] **Step 3: Commit** (only if user asked)

```bash
git add src/app/task/weekly/[slug]/page.tsx
git commit -m "feat: weekly detail uses Project-style TaskBoard"
```

---

### Task 6: Monthly detail → TaskBoard

**Files:**
- Rewrite: `src/app/task/monthly/[slug]/page.tsx`

- [ ] **Step 1: Same adapter pattern**

Collection: `monthly`. Keep existing month slug validation + `month` field on writes (`selectedMonthKey` / slug as today).

Create payload:

```ts
{
  title: name,
  description: description.trim() || null,
  month: selectedMonthKey,
  planType: 'monthly',
  status,
  createdAt: new Date(),
}
```

No `priority`. Header back → `/task/monthly`.

- [ ] **Step 2: Manual verify** one month board

- [ ] **Step 3: Commit** (only if user asked)

```bash
git add src/app/task/monthly/[slug]/page.tsx
git commit -m "feat: monthly detail uses Project-style TaskBoard"
```

---

### Task 7: Daily picker progress + remove auto-complete

**Files:**
- Modify: `src/app/task/daily/page.tsx`

- [ ] **Step 1: Delete `autoCompletePlans` and all call sites**

Do not update Firestore statuses from the calendar view based on `startTime`.

- [ ] **Step 2: Fix completed counts**

Wherever counting completed tasks, use:

```ts
import { isPeriodTaskDone } from '@/lib/periodTaskStatus'

dayData.completedTasks = dayData.plans.filter((plan) => isPeriodTaskDone(plan.status)).length
```

Leave calendar layout/styling unchanged.

- [ ] **Step 3: Manual verify**

Open `/task/daily`:
- Days with only legacy `Done` still show full completion
- Days with new `done` statuses count correctly
- No background auto-complete writes when browsing the calendar

- [ ] **Step 4: Commit** (only if user asked)

```bash
git add src/app/task/daily/page.tsx
git commit -m "fix: daily calendar counts new statuses; drop auto-complete"
```

---

### Task 8: Final pass

- [ ] **Step 1: Grep for leftover UI fields on detail pages**

```bash
rg "priority|startTime|timePeriod|Not Started|autoComplete" src/app/task/daily/\[date\] src/app/task/weekly/\[slug\] src/app/task/monthly/\[slug\] src/components/tasks
```

Expected: no matches (or only comments/history none). Index page may still mention nothing for auto-complete.

- [ ] **Step 2: Typecheck**

```bash
npx tsc --noEmit
```

Expected: no errors from touched files.

- [ ] **Step 3: Smoke checklist**

1. Working Project board unchanged in behavior  
2. Daily / Weekly / Monthly boards look like Project  
3. Pickers look the same as before  
4. Old tasks still visible under mapped columns  

---

## Spec coverage

| Design decision | Task |
|-----------------|------|
| Shared TaskBoard | 2 |
| Project refactor | 3 |
| Daily/Weekly/Monthly boards | 4–6 |
| Match Project look | 2 (styles ported) |
| Fields name+description+status only | 2, 4–6 |
| Status mapping + no migration | 1, 4–6 |
| Drop priority/time/auto-complete | 4–7 |
| Pickers unchanged (except counts) | 7 |
| Boards only scope | 4–6 (no picker restyle) |
