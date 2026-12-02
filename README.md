<div align="center">

<img src="frontend/public/campusbuzz-logo-dark.png#gh-dark-mode-only" alt="CampusBuzz Logo" width="320" />
<img src="frontend/public/campusbuzz-logo-light.png#gh-light-mode-only" alt="CampusBuzz Logo" width="320" />

# 🎓 CampusBuzz — Collegiate Creator & Influencer Management Platform

**CONNECT · CREATE · COLLABORATE**

*Full-Stack Collegiate Creator Network, Brand Sponsorship Portal, Event Hub & Dual-Engine Database Platform (MySQL Relational + MongoDB Atlas Cloud)*

[![React](https://img.shields.io/badge/React-18.3-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://reactjs.org/)
[![Vite](https://img.shields.io/badge/Vite-6.0-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![Node.js](https://img.shields.io/badge/Node.js-Express_4-339933?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![MySQL](https://img.shields.io/badge/MySQL-8.0%20%2F%209.x%20InnoDB-4479A1?style=for-the-badge&logo=mysql&logoColor=white)](https://www.mysql.com/)
[![MySQL Workbench](https://img.shields.io/badge/MySQL_Workbench-8.0_EER-00758F?style=for-the-badge&logo=mysql&logoColor=white)](CampusBuzz_ER_Diagram.mwb)
[![MongoDB Atlas](https://img.shields.io/badge/MongoDB-Atlas_%2B_Mongoose_9-47A248?style=for-the-badge&logo=mongodb&logoColor=white)](https://www.mongodb.com/atlas)
[![Vercel](https://img.shields.io/badge/Live_Frontend-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://campusbuzz-rosy.vercel.app)
[![Render](https://img.shields.io/badge/Live_API-Render-46E3B7?style=for-the-badge&logo=render&logoColor=black)](https://campusbuzz-api.onrender.com/api/health)

[Live App](#-live-deployment) • [1-Click Workbench](#-1-click-mysql-workbench-launch-macos) • [Tools & How It Was Built](#-how-campusbuzz-was-built--tools-used) • [MySQL & ER Diagram](#-mysql-schema-er-diagram--sql-views) • [All Changes Log](#-summary-of-all-changes-implemented) • [Local Setup](#-local-development-setup) • [API Docs](#-api-endpoints-reference)

</div>

---

## 🌐 Live Deployment & Documentation

| Service / Resource | Provider / Format | Link |
| :--- | :--- | :--- |
| **Live Web App** | Vercel | https://campusbuzz-rosy.vercel.app |
| **Backend REST API** | Render (`campusbuzz-api`) | https://campusbuzz-api.onrender.com |
| **API Health Check** | Render | https://campusbuzz-api.onrender.com/api/health |
| **Database Telemetry** | Render (`campusbuzz_db`) | https://campusbuzz-api.onrender.com/api/db-status |
| **Detailed PDF Report (With Images & Links)** | Interactive PDF (`4.0 MB`) | [CampusBuzz_Project_Documentation.pdf](CampusBuzz_Project_Documentation.pdf) |
| **Native Workbench EER Model** | `.mwb` (21 Tables · 22 FKs · 4 Views) | [CampusBuzz_ER_Diagram.mwb](CampusBuzz_ER_Diagram.mwb) |
| **Source Repository** | GitHub (`main`) | https://github.com/ranjann-07/Campusbuzz |

> **Notes:**
> - **Cloud Hosting**: Render runs on the free tier (~15–50s cold start after idle) and connects to **MongoDB Atlas** because cloud servers cannot reach a developer's `localhost:3306`.
> - **Local Relational MySQL Mode**: Running locally connects Express (`mysql2/promise`) directly to local **MySQL** (`campusbuzz_db` v`9.7.1`) for full DBMS & MySQL Workbench integration.

---

## ⚡ 1-Click MySQL Workbench Launch (macOS)

Click any local link below (inside local Markdown viewers, Antigravity, or the clickable buttons inside [`CampusBuzz_Project_Documentation.pdf`](CampusBuzz_Project_Documentation.pdf)) or double-click [`Open_MySQL_Workbench.command`](Open_MySQL_Workbench.command) in Finder to open MySQL Workbench straight into the CampusBuzz ER Diagram and SQL Queries on your MacBook:

- **Open ER Diagram directly in MySQL Workbench**: [`CampusBuzz_ER_Diagram.mwb`](file:///Users/ranjankumar/Downloads/campussbuzz%202/CampusBuzz_ER_Diagram.mwb)
- **Start MySQL Server + Open ER Diagram & Showcase Queries**: [`Open_MySQL_Workbench.command`](file:///Users/ranjankumar/Downloads/campussbuzz%202/Open_MySQL_Workbench.command)
- **Open SQL Showcase Script**: [`campusbuzz_mysql_showcase.sql`](file:///Users/ranjankumar/Downloads/campussbuzz%202/backend/campusbuzz_mysql_showcase.sql)

*(GitHub web strips `file://` links for browser security — when browsing on GitHub.com, use the repository links [`Open_MySQL_Workbench.command`](Open_MySQL_Workbench.command), [`CampusBuzz_ER_Diagram.mwb`](CampusBuzz_ER_Diagram.mwb), and [`CampusBuzz_Project_Documentation.pdf`](CampusBuzz_Project_Documentation.pdf).)*

---

## 🌟 Overview

**CampusBuzz** is a full-stack creator management and university social platform built for student influencers, campus societies, event organizers, and sponsoring brands across India.

Designed with a dual-theme glassmorphic interface (**Light ☀️ & Dark 🌙**), an interactive **BuzzBot 3D Mascot**, and a rich relational dataset (**10,200 students**, **9,755 social posts**, **25 campus events**, **20 brand campaigns**, **6 campus clubs**, **12 colleges**, and **24 departments**), CampusBuzz runs seamlessly on **both relational MySQL (InnoDB + Foreign Keys + Views)** and **MongoDB Atlas**.

---

## 🏗️ System Architecture & How CampusBuzz Was Built

CampusBuzz uses a three-tier client–server design with an automatic **Dual-Engine Database Router** (`backend/config/db.js`):
1. **Frontend SPA (`frontend/`)** built with **React 18 + Vite 6 + Tailwind CSS**, using centralized API routing (`src/config/api.js`) to target either local Vite proxy (`/api` -> `localhost:5001`) or cloud Render (`VITE_API_URL`).
2. **Backend API (`backend/server.js`)** powered by **Node.js + Express 4**, handling authentication (`bcryptjs` + 7-day JWT), CORS, search, analytics, and database delegation (`mysqlHandlers.js` vs `models/index.js`).
3. **Database Layer**:
   - **Local / Relational Mode**: Connects via `mysql2/promise` pool to **MySQL 9.7.1** (`campusbuzz_db`), executing parameterized SQL (`?`), multi-table `JOIN`s, saved SQL Views, and live `activity_log` telemetry.
   - **Cloud Production Mode**: Connects via **Mongoose 9** to **MongoDB Atlas**, preserving full functionality across Render + Vercel deployments.

```mermaid
flowchart LR
    User["🌐 Student / Admin Browser"] -->|"HTTPS / Local Vite Proxy"| Frontend["⚛️ React 18 + Vite 6\nTailwind CSS + Framer Motion"]
    Frontend -->|"REST API + JWT Auth"| API["⚙️ Express 4 API Server\nbackend/server.js"]
    API -->|"MYSQL_HOST / DB_DRIVER=mysql\n(mysql2/promise Pool)"| MySQL[("🐬 MySQL 8.0 / 9.x\ncampusbuzz_db\n21 Tables · 22 FKs · 4 Views")]
    API -->|"MONGODB_URI\n(Mongoose 9 Pool)"| Atlas[("🍃 MongoDB Atlas\ncampusbuzz_db")]
```

---

## 🧰 Tools, Libraries & Software Stack Used

| Layer | Tools, Packages & Software Used | Purpose |
| :--- | :--- | :--- |
| **Frontend UI & Styling** | `React ^18.3.1`, `Vite ^6.0.1`, `Tailwind CSS ^3.4.16`, `PostCSS`, `Autoprefixer` | Responsive multi-view SPA, Dark/Light glassmorphic design, `/api` dev proxy, production bundler |
| **Interactive Animations & Icons** | `Framer Motion ^11.11.17`, `Three.js ^0.170.0`, `Lucide React ^0.460.0`, `Canvas Confetti` | **BuzzBot** cursor/typing mascot, smooth transitions, celebratory micro-interactions |
| **Backend API & Auth** | `Node.js`, `Express ^4.22.1`, `cors ^2.8.5`, `dotenv ^17.3.1`, `bcryptjs ^3.0.3`, `jsonwebtoken ^9.0.3` | 30+ REST endpoints, CORS origin validation, bcrypt password verification, JWT Bearer auth |
| **MySQL & DBMS Modeling** | **MySQL 9.7.1** (Homebrew InnoDB), `mysql2 ^3.16.2`, **MySQL Workbench 8.0.47 CE**, Python GRT | 21-table schema (`campusbuzz_db`), 22 foreign keys, 4 SQL views, native `.mwb` EER Diagram & Workbench workspace tabs |
| **Cloud NoSQL Database** | **MongoDB Atlas** (`8.0.39`), `Mongoose ^9.13.0` | Cloud production persistence (`CampusBuzzCluster`) with chunked seeding |
| **Deployment & Tooling** | **Git & GitHub**, **Vercel**, **Render**, Mermaid Diagrams, Chrome Headless PDF, Pillow | Automated CI/CD deploys from `main`, diagram rendering, interactive documentation PDF generation |

---

## 🐬 MySQL Schema, ER Diagram & SQL Views

### Visual MySQL Workbench EER Diagram (`21 Tables · 4 Views · 22 Foreign Keys`)

<div align="center">
  <img src="docs/CampusBuzz_ER_Diagram.png" alt="CampusBuzz MySQL Workbench EER Diagram" width="100%" />
</div>

### MySQL Database Artifacts

| Artifact | Path | Contents |
| :--- | :--- | :--- |
| **Native Workbench EER Model** | [`CampusBuzz_ER_Diagram.mwb`](CampusBuzz_ER_Diagram.mwb) | Reverse-engineered physical EER Diagram with **21 InnoDB tables**, **4 SQL views**, and **all 22 Foreign Key (`1:N`) connections** |
| **High-Res ER Diagram Preview** | [`docs/CampusBuzz_ER_Diagram.png`](docs/CampusBuzz_ER_Diagram.png) | Exported A0 vector render of the complete MySQL Workbench diagram |
| **MySQL Showcase & Views Script** | [`backend/campusbuzz_mysql_showcase.sql`](backend/campusbuzz_mysql_showcase.sql) | Schema audit, `ALTER TABLE` migration, 4 saved `VIEW`s, multi-table `JOIN`s, `GROUP BY` analytics & subqueries |
| **1-Click macOS Launcher** | [`Open_MySQL_Workbench.command`](Open_MySQL_Workbench.command) | Ensures MySQL daemon is running and opens both the `.mwb` ER diagram & `.sql` showcase script in Workbench |
| **Relational Schemas** | [`backend/schema.sql`](backend/schema.sql), [`backend/schema_v2.sql`](backend/schema_v2.sql) | Base DDL table definitions, indexes & constraints |
| **Full Engineering PDF Report** | [`CampusBuzz_Project_Documentation.pdf`](CampusBuzz_Project_Documentation.pdf) | Complete architecture breakdown, screenshots, MySQL diagrams, verification results & clickable Workbench buttons |

### Saved MySQL Views (`campusbuzz_db`)
1. `v_creator_leaderboard` — Left-joins `students` with aggregated `posts` (`total_posts`, `total_likes_received`, `match_score`)
2. `v_campaign_applications_detail` — 3-table `INNER JOIN` across `campaign_applications`, `campaigns`, and `students`
3. `v_event_registration_summary` — Left-joins `events` with `event_registrations` & seat `fill_percentage`
4. `v_collaboration_pipeline` — 4-table `JOIN` across `collaborations`, `campaigns`, `creators`, and `messages`

### Interactive Mermaid Entity-Relationship Diagram

```mermaid
erDiagram
    COLLEGES ||--o{ DEPARTMENTS : contains
    USERS ||--o{ CREATORS : maps_to
    STUDENTS ||--o{ POSTS : authors
    POSTS ||--o{ POST_LIKES : receives
    STUDENTS ||--o{ POST_LIKES : likes
    POSTS ||--o{ POST_COMMENTS : has
    STUDENTS ||--o{ POST_COMMENTS : writes
    STUDENTS ||--o{ FOLLOWERS : follows
    STUDENTS ||--o{ NOTIFICATIONS : receives
    STUDENTS ||--o{ STUDENT_ACTIVITIES : logs
    CLUBS ||--o{ CLUB_MEMBERS : has
    STUDENTS ||--o{ CLUB_MEMBERS : joins
    CAMPAIGNS ||--o{ CAMPAIGN_APPLICATIONS : receives
    STUDENTS ||--o{ CAMPAIGN_APPLICATIONS : submits
    CAMPAIGNS ||--o{ COLLABORATIONS : sponsors
    CREATORS ||--o{ COLLABORATIONS : participates
    COLLABORATIONS ||--o{ MESSAGES : threads
    EVENTS ||--o{ EVENT_REGISTRATIONS : tracks
    STUDENTS ||--o{ EVENT_REGISTRATIONS : rsvps
    EVENTS ||--o{ EVENT_INFLUENCERS : hosts
    CREATORS ||--o{ EVENT_INFLUENCERS : guests
```

---

## 📝 Summary of All Changes Implemented

| Component / File | Change Summary |
| :--- | :--- |
| **`backend/config/db.js`** | Added dual-mode DB initialization (`mysql2/promise` pool with `dateStrings: true` & auto `verification_status` column check when `MYSQL_HOST` / `DB_DRIVER=mysql` is active, plus seamless MongoDB Atlas support in Render). |
| **`backend/db/mysqlHandlers.js`** | Built complete parameterized MySQL REST router for all 30+ routes (student/user `bcryptjs` login, `JOIN`-enriched collaborations, live `activity_log` telemetry, dynamic `AVG(engagement_rate)` match scoring, analytics, and admin approvals). |
| **`backend/server.js`** | Mounted `createMysqlRouter` for `getDbMode() === 'mysql'` and updated production DB middleware guard. |
| **`backend/campusbuzz_mysql_showcase.sql`** | Authored & verified 4 SQL `VIEW`s, schema/FK integrity audit queries, `JOIN`s, `GROUP BY/HAVING`, and subqueries directly against `campusbuzz_db`. |
| **`CampusBuzz_ER_Diagram.mwb` & Workbench Tabs** | Generated native Workbench EER Model (21 tables, 4 views, 22 FKs) and injected `CampusBuzz Live Views` + `CampusBuzz Full Showcase` tabs + `My Snippets` into local Workbench workspaces (`root`, `my connection`, `raa`). |
| **`Open_MySQL_Workbench.command` & `docs/CampusBuzz_ER_Diagram.png`** | Created 1-click macOS Workbench launcher and exported high-resolution ER diagram image directly from Workbench. |
| **`frontend/src/views/SettingsView.jsx`** | Connected profile updates to live `PUT /api/students/:id` endpoint with active database toast feedback (`MySQL` / `MongoDB Atlas`). |
| **`frontend/src/views/DashboardOverview.jsx` & `AdminPanel.jsx`** | Replaced static `5,200+` post counter with live `9,755+ Posts` telemetry and added live `MySQL 9.7.1` / `campusbuzz_db` diagnostics. |
| **`CampusBuzz_Project_Documentation.pdf` & `README.md`** | Updated full PDF documentation with ER diagram, screenshots, clickable macOS links, complete tools breakdown, and synced everything to GitHub, Vercel & Render. |

---

## ✨ Key Features

- 🤖 **Interactive BuzzBot Mascot (`InteractiveRobotMascot`)**: Cursor & typing eye-tracking, password hiding/reaction animations, and floating thought bubbles on login/signup.
- 👥 **10,200+ Student Creator Directory**: Search by Student ID (`CB-2026-XXXXX`), name, username, or department; filter across universities (**Shoolini University (781 verified creators)**, Delhi University, IIT Bombay, NIFT Delhi, BITS Pilani, Ashoka University, etc.).
- 👁️ **Slide-Out `DetailDrawer` & Persistent Settings**: Inspect creator analytics/posts live and persist profile changes via `PUT /api/students/:id`.
- 🧠 **AI Influencer Match Score Engine**: Dynamic `0–100` match scoring computed from live engagement and follower reach averages.
- 📅 **Campus Events & Interactive Calendar**: Schedule events, filter upcoming/completed fests, and manage live RSVP seat registrations.
- 📢 **Live Collegiate Social Feed (`9,755+ Posts`)**: Explore & Trending feeds, post creation/deletion, likes, comments, and bookmarks.
- 💼 **Brand Campaigns & Collaboration Chat**: Launch/apply for campaigns, track collaboration pipeline statuses, and chat in real time.
- 🏛️ **Campus Clubs, Analytics & Admin Governance**: Join/leave societies, monitor `MySQL` or `MongoDB Atlas` health telemetry, and approve creator verification badges.
- 🌗 **High-Contrast Light & Dark Modes**: Full Light & Dark styling, collapsible sidebar drawer, and responsive layout.

---

## 📁 Project Structure

```
CampusBuzz/
├── .gitignore                        # Ignores node_modules, .env files, dist/, logs
├── package.json                      # Workspace helper scripts
├── render.yaml                       # Render Blueprint for backend Web Service
├── Open_MySQL_Workbench.command      # 1-Click macOS launcher for Workbench + MySQL
├── CampusBuzz_ER_Diagram.mwb         # Native MySQL Workbench EER Model & ER Diagram
├── CampusBuzz_Project_Documentation.pdf # Complete PDF documentation with clickable links
├── README.md                         # Project documentation & setup guide
├── IMPORT_INSTRUCTIONS.md            # SQL/CSV dataset import notes
│
├── docs/
│   └── CampusBuzz_ER_Diagram.png     # Exported high-res Workbench ER Diagram image
│
├── backend/                          # Node.js + Express Dual-DB API
│   ├── .env.example                  # MySQL & MongoDB Atlas configuration template
│   ├── package.json                  # Express, mysql2, Mongoose 9, JWT, bcryptjs, cors
│   ├── server.js                     # Express entrypoint, CORS, JWT & dual DB routing
│   ├── schema.sql                    # Base relational MySQL schema (v1)
│   ├── schema_v2.sql                 # Extended 10K relational MySQL schema (v2)
│   ├── campusbuzz_mysql_showcase.sql # Workbench demo script (4 views + JOIN/GROUP BY queries)
│   ├── config/
│   │   ├── db.js                     # Auto-selects MySQL (mysql2) or MongoDB Atlas (Mongoose)
│   │   └── seedData.js               # Default charts, activities & starter data
│   ├── db/
│   │   └── mysqlHandlers.js          # Parameterized MySQL REST API & relational JOIN handlers
│   ├── models/
│   │   └── index.js                  # Mongoose schemas for MongoDB Atlas mode
│   ├── data/
│   │   ├── mongo_seed.json.gz        # Compressed full snapshot (10.2K students, 9.7K posts)
│   │   └── csv/                      # Relational CSV exports
│   └── scripts/
│       ├── seedMongo.js              # Idempotent MongoDB Atlas seeder
│       └── ...                       # Schema & seed utilities
│
└── frontend/                         # React 18 + Vite 6 + Tailwind CSS SPA
    ├── vercel.json                   # Vercel SPA rewrite fallback & security headers
    ├── .env.example                  # Frontend env template (VITE_API_URL)
    ├── vite.config.js                # Dev server & local /api proxy -> :5001
    ├── tailwind.config.js            # Custom neon colors, animations & dark mode
    ├── package.json                  # React, Framer Motion, Lucide, Canvas Confetti, Three.js
    ├── public/                       # Theme-aware CampusBuzz PNG logos & assets
    └── src/
        ├── App.jsx                   # View router & global modal/drawer orchestration
        ├── index.css                 # Glassmorphism + comprehensive Light/Dark mode styles
        ├── config/
        │   └── api.js                # Centralized VITE_API_URL resolver & auth headers
        ├── context/
        │   └── AppContext.jsx        # Auth state, JWT persistence, theme & global CRUD actions
        ├── components/               # Navbar, GlobalSidebarDrawer, DetailDrawer, RobotMascot, Charts
        └── views/                    # LoginPage, LandingPage, DashboardOverview, Feed, Settings, AdminPanel...
```

---

## 🛠️ Local Development Setup

### Prerequisites
- **Node.js** `>= 18.0.0` & **npm** `>= 9.0.0`
- **MySQL 8.0 / 9.x** + **MySQL Workbench** *(for Relational MySQL Mode)* OR a **MongoDB Atlas** cluster URI *(for Cloud NoSQL Mode)*

### 1. Clone & Install Dependencies
```bash
git clone https://github.com/ranjann-07/Campusbuzz.git
cd Campusbuzz
npm run install:all
```

### 2. Configure Database Mode (`backend/.env`)
```bash
cp backend/.env.example backend/.env
```

#### Option A: Run Locally on MySQL (`campusbuzz_db`) — Recommended for DBMS / Workbench Inspection
```bash
mysql -u root -e "CREATE DATABASE IF NOT EXISTS campusbuzz_db;"
mysql -u root campusbuzz_db < backend/schema_v2.sql
mysql -u root campusbuzz_db < backend/campusbuzz_mysql_showcase.sql
```
Set these values in `backend/.env` (leave `MONGODB_URI` commented/unset):
```env
PORT=5001
JWT_SECRET=your_random_local_secret
MYSQL_HOST=localhost
MYSQL_PORT=3306
MYSQL_USER=root
MYSQL_PASSWORD=
MYSQL_DATABASE=campusbuzz_db
```
Double-click [`Open_MySQL_Workbench.command`](Open_MySQL_Workbench.command) (or open [`CampusBuzz_ER_Diagram.mwb`](CampusBuzz_ER_Diagram.mwb)) to view the ER Diagram, 22 foreign keys, and saved views inside MySQL Workbench.

#### Option B: Run on MongoDB Atlas
Set `MONGODB_URI` in `backend/.env` (and run `npm run seed:mongo` inside `backend/` on first run):
```env
NODE_ENV=development
PORT=5001
JWT_SECRET=your_random_local_secret
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/campusbuzz_db?retryWrites=true&w=majority
MONGODB_DB_NAME=campusbuzz_db
CORS_ORIGIN=http://localhost:3000
```

### 3. Run Backend & Frontend
Start the Express API (`http://localhost:5001`):
```bash
npm run dev:backend
```
In a second terminal, start the Vite frontend:
```bash
npm run dev:frontend
```
Open **`http://localhost:3000/`** (or the Vite URL printed in terminal) in your browser.

---

## 🚀 Production Deployment (Vercel + Render)

### 1. Backend Deployment on Render
1. Push to GitHub (`origin/main`).
2. **Render Dashboard** auto-deploys via [`render.yaml`](render.yaml) (`rootDir: backend`, `buildCommand: npm install`, `startCommand: npm start`, `healthCheckPath: /api/health`).
3. Database options in Render Environment Variables:
   - **MongoDB Atlas (Active Cloud Default)**: Set `MONGODB_URI` and `MONGODB_DB_NAME=campusbuzz_db`.
   - **Cloud MySQL (Optional — TiDB Cloud / Railway MySQL)**: Set `DB_DRIVER=mysql`, `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD`, and `MYSQL_DATABASE=campusbuzz_db`.
4. CORS configuration: `FRONTEND_URL=https://campusbuzz-rosy.vercel.app`, `CORS_ORIGIN=https://campusbuzz-rosy.vercel.app`, `ALLOW_VERCEL_PREVIEWS=true`.

### 2. Frontend Deployment on Vercel
1. Connected to `ranjann-07/Campusbuzz` (`main`), **Root Directory**: `frontend` (`npm run build` -> `dist`, using [`frontend/vercel.json`](frontend/vercel.json)).
2. Environment Variable: `VITE_API_URL=https://campusbuzz-api.onrender.com`.

---

## 🔑 Demo Login Accounts

| User | Role | Email | Password | Student ID | College |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Aanya Sharma** | Collegiate Creator | `aanya@campus.edu` | `password123` | `CB-2026-00001` | Shoolini University |
| **Arjun Mehta** | Tech Creator | `arjun@iitb.ac.in` | `password123` | `CB-2026-00002` | IIT Bombay |
| **Admin Karan** | Superadmin | `admin@campusbuzz.com` | `adminpassword` | `CB-2026-00004` | CampusBuzz HQ |

---

## 🔌 API Endpoints Reference

| Category | Method & Route | Purpose |
| :--- | :--- | :--- |
| **System** | `GET /api/health`, `GET /api/db-status` | Server health & active DB engine telemetry (`mysql` / `mongodb`) |
| **Auth** | `POST /api/auth/login`, `POST /api/auth/register` | JWT login (`bcryptjs` verified across `students`/`users`) & registration |
| **Dashboard** | `GET /api/dashboard/stats`, `GET /api/analytics`, `GET /api/match-score` | Live database metrics, `activity_log` & AI match scoring |
| **Search** | `GET /api/search?q=...` | Global search across students, creators, posts, events, campaigns & clubs |
| **Students / Creators** | `GET /api/students`, `GET /api/creators`, `POST /api/creators`, `GET /api/students/:id`, `PUT /api/students/:id` | Paginated directory, profile details & live Settings update |
| **Social Feed** | `GET /api/posts`, `POST /api/posts`, `DELETE /api/posts/:id`, `POST /api/posts/:id/like`, `GET / POST /api/posts/:id/comments` | Feed pagination, likes & comment threads |
| **Events** | `GET /api/events`, `POST /api/events`, `POST /api/events/:id/register`, `POST /api/events/:id/unregister` | Upcoming/completed events & RSVP seat management |
| **Campaigns** | `GET /api/campaigns`, `POST /api/campaigns`, `POST /api/campaigns/:id/apply`, `POST /api/campaigns/:id/cancel` | Brand briefs, sponsorships & creator applications |
| **Clubs & Collabs** | `GET /api/clubs`, `POST /api/clubs/:id/join`, `POST /api/clubs/:id/leave`, `GET / PUT /api/collaborations/:id`, `GET / POST /api/collaborations/:id/messages` | Student clubs & persistent relational collaboration chat |
| **Admin** | `GET /api/admin/overview`, `PUT /api/admin/verify-creator/:id` | Admin queue metrics & creator verification badge updates |

---

<div align="center">

**Built with ❤️ for Collegiate Creators & University Communities**  
*© 2026 CampusBuzz Inc.*

</div>
