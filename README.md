# CharaCloud (historical backend)

Backend for a shared public AI character library used with ![TavernAI](https://github.com/TavernAI/TavernAI-v1).

## History

This backend powered one of the early shared public AI character databases for ![TavernAI](https://github.com/TavernAI/TavernAI-v1).

- In active use from **March 2023** to **February 2026**.
- Integrated directly into TavernAI (the app talked to this backend as a built-in library source).

This repo is published as a historical artifact. It is not maintained and is not intended for production use.

## Quick start (local)

1) Install dependencies:

- `npm install`

2) Create `.env` from `.env.example` and set MySQL/JWT values.

3) Ensure a MySQL database exists (default: `characloud`).

4) Run:

- `npm start`

The server listens on port `80` by default.

## Create an admin user

User permissions are controlled by the `users.status` field:

- `8` = admin
- `7` = moderator

Recommended (simplest) flow:

1) Register a normal user via the TavernAI/UI.
2) Promote it in MySQL:

```sql
UPDATE users
SET status = 8
WHERE name = 'your_username_lowercase';
```

If you want to create an admin purely via SQL (no registration step), note that the stored password is **double-hashed**:

1) Client computes `MAIN_KEY` from the password (see `public/app/scripts/login.js`):

`MAIN_KEY = sha256( sha256('ALPHA_KEY_' + password) + '_' + sha256('BETA_KEY_' + password) )`

2) Server stores `sha256(MAIN_KEY)` in `users.password`.

This MySQL snippet follows the same algorithm (uses `LOWER(...)` to match Node hex casing):

```sql
SET @username := 'admin';
SET @username_view := 'admin';
SET @password := 'your_plain_password_here';

SET @alpha := LOWER(SHA2(CONCAT('ALPHA_KEY_', @password), 256));
SET @beta := LOWER(SHA2(CONCAT('BETA_KEY_', @password), 256));
SET @main_key := LOWER(SHA2(CONCAT(@alpha, '_', @beta), 256));
SET @stored := LOWER(SHA2(@main_key, 256));

INSERT INTO users (name, name_view, email, password, status)
VALUES (LOWER(@username), @username_view, NULL, @stored, 8);
```

## Configuration

All runtime configuration is read from environment variables (see `.env.example`).

Required for production:

- `NODE_ENV=production`
- `SECRET_KEY` (JWT signing secret)

Optional:

- `SSL=true` + `SSL_CERT_PATH`/`SSL_KEY_PATH`
- `USE_REG_RECAPTCHA=true` + `RECAPTCHA_KEY`

## Notes

- Uploads are written to `./uploads/` at runtime. That folder is gitignored.
- User-generated content under `public/users/` and `public/cards/` is gitignored.
- `npm audit` reports known vulnerabilities in transitive dependencies. This is expected for an unmaintained historical snapshot.
- Security model reflects its time: if you plan to deploy anything similar today, you should rework auth, cookies/CSRF, password hashing, and harden request limits.
