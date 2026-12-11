# Campus Desk — Student Management System

A full-stack student directory with a responsive browser interface, REST API, and persistent SQLite database.

## Requirements
- Node.js 18 or newer
- npm

## Run locally
1. Open a terminal in this folder.
2. Install dependencies: `npm install`
3. Start the app: `npm start`
4. Visit [http://localhost:3000](http://localhost:3000).

The SQLite database (`students.db`) is created beside `server.js` on first launch, and records persist between restarts.

## Features
- Add, view, edit, search, and delete students.
- Input validation and duplicate email detection.
- Summary cards for total students, courses, and study years.
- Responsive layout and modal form.

## API
| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/api/students` | List students, optionally search using `?q=` |
| GET | `/api/students/:id` | Get one student |
| POST | `/api/students` | Add a student |
| PUT | `/api/students/:id` | Update a student |
| DELETE | `/api/students/:id` | Delete a student |

Student fields: `name`, `email`, `course`, and `year` (integer 1–8).
