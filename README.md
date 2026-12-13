# Suga Health Page

The four Suga.health portals (Patient, Care Coordinator, Doctor and Pharmacy), connected into one workflow.

| Folder | What it is |
| --- | --- |
| `separate pages/` | The original client-approved portals, untouched |
| `suga-health-connected/` | Phase 1: the four portals linked in plain HTML (works end to end, data in the browser) |
| `suga-health-app/` | Phase 2: the real app in React + Node.js + PostgreSQL (in progress) |
| `tools/` | Build script for phase 1 and browser checks |

**Start here:** [CLAUDE.md](CLAUDE.md) has the rules, what's done, what's left, and how to run everything.
Claude Code reads that file automatically.

Quick start:

```bash
cd suga-health-app
npm run setup
npm run dev      # then open http://localhost:5173/doctor
```

The designs are approved by the client. Don't change the look or wording of any page.
