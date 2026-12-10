# Vivaria — Living Ecosystem Sandbox

Type any **creature** (*"a shy neon crab that eats clouds"*) or **flora** (*"a singing crystal fern"*) into existence, watch `gpt-5.4-mini` synthesize bespoke vector art and ecological traits, and drop it into a shared 5-biome panoramic Day/Night biosphere where species graze, hunt, breed, sleep, bloom, and evolve alongside everyone else's inventions.

## Powered by Supabase
- **PostgreSQL + Migrations (`supabase/migrations/`)**: Persists every invented creature (`creatures`), botanical specimen (`flora`), and living chronicle entry (`ecosystem_events`) with Row Level Security.
- **Supabase Realtime (`postgres_changes`, Presence & Broadcast)**: Syncs newly invented creatures and flora, live online explorer counts (`vivaria-live`), and interactive atmosphere shifts (`Cloud Bloom`, `Solar Flare`, `Night Chill`) instantaneously across every browser and phone in the room.

## Local Development
```bash
npm install
npm run dev
```
Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and optionally `OPENAI_API_KEY` in `.env.local`.
