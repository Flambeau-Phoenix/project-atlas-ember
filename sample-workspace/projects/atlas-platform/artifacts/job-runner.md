---
id: "job-runner"
projectId: "atlas-platform"
parentId: "engineering"
kind: "spec"
title: "Job Runner"
labels: ["backend", "workers"]
status: "in-review"
revision: 1
links: ["system-architecture", "node:worker-pool"]
updatedAt: "2026-05-14T10:24:00.000Z"
order: 1
---

# Job Runner

## Retries

Retry transient failures with exponential backoff. Record the final outcome in durable storage. See [[system-architecture#trade-offs]].
