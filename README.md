# Moneywise — Expense Tracker

A full-stack income and expense tracker with personal accounts, protected financial records, SQLite storage, monthly summaries, and a six-month report chart.

## Requirements
- Node.js 18 or newer
- npm

## Run locally
1. Open a terminal in this folder.
2. Install packages: `npm install`
3. Start the app: `npm start`
4. Open [http://localhost:3000](http://localhost:3000) and create an account.

The app creates `finance.db` automatically. Transactions are private to the signed-in account. Sign-in sessions reset when you stop the local server. Amounts are displayed in Indian rupees (INR).

## Features
- Account registration, sign-in, and sign-out with bcrypt password hashes and server-side sessions.
- Add, edit, and delete income and expense records with categories, dates, and decimal amounts.
- Monthly income, expense, and net summaries; six-month report chart; recent activity list.
- Responsive dashboard and validation for account and transaction input.

## API
| Method | Endpoint | Access |
| --- | --- | --- |
| POST | `/api/auth/register` | Create account and sign in |
| POST | `/api/auth/login` | Sign in |
| POST | `/api/auth/logout` | Sign out |
| GET | `/api/auth/me` | Current account |
| GET | `/api/transactions` | List own transactions |
| POST | `/api/transactions` | Add a transaction |
| PUT | `/api/transactions/:id` | Update own transaction |
| DELETE | `/api/transactions/:id` | Delete own transaction |
| GET | `/api/summary?month=YYYY-MM` | Monthly totals and report data |

For a public deployment, set a strong random `SESSION_SECRET`, serve the site over HTTPS, and configure trusted proxy settings as needed. The included fallback secret is only suitable for local development; do not use real financial information on a public deployment without reviewing its security and hosting setup.

