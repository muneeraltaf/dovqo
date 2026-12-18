# Dovqo

A modern task management application. The Personal Task Management module is complete; Team Workspace screens remain intentional placeholders until the self-hosted backend phase.

## Personal task features

- Create, edit, duplicate, complete, archive, restore, and delete tasks
- Title, description, start/due datetimes, priority, progress, status, and timestamps
- Manual progress updates with automatic completion at 100%
- Overdue classification derived from deadlines
- Comment threads and an append-only progress/activity history with author, text, previous/new progress, and timestamps
- Sidebar views: All Tasks, Pending, Overdue, Completed, Archived
- Task detail drawer with comments, progress updates, and all task actions
- Dashboard with totals, pending, overdue, completed, due today, upcoming deadlines, and completion statistics
- Form validation, duplicate-submission prevention, destructive-action confirmations, loading/empty/error states
- Local storage persistence with migration from the original todo format
- Optional Intelligent Mode for local ML-based completion-date suggestions and deadline-shift risk

## Intelligent Mode

Enable Intelligent Mode in Settings or in the task form. Select a task category and recurrence to get estimates from the original trained Logistic Regression and Histogram Gradient Boosting models. Forecasts use creation-date lead time and support deadlines 3–21 calendar days after creation. Task deadlines remain under the user's control, and the preference is saved per local account. Model inference runs entirely in the browser.

See [ML training and evaluation](docs/intelligent-layer-model-training.md) and [model export instructions](ml/README.md).

## Architecture

```txt
src/
  app/          app entry, providers, routing
  components/   ui primitives, layout, task components
  hooks/        task data and task manager logic
  pages/        dashboard, settings, personal and team pages
  services/     storage adapters and future API client
  types/        shared TypeScript types
  lib/          date, validation, filter, and factory helpers
  styles/       shell styles on top of the existing token stylesheet
```

Business logic lives in hooks/services; components stay presentational. `TaskStorage` is the boundary that a future API-backed adapter will implement.

## Scripts

```bash
npm install
npm run dev        # start Vite dev server
npm run test       # run domain and persistence tests
npm run typecheck  # TypeScript check
npm run build      # production build
npm run preview    # preview production build
```

Tests cover CRUD, validation, filtering, overdue deadlines, progress history, comments, duplication, archive/restore, completion toggling, and persistence across storage adapter instances.

## Backend plan

The intended backend is self-hosted: a typed Node/Fastify API with PostgreSQL, REST for CRUD/loads, WebSockets or SSE for multi-user sync, server-enforced team permissions, and optimistic concurrency via a task `version` column.
