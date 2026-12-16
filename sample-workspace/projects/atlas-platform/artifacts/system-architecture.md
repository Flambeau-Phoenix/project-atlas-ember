---
id: "system-architecture"
projectId: "atlas-platform"
parentId: "design"
kind: "design"
title: "System Architecture"
labels: ["architecture", "backend", "v1"]
status: "in-review"
revision: 4
links: ["api-design", "node:api-gateway", "node:job-queue"]
updatedAt: "2026-05-14T10:24:00.000Z"
order: 1
summary: "Service boundaries, data flow, and infrastructure for the Atlas Platform."
---

# System Architecture

## Context

Atlas is a local-first workflow engine for scheduling and running background jobs. This document defines service boundaries and traces a job from request to completion.

## Architecture

Requests enter through the [[node:api-gateway|API Gateway]], which validates the payload and moves the work to a durable queue.

<!-- ember:architecture -->

## Trade-offs

| Decision | Rationale |
| --- | --- |
| Asynchronous execution | Keeps request latency independent of job duration. |
| Durable queue | Improves retry behavior at the cost of another dependency. |

## Goals / Non-Goals

- **Goal:** At-least-once delivery with observable job state.
- **Non-goal:** Exactly-once delivery across external systems.

## Open Questions

- [ ] Should job priorities be tenant-specific?

## Verification

- [x] Confirm payload validation at the gateway.
- [ ] Run a worker failure and retry drill.
- [ ] Compare results against the [[capacity-plan|capacity model]].
