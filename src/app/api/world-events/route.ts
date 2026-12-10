import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase';
import type {
  EcosystemEvent,
  WorldEventKind,
  WorldEventRequest,
} from '@/lib/types';

const DEFAULT_WORLD_EVENT_MESSAGES: Record<WorldEventKind, string> = {
  cloud_bloom: 'Cloud Bloom: Lush luminous clouds roll across the sky, feeding drifters.',
  solar_flare: 'Solar Flare: Warm golden rays supercharge the canopy and speed up every species.',
  night_chill: 'Night Chill: A crisp twilight frost sweeps the biosphere, testing hardy survivors.',
};

const VALID_KINDS: WorldEventKind[] = [
  'cloud_bloom',
  'solar_flare',
  'night_chill',
];

let lastWorldEventAt = 0;
const WORLD_EVENT_COOLDOWN_MS = 12000;

export async function POST(request: NextRequest) {
  try {
    let body: Partial<WorldEventRequest>;
    try {
      body = (await request.json()) as Partial<WorldEventRequest>;
    } catch {
      return NextResponse.json(
        { error: 'Invalid JSON request body.' },
        { status: 400 }
      );
    }

    const kind =
      typeof body.kind === 'string' &&
      VALID_KINDS.includes(body.kind as WorldEventKind)
        ? (body.kind as WorldEventKind)
        : null;

    if (!kind) {
      return NextResponse.json(
        { error: 'Invalid world event kind.' },
        { status: 400 }
      );
    }

    const now = Date.now();
    if (now - lastWorldEventAt < WORLD_EVENT_COOLDOWN_MS) {
      return NextResponse.json(
        { kind, event: null, throttled: true },
        { status: 200 }
      );
    }
    lastWorldEventAt = now;

    const customMsg =
      typeof body.message === 'string' && body.message.trim().length > 0
        ? body.message.trim().slice(0, 220)
        : DEFAULT_WORLD_EVENT_MESSAGES[kind];

    const triggeredBy =
      typeof body.triggeredBy === 'string' && body.triggeredBy.trim().length > 0
        ? body.triggeredBy.trim().slice(0, 40)
        : '';

    const message = triggeredBy
      ? `${customMsg} (triggered by ${triggeredBy})`
      : customMsg;

    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from('ecosystem_events')
      .insert({
        event_type: 'world_event',
        creature_id: null,
        message: message.slice(0, 220),
      })
      .select()
      .single();

    if (error) {
      console.error('[api/world-events POST] insert error:', error);
      return NextResponse.json(
        { error: 'Failed to log world event.' },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        kind,
        event: data as EcosystemEvent,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('[api/world-events POST] Unexpected error:', err);
    return NextResponse.json(
      { error: 'Could not trigger world event.' },
      { status: 500 }
    );
  }
}
