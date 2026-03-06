# Solus City

Solus City is an Android-first, text-based crime RPG on Solana.
Players authenticate with a mobile wallet, build stats, buy units/equipment, fight players or NPCs, climb RP leaderboards, and join syndicates.

## Contents
1. Overview
2. Tech Stack
3. Project Structure
4. Core Gameplay Systems
5. API Overview
6. Quick Start
7. Configuration
8. Scripts
9. Development Workflow
10. Troubleshooting

## Overview

This repository contains:
- `seeker-wars-server`: Fastify + Prisma + PostgreSQL backend API.
- `seekerwarsmobile`: React Native app (Android-focused) using Solana Mobile Wallet Adapter.

The app loop:
1. Connect wallet and sign challenge.
2. Receive JWT and load profile.
3. Earn income passively, spend energy/nerve on activities.
4. Buy units/equipment, fight, and progress via XP/RP.

## Tech Stack

Server:
- Node.js + TypeScript
- Fastify
- Prisma ORM
- PostgreSQL
- Zod request validation
- JWT auth

Mobile:
- React Native `0.84.1`
- React Navigation (stack + bottom tabs)
- Solana Mobile Wallet Adapter
- Reanimated + Linear Gradient for visual effects
- Axios API client

## Project Structure

```text
seeker wars/
|-- README.md
|-- SETUP.md
|-- seeker-wars-server/
|   |-- prisma/
|   |   |-- schema.prisma
|   |   `-- seed.ts
|   `-- src/
|       |-- index.ts
|       |-- lib/
|       `-- routes/
`-- seekerwarsmobile/
    |-- App.tsx
    |-- src/
    |   |-- api/
    |   |-- components/
    |   |-- navigation/
    |   `-- screens/
    `-- android/
```

## Core Gameplay Systems

Economy and bars:
- Passive cash income (offline accrual, capped).
- Energy and nerve regenerate over time.
- Happiness affects training efficiency.

Combat:
- AP/DP derived from base stats + inventory bonuses (+ syndicate AP buff).
- Player vs Player and Player vs NPC battles.
- Loot, RP changes, XP gains, cooldowns, and hospitalization.

Hospitalization:
- Defeat can set `hospitalUntil`.
- Recent server behavior ensures HP restores to full after hospital time expires.

Progression:
- XP-based leveling with max health growth.
- Crimes and gym training as growth loops.

Social layer:
- Attack logs with revenge availability.
- Syndicates (create, join, leave, leaderboard, AP buff).

## API Overview

Base URL:
- Local dev server: `http://localhost:3000`
- Android emulator from app: `http://10.0.2.2:3000`

Auth:
- `GET /health`
- `GET /auth/challenge?wallet=<pubkey>`
- `POST /auth/verify`

Player and progression:
- `GET /me`
- `GET /events`
- `GET /crimes`
- `POST /crimes/commit`
- `POST /gym/train`

Combat and targets:
- `GET /targets`
- `POST /battle/attack`
- `GET /logs/attacks`

Economy:
- `GET /shop/items`
- `POST /shop/buy`

Leaderboards:
- `GET /leaderboard`
- `GET /leaderboard/syndicates`

Syndicates:
- `POST /syndicates`
- `GET /syndicates`
- `GET /syndicates/:id`
- `POST /syndicates/:id/join`
- `POST /syndicates/leave`

Auth note:
- All routes except `/health`, `/auth/challenge`, and `/auth/verify` require a bearer token.

## Quick Start

For a complete Windows walkthrough, follow `SETUP.md`.
This section is a fast path for developers.

### 1) Start the backend

```bash
cd seeker-wars-server
cp .env.example .env
```

Set `.env` values:

```env
DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/seekerwars"
JWT_SECRET="use-a-long-random-secret-at-least-32-chars"
PORT=3000
```

Then run:

```bash
npm install
npm run db:migrate
npm run db:seed
npm run dev
```

Verify health:
- Open `http://localhost:3000/health`
- Expected response: `{"status":"ok"}`

### 2) Start the mobile app (Android)

```bash
cd seekerwarsmobile
npm install
npx react-native run-android
```

Requirements:
- Android emulator/device running.
- Phantom wallet installed and configured to Devnet.

If you use a physical device, update `seekerwarsmobile/src/config.ts` with your LAN IP.

## Configuration

Server env vars:
- `DATABASE_URL`: PostgreSQL connection string.
- `JWT_SECRET`: JWT signing secret.
- `PORT`: API port (default `3000`).

Mobile API config:
- File: `seekerwarsmobile/src/config.ts`
- Emulator default: `http://10.0.2.2:3000`
- Physical device: `http://<your-lan-ip>:3000`

## Scripts

Server (`seeker-wars-server/package.json`):
- `npm run dev`: start API with hot reload.
- `npm run build`: compile TypeScript.
- `npm run start`: run compiled server.
- `npm run db:migrate`: create/apply Prisma migrations.
- `npm run db:seed`: seed baseline data.
- `npm run db:studio`: open Prisma Studio.

Mobile (`seekerwarsmobile/package.json`):
- `npm run android`: run Android build.
- `npm run start`: start Metro.
- `npm run lint`: run ESLint.
- `npm run test`: run Jest tests.

## Development Workflow

Recommended daily flow:
1. Start PostgreSQL.
2. Run server: `npm run dev` in `seeker-wars-server`.
3. Run app: `npx react-native run-android` in `seekerwarsmobile`.
4. Connect wallet and test core paths:
   - `/me` loads profile.
   - Buy from shop.
   - Attack target (player or NPC).
   - Check logs and leaderboards.

Database changes:
1. Update `prisma/schema.prisma`.
2. Run `npm run db:migrate`.
3. Update `prisma/seed.ts` if needed.

## Troubleshooting

Build or runtime failures commonly come from environment setup.
Use `SETUP.md` for detailed Windows fixes.

Quick checks:
- API up: `http://localhost:3000/health`.
- Emulator connected: `adb devices`.
- Correct API URL in mobile config.
- PostgreSQL running and `seekerwars` DB exists.
- Wallet installed and set to Devnet.

Reanimated/worklets issue:
- If Android build fails with missing worklets, ensure both are installed:
- `react-native-reanimated`
- `react-native-worklets`

Port conflicts:
- If `3000` is occupied, change server `PORT` and mobile API URL to match.

---

If you are onboarding on Windows for the first time, start at `SETUP.md` and follow it end to end.
