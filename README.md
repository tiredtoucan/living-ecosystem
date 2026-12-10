# Vivaria — Living Ecosystem Sandbox

Type any creature into existence (*"a shy neon crab that eats clouds"*), watch AI synthesize bespoke vector art and ecological traits, and drop it into a shared living biosphere where species graze, hunt, breed, age, and go extinct alongside everyone else's inventions.

## Powered by Supabase
- **PostgreSQL + Migrations (`supabase/migrations/`)**: Persists every invented species (`creatures`) and living timeline chronicle (`ecosystem_events`) with Row Level Security.
- **Supabase Realtime (`postgres_changes`, Presence & Broadcast)**: Syncs newly invented creatures, live online explorer counts (`vivaria-live`), and interactive atmosphere shifts (`Cloud Bloom`, `Solar Flare`, `Night Chill`) instantaneously across every browser and phone in the room.

## Local Development
```bash
npm install
npm run dev
```
Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and optionally `OPENAI_API_KEY` in `.env.local`.
