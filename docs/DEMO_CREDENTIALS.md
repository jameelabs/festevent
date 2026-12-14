# Festevent Developer Demo Credentials

> **Internal developer reference only.** Do not display these credentials on public landing pages, login screens, or client-facing UI. This file lives outside `/public/` so it is not served by the static web server.

All seeded demo accounts below correspond to `worker/seed.sql` for the default demo tenant **`festevent-2026`** (`Festevent Arts & Cultural Campus 2026`).

## Portal Accounts

| Role | Portal URL | Login ID / Email | Username | Password | Scope |
| --- | --- | --- | --- | --- | --- |
| Festival Admin | `/login` | `admin@festevent.app` | `admin` | `admin123` | Tenant `fe-tenant-0001` (`festevent-2026`) |
| Platform Superadmin | `/login` | `superadmin@festevent.app` | `superadmin` | `super123` | Multi-tenant Super Admin control center |
| Team Leader | `/team/login` | `tl_demo` (`teamleader@festevent.app`) | `tl_demo` | `team123` | Emerald House (`fe-org-0001`) |

> Note: On `/team/login`, switch from the 6-digit PIN keypad to standard password mode (`Use standard password with letters`) to sign in with `team123`.

## Digital Judging Desk (`/judge`)

- **Demo 6-Character Judge Passkey:** `FE2026`
  - Assigned to schedule `fe-sched-03` (Poetry Recitation, ongoing) and judge `Dr. Lakshmi Menon` (`fe-judge-01`), pre-approved (`status: 'approved'`).

### Seeded Judge Login PINs

| Judge | ID | Specialization | Login PIN |
| --- | --- | --- | --- |
| Dr. Lakshmi Menon | `fe-judge-01` | Classical Music, Stage | `4411` |
| Prof. Thomas Mathew | `fe-judge-02` | Elocution, Debate, Literary | `4422` |
| Ustad Rafiq Ahmed | `fe-judge-03` | Music, Group Song, Poetry | `4433` |

## Seeded Stage PINs

| Venue | ID | Stage PIN |
| --- | --- | --- |
| Main Auditorium — Stage 1 | `fe-venue-01` | `1001` |
| Harmony Hall — Stage 2 | `fe-venue-02` | `1002` |
| Literary Pavilion — Hall 3 | `fe-venue-03` | `1003` |

## Public Demo Microsite

- Tenant preview path: `/t/festevent-2026`
- Source seed file: `worker/seed.sql`
