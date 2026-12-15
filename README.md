# Dobato (दोबाटो) — Nepal Shared-Capacity Freight Marketplace

**Tagline:** *Every Journey Should Earn.*

Dobato connects transport operators, drivers, farmers, cooperatives, and businesses across Nepal so empty return journeys become affordable, income-generating freight capacity.

## Implemented Architecture

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Google Maps Platform (`@vis.gl/react-google-maps`) & OpenStreetMap fallback
- **Backend:** Express (`server.ts`) + Vite middleware (dev) / static bundle (production)
- **Database:** Cloud SQL (PostgreSQL) managed with Drizzle ORM (`src/db/schema.ts`, 16 relational tables)
- **Authentication:** Firebase Authentication (Google Sign-In) verified server-side via `firebase-admin`
- **Matching Engine:** Weighted 100-point compatibility evaluator (`src/shared/matchingEngine.ts`) across Route (30%), Capacity (25%), Date (20%), Vehicle Suitability (15%), and Pricing (10%), enforcing hard capacity/dimension/refrigeration constraints.

## Environment Variables

See `.env.example`:
- `GEMINI_API_KEY`, `APP_URL` (runtime provided)
- Cloud SQL runtime credentials (`SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD`) provided by AI Studio Cloud SQL provisioning.
- Optional Nepal payment & notification integrations (`ESEWA_MERCHANT_CODE`, `ESEWA_SECRET_KEY`, `KHALTI_SECRET_KEY`, `FONEPAY_MERCHANT_CODE`, `SMS_GATEWAY_API_KEY`, `WHATSAPP_CLOUD_TOKEN`).

## Setup & Deployment

1. Install dependencies: `npm install`
2. Push PostgreSQL schema via Drizzle Kit (`src/db/drizzle.config.ts`)
3. Development server: `npm run dev` (runs `tsx server.ts` on port `3000`)
4. Production build: `npm run build`
5. Production start: `npm start`
