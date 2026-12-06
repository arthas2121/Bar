# Ace Bar — Cocktail QR Ordering

A modern, mobile-first bilingual (English / 中文) cocktail menu and table-ordering starter built with React + Vite.

## Customer experience
- Cocktail-only menu (no beer, wine, or zero-proof categories).
- A single shared home-bar ordering page; no table number is required.
- English / Chinese labels, cart, and order submission.
- No online payment; guests pay at the bar.

## Staff dashboard
Open `https://YOUR-SITE/?admin=1` to sign in and manage incoming orders. The dashboard subscribes to Supabase Realtime and supports Received → Preparing → Ready.

## Enable shared live orders (required for real service)
1. Create a Supabase project.
2. In Supabase SQL Editor, run `supabase/schema.sql`.
3. In Supabase Authentication, create a staff email/password user. Keep public sign-ups disabled.
4. Copy that staff user's UUID and add it to `public.staff_users` using the SQL statement shown at the bottom of the schema file.
5. In your hosting provider's environment variables, set:
   - `VITE_SUPABASE_URL` = your project URL
   - `VITE_SUPABASE_ANON_KEY` = your Supabase publishable/anon key
6. Redeploy the site. The staff user can then sign in at `/?admin=1`.

Never put a Supabase service-role key in frontend environment variables. The public anon/publishable key is intended for browser use and access is restricted by the Row Level Security policies in the SQL schema.

## Run locally
```bash
npm install
cp .env.example .env
npm run dev
```
Fill in the two Supabase values in `.env` to enable shared orders.

## Current limitations
Ace Bar is configured as a private home bar: orders are complimentary, there is no payment flow, and all guests use the same shared page. Keep the menu and inventory current in the source and staff dashboard.


## Reservations and DYOD setup

The latest customer UI includes a reservation request form and a Design Your Own Drink questionnaire. Staff can manage reservation requests and the ingredient inventory at `/?admin=1`.

1. In Supabase Dashboard → SQL Editor, run the updated `supabase/schema.sql` from this repository. This creates `bar_reservations` and `bar_ingredients` with row-level security.
2. In Supabase Dashboard → Edge Functions, deploy `supabase/functions/generate-dyod/index.ts` with the function name `generate-dyod`.
3. Also deploy `supabase/functions/reservation-notifications/index.ts` with the exact function name `reservation-notifications`. The staff dashboard calls this function after confirming, declining, or cancelling a reservation. If it is not deployed, the reservation status can update while the notification call returns a non-2xx error.
4. In Supabase Edge Function secrets, add `GEMINI_API_KEY`. For email notifications, also configure `RESEND_API_KEY` and `RESERVATION_FROM_EMAIL`; for SMS, configure `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_FROM_NUMBER`. Email/SMS provider secrets are optional, but without them that channel will not send. Keep all secrets server-side; never add them to Vercel frontend environment variables.
5. Sign in to the staff dashboard, add your available ingredients, and test a DYOD creation and reservation request.

DYOD sends the guest's mood/personality/flavour answers and the currently available inventory to the secure Edge Function. The function asks the AI to create a recipe using only the supplied inventory and validates the ingredient names before returning it. Reservation requests are stored in Supabase and visible to signed-in staff.

The reservation form currently collects a guest name, phone/email, date, time, party size and optional notes. It submits a request; staff must confirm it in the dashboard. It does not yet check live seating capacity or send automatic confirmation messages.


## DYOD quality review and bartender feedback

The `generate-dyod` Edge Function creates a recipe, validates every ingredient against current available stock, and runs an independent balance review. A passing review score is returned as an internal quality signal. Staff feedback is stored separately and is not automatically used to change global recipe rules. Apply `supabase/dyod-feedback.sql` in Supabase SQL Editor to enable the feedback controls in the staff dashboard.
