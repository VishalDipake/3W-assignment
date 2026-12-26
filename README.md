# Gather — Mini Social Post Application

A MERN implementation of the 3W Full Stack Internship Task 1. It takes inspiration from the reference's dark navy theme, blue controls, rounded social cards and post filters, while using an original interface and name. No TailwindCSS, rewards, wallet, promotions or chat.

## Features

- Email/password signup and login (bcrypt password hashing, signed JWT, session restoration, logout).
- Public feed, newest / most liked / most commented filters and load-more pagination.
- Text-only, photo-only and combined posts, with photo preview and validation.
- Like/unlike and comment with optimistic UI updates and rollback on error.
- Public user profiles with profile editing, bio, join date, post and interaction statistics.
- Owner-authorized post deletion from the feed and profile, with immediate UI removal.
- Clickable author, liker and commenter identities linking to public profiles.
- Username and profile-photo changes propagated to existing posts, likes and comments.
- Username, creation time, counts, liker names and comment author names.
- Responsive React interface with accessible labelled controls.
- Exactly two MongoDB collections: `users` and `posts`.

## Local setup

Requirements: Node.js 20.19+ or 22.12+ (22 LTS recommended), npm, and a MongoDB Atlas cluster or local MongoDB.

```text
mini-social/
├── backend/
│   ├── src/          # Express application, models, server, validation
│   ├── test/         # Unit and database-backed integration tests
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── src/          # React components, fetch client, responsive CSS
│   ├── .env.example
│   └── package.json
└── README.md
```

### 1. Database and backend

Create a MongoDB Atlas cluster, create a database user with read/write permissions to your database, and allow your development IP under Network Access. Copy the Drivers connection string. Include a database name such as `mini_social`. For local MongoDB, use the default URI in the example file.

