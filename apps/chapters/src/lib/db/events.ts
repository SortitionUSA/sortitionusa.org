import { newId } from "@sortitionusa/accounts/ids";
import type {
  EventLocationType,
  EventRow,
  RecurrenceAnchor,
  RecurrenceType,
} from "@sortitionusa/accounts/db/types";

export async function listActiveEvents(db: D1Database, chapterId: string): Promise<EventRow[]> {
  const { results } = await db
    .prepare(
      "SELECT * FROM events WHERE chapter_id = ? AND status = 'active' ORDER BY start_date, start_time",
    )
    .bind(chapterId)
    .all<EventRow>();
  return results;
}

export async function getEventById(db: D1Database, id: string): Promise<EventRow | null> {
  const row = await db.prepare("SELECT * FROM events WHERE id = ?").bind(id).first<EventRow>();
  return row ?? null;
}

export interface CreateEventInput {
  chapterId: string;
  title: string;
  description: string;
  recurrenceType: RecurrenceType;
  recurrenceAnchor: RecurrenceAnchor;
  recurrenceWeekday: number | null;
  recurrenceOrdinal: number | null;
  recurrenceEndDate: string | null;
  startDate: string;
  startTime: string;
  durationMinutes: number;
  locationType: EventLocationType;
  locationText: string | null;
  createdBy: string;
}

export async function createEvent(db: D1Database, input: CreateEventInput): Promise<EventRow> {
  const id = newId();
  await db
    .prepare(
      `INSERT INTO events (
         id, chapter_id, title, description, recurrence_type, recurrence_anchor,
         recurrence_weekday, recurrence_ordinal, recurrence_end_date,
         start_date, start_time, duration_minutes, location_type, location_text, created_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      input.chapterId,
      input.title,
      input.description,
      input.recurrenceType,
      input.recurrenceAnchor,
      input.recurrenceWeekday,
      input.recurrenceOrdinal,
      input.recurrenceEndDate,
      input.startDate,
      input.startTime,
      input.durationMinutes,
      input.locationType,
      input.locationText,
      input.createdBy,
    )
    .run();
  const event = await getEventById(db, id);
  if (!event) throw new Error("failed to create event");
  return event;
}

export async function cancelEvent(db: D1Database, eventId: string, chapterId: string): Promise<void> {
  await db
    .prepare(
      "UPDATE events SET status = 'canceled', updated_at = datetime('now') WHERE id = ? AND chapter_id = ?",
    )
    .bind(eventId, chapterId)
    .run();
}
