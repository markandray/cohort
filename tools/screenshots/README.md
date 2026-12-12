# README screenshots

Use the local Docker Compose development database with fictional demo data. Seed a fresh local development database for a new set of captures if the sample deadlines or pending invite have aged out. Seed reruns preserve existing rows and their dates.

The current checkout renders a signup form at `/login`. Capture requires that route to present the sign-in form and authenticate the three seeded accounts.

1. From the repository root, run `docker compose up -d`. Set up `server/.env` as described in the [root README](../../README.md#getting-started), using the Compose development database.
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
