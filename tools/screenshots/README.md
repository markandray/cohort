# README screenshots

Use a local Docker Compose development database containing only the seeded fictional data. Seed a fresh development database when the sample deadlines or pending invite age out. Seed reruns preserve existing rows and their dates.

1. From the repository root, run `docker compose up -d`. Set up `server/.env` as described in the [root README](../../README.md#getting-started), using a development database. If your usual database has other data, create a fresh one with `docker compose exec -T postgres createdb -U postgres cohort_screenshots_dev` and use that database name in the server's `DATABASE_URL`.
2. In a terminal from the repository root, run:

   ```sh
   cd server
   unset DATABASE_URL REDIS_URL NODE_ENV
   npm ci
   npx prisma generate
   npx prisma migrate deploy
   npm run seed:demo
   npm run dev
   ```

3. In another terminal from the repository root, run:

   ```sh
   cd client
   npm ci
   NEXT_PUBLIC_API_URL=http://localhost:5000 npm run build
   npm run start
   ```

   If Turbopack cannot bind its worker port, run the same build with `npm run build -- --webpack`.

4. In a third terminal from the repository root, run:

   ```sh
   cd tools/screenshots
   npm ci
   npx playwright install chromium
   npm run capture
   ```

   The script writes three PNGs to [`docs/screenshots/`](../../docs/screenshots/). For custom ports, set `CLIENT_URL` and `API_URL` for the capture, match the API's `CORS_ORIGIN` to the client URL, and set the client's `NEXT_PUBLIC_API_URL` at build time. If you used a custom `SEED_PASSWORD` when seeding, set the same value for capture.

5. Review all three images for the expected content and fictional data. Stop both app processes with Ctrl+C.
