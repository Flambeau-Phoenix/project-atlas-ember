---
id: "api-design"
projectId: "atlas-platform"
parentId: "design"
kind: "spec"
title: "API Design"
labels: ["backend", "api"]
status: "in-review"
revision: 2
links: ["system-architecture#architecture"]
updatedAt: "2026-05-14T10:24:00.000Z"
order: 2
---

# API Design

## Request lifecycle

Create a job with `POST /v1/jobs`. A successful request returns `202 Accepted` and the job ID.

```json
{"id": "job_207", "status": "queued"}
```

See [[system-architecture#architecture|architecture]] and [[authentication]].