```bash
cd backend
npm ci
cp .env.example .env
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

On Windows PowerShell, use `Copy-Item .env.example .env` instead of `cp`. Set the following in **backend/.env**:

```dotenv
PORT=5000
MONGODB_URI=mongodb+srv://<db-user>:<url-encoded-password>@<cluster>/mini_social?retryWrites=true&w=majority
JWT_SECRET=<paste-generated-secret-here>
CLIENT_ORIGIN=http://localhost:5173
TRUST_PROXY=0
```

Never share the real URI or secret or commit the .env file. If using Atlas, URL-encode special characters in the database password.

```bash
npm run dev
```

Visit http://localhost:5000/api/health; the expected response is `{"status":"ok"}`.

### 2. Frontend

Open a second terminal from the project folder.

```bash
cd frontend
npm ci
cp .env.example .env
npm run dev
```

Open http://localhost:5173. The public feed starts empty. Create two accounts to test interactions. Vite's API environment variable is public, so never put database credentials or JWT secrets there.

## API reference

Base URL: /api. JSON request bodies; protected routes use Authorization: Bearer JWT.

| Method | Route | Access | Body / query |
| --- | --- | --- | --- |
| GET | /health | Public | — |
| POST | /auth/signup | Public | username, email, password |
| POST | /auth/login | Public | email, password |
| GET | /auth/me | Signed in | — |
| GET | /users/:id | Public | — |
| GET | /users/:id/posts | Public | — |
| PUT | /users/me | Signed in | username, bio, profileImage |
| GET | /posts | Public | sort=latest/liked/commented, page=1 |
| POST | /posts | Signed in | text and/or image data URL |
| DELETE | /posts/:id | Owner only | — |
| PUT | /posts/:id/like | Signed in | toggles like |
| POST | /posts/:id/comment | Signed in | text |

Signup and login return user and token. Public profile responses contain only the public user fields (id, username, bio, profile image and join date) plus post/like/comment totals; they never include email or password hashes. Profile image updates accept the same bounded JPEG/PNG/WebP data URLs as post images, and bios are limited to 500 characters. Feed returns posts and hasMore. Errors return error with an HTTP status code.

## Data model

`users`: _id, username, email (unique), passwordHash (excluded by default), bio, profileImage, createdAt, updatedAt.

`posts`: _id, userId, username, profileImage, text, image, likes [{userId, username, profileImage}], comments [{_id, userId, username, profileImage, text, createdAt}], createdAt, updatedAt.

Likes and comments are embedded in posts; the API trusts the verified account rather than any username supplied by a client. Profile identity changes propagate to existing embedded author, liker and commenter records. A MongoDB update pipeline atomically toggles likes. Image files are stored as bounded base64 data URLs in users and posts, so there is no third collection or external media account. Supported image MIME types: JPEG, PNG, WebP; max 2 MB. The app validates MIME, encoding and magic bytes (not a complete image decoder). Text limit 2,000 characters; comment limit 500.

This is an assignment-scale implementation: in-document media and interactions are not intended for high-traffic production feeds (MongoDB has a 16 MB document limit). At scale use object storage, cursor pagination, bounded interaction storage, proper content scanning/moderation, and secure HttpOnly cookie sessions. JWTs here use browser localStorage; do not expose keys, use HTTPS in production, and note that logout clears the client token but does not revoke a previously issued token. UI updates are immediate in the current session; other sessions can refresh to see new changes.

## Tests

```bash
cd backend
npm test
```

The test suite covers validation and HTTP guards. To also run real MongoDB integration tests, set a separate test-capable connection URI:
```bash
MONGO_TEST_URI=mongodb://127.0.0.1:27017 npm test
```
PowerShell: `$env:MONGO_TEST_URI="mongodb://127.0.0.1:27017"; npm test`.
The integration test creates and drops a uniquely named test database, never the application database. Use a local/test MongoDB account with permission to create and drop that database.

Frontend production build:
```bash
cd frontend
npm run build
```

Manual acceptance checks:
1. Guest opens the public feed and is prompted to log in when liking/commenting.
2. Create account A, log out, and log in again.
3. Publish text-only, photo-only (JPEG/PNG/WebP), and mixed posts.
4. Confirm empty posts and an image over 2 MB are rejected.
5. Log in with account B; like, unlike, and comment on A's post.
6. Verify instant counters, liker names, comment usernames, and persistence after refresh.
7. Open a profile through an author/comment username, verify it works signed out, and confirm email/password data is absent from the profile response.
8. Edit a username, bio and profile picture; verify the updated name/photo is shown on older posts, likes and comments after refresh.
9. Verify profile post, like and comment totals; delete an owned post from both feed and profile and confirm the post and totals persist after refresh.
10. Attempt to delete another account's post and confirm the API rejects it.
11. Switch filters and verify ordering. Check at narrow mobile width.
12. Check error states by stopping the local backend temporarily.

## Deployment and submission

### GitHub

Create a new **public** GitHub repository named `mini-social-app` (without an initial README if pushing these files). From the extracted `mini-social` directory:
```bash
git init
git add .
git commit -m "Build MERN social feed"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/mini-social-app.git
git push -u origin main
```
Verify that frontend/ and backend/ appear at the repository root, including .env.example but not .env or node_modules.

### MongoDB Atlas

Use your Atlas connection URI with a dedicated database and least-privilege database user. Add Render's outbound IP ranges to the Atlas IP access list; also add your own IP if testing locally. Avoid unrestricted network access if possible. The two collections are initialized automatically by the backend.

### Render backend

1. New Web Service → connect the GitHub repository.
2. Root Directory: `backend`. Runtime: Node. Build Command: `npm ci`. Start Command: `npm start`.
3. Set `NODE_VERSION=22.16.0` (or another supported Node 22 release), `MONGODB_URI`, a strong random `JWT_SECRET`, `CLIENT_ORIGIN` (initially your local frontend origin, later exact deployed Vercel URL), and `TRUST_PROXY=1` if using Render's single reverse proxy. Render supplies PORT.
4. Health Check Path: `/api/health`. Deploy and verify https://YOUR-SERVICE.onrender.com/api/health.

### Vercel frontend

1. Add New Project → import the same GitHub repo.
2. Set Root Directory to `frontend`, framework preset Vite, build command `npm run build`, output directory `dist`.
3. Add `VITE_API_URL=https://YOUR-SERVICE.onrender.com/api` in production environment variables. The included Vercel and Netlify SPA fallback configuration keeps direct `/users/:id` profile links working after deployment.
4. Deploy. Copy your live frontend origin (e.g. https://YOUR-PROJECT.vercel.app, without trailing slash).
5. Return to Render and set CLIENT_ORIGIN to that exact origin. Redeploy the backend, then test signup and post creation end to end.
6. For multiple explicitly approved origins, CLIENT_ORIGIN accepts a comma-separated list. Do not use a wildcard.

Netlify alternative: set base directory to frontend, build to npm run build, publish to dist, and the same VITE_API_URL variable. Set its deployed origin in Render.

Official platform references:
- https://render.com/docs/deploy-node-express-app
- https://vercel.com/docs/frameworks/frontend/vite
- https://www.mongodb.com/docs/atlas/connect-to-database-deployment/

### Final assignment handoff

- Public GitHub repository: paste your actual repository URL.
- Deployed frontend: paste your Vercel/Netlify URL.
- Backend API: paste your Render URL.
- MongoDB Atlas: configured through private Render environment variables (never include credentials in the submission).

No live deployment or repository URL is included until you publish using your own accounts.
