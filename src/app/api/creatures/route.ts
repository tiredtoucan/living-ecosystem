import { connection, NextRequest, NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase';
import type {
  AnyEcosystemEventType,
  CreaturePatchRequest,
  CreatureRecord,
  EcosystemEvent,
} from '@/lib/types';

const VALID_EVENT_TYPES: AnyEcosystemEventType[] = [
  'spawn',
  'breed',
  'hunt',
  'extinct',
  'world_event',
];

export async function GET() {
  await connection();
  try {
    const supabase = getSupabaseServerClient();

    const [creaturesRes, eventsRes] = await Promise.all([
      supabase
        .from('creatures')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(80),
      supabase
        .from('ecosystem_events')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(40),
    ]);

    if (creaturesRes.error) {
      console.error('[api/creatures GET] creatures error:', creaturesRes.error);
      return NextResponse.json(
        { error: 'Failed to load creatures.' },
        { status: 500 }
      );
    }

    if (eventsRes.error) {
      console.error('[api/creatures GET] events error:', eventsRes.error);
    }

    return NextResponse.json(
      {
        creatures: (creaturesRes.data ?? []) as CreatureRecord[],
        events: (eventsRes.data ?? []) as EcosystemEvent[],
      },
      {
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  } catch (err) {
    console.error('[api/creatures GET] Unexpected error:', err);
    return NextResponse.json(
      { error: 'Could not fetch ecosystem state.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = (await request.json()) as Partial<
      Omit<CreaturePatchRequest, 'event_type'> & {
        event_type?: AnyEcosystemEventType;
      }
    >;
    const id = typeof body.id === 'string' ? body.id.trim() : '';
    const isWorldEventOnly = body.event_type === 'world_event' && !id;

    if (!id && !isWorldEventOnly) {
      return NextResponse.json(
        { error: 'Missing creature id.' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseServerClient();

    const updatePayload: Record<string, unknown> = {};
    if (body.status === 'alive' || body.status === 'extinct') {
      updatePayload.status = body.status;
      if (body.status === 'extinct' && body.extinct_at === undefined) {
        updatePayload.extinct_at = new Date().toISOString();
      }
    }
    if (body.extinct_at !== undefined) {
      updatePayload.extinct_at = body.extinct_at;
    }
    if (
      typeof body.offspring_count === 'number' &&
      Number.isFinite(body.offspring_count) &&
      body.offspring_count >= 0
    ) {
      updatePayload.offspring_count = Math.round(body.offspring_count);
    }
    if (
      typeof body.meals_eaten === 'number' &&
      Number.isFinite(body.meals_eaten) &&
      body.meals_eaten >= 0
    ) {
      updatePayload.meals_eaten = Math.round(body.meals_eaten);
    }

    let updatedCreature: CreatureRecord | null = null;
    if (id && Object.keys(updatePayload).length > 0) {
      const { data, error } = await supabase
        .from('creatures')
        .update(updatePayload)
        .eq('id', id)
        .select()
        .single();

      if (error) {
        console.error('[api/creatures PATCH] update error:', error);
        return NextResponse.json(
          { error: 'Failed to update creature.' },
          { status: 500 }
        );
      }
      updatedCreature = data as CreatureRecord;
    }

    let createdEvent: EcosystemEvent | null = null;
    if (
      typeof body.event_type === 'string' &&
      VALID_EVENT_TYPES.includes(body.event_type as AnyEcosystemEventType) &&
      typeof body.message === 'string' &&
      body.message.trim().length > 0
    ) {
      const { data: eventData, error: eventError } = await supabase
        .from('ecosystem_events')
        .insert({
          event_type: body.event_type,
          creature_id: id || null,
          message: body.message.trim().slice(0, 220),
        })
        .select()
        .single();

      if (eventError) {
        console.error('[api/creatures PATCH] event insert error:', eventError);
      } else {
        createdEvent = eventData as EcosystemEvent;
      }
    }

    return NextResponse.json({
      creature: updatedCreature,
      event: createdEvent,
    });
  } catch (err) {
    console.error('[api/creatures PATCH] Unexpected error:', err);
    return NextResponse.json(
      { error: 'Could not update creature.' },
      { status: 500 }
    );
  }
}
