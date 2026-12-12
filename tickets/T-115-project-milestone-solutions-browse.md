---
id: T-115
title: Show any passed milestone's reference solution in a project
status: todo
depends: [T-073]
decisions: [ADR-0021]
---

## Goal

In a project (T-073) the Hints tab shows the hints and the reference solution of the current
milestone only. Once a milestone has passed, the learner may want to compare their code with its
reference solution, which is unlocked but not reachable.

## Scope

- In the Hints tab (or under each passed milestone in the Brief tab), let the learner pick a
  milestone and see its unlocked reference solution, with "Show the reference solution" as now.
- Keep the current milestone the default.

## Acceptance

- Browser smoke test: after milestone 1 of the fixture project 5.91 passes, its reference solution
  can be opened while milestone 2 is current.

## Log
