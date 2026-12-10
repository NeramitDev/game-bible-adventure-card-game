import { NextResponse } from "next/server";
import { z } from "zod";
import { assertCsrf } from "@/server/auth/csrf";
import { requireAuth } from "@/server/auth/guards";
import { LocalizedTextSchema } from "@/content/schemas";
import {
  createSchedule,
  deleteSchedule,
  listSchedules,
} from "@/server/services/leader";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const CreateScheduleSchema = z
  .object({
    dayOfWeek: z.number().int().min(0).max(6),
    startTime: z.string().regex(/^\d{2}:\d{2}$/),
    endTime: z.string().regex(/^\d{2}:\d{2}$/),
    windowMode: z.enum(["SANCTUARY_OPEN", "WORSHIP_LOCK"]),
    labelI18n: LocalizedTextSchema,
    isEnabled: z.boolean().optional().default(true),
  })
  .refine((v) => v.startTime < v.endTime, {
    message: "startTime must be earlier than endTime",
  });

const DeleteScheduleSchema = z.object({
  scheduleId: z.string().uuid(),
});

export async function GET(req: Request) {
  const auth = await requireAuth(req, { role: "LEADER" });
  if (!auth.ok) return auth.response;

  const schedules = await listSchedules(auth.user.churchId);
  return NextResponse.json({ schedules }, { status: 200 });
}

export async function POST(req: Request) {
  const csrfErr = assertCsrf(req);
  if (csrfErr) return csrfErr;

  const auth = await requireAuth(req, { role: "LEADER" });
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = CreateScheduleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid schedule payload", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const schedule = await createSchedule(auth.user.churchId, parsed.data);
  return NextResponse.json({ schedule }, { status: 201 });
}

export async function DELETE(req: Request) {
  const csrfErr = assertCsrf(req);
  if (csrfErr) return csrfErr;

  const auth = await requireAuth(req, { role: "LEADER" });
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = DeleteScheduleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid delete schedule payload" },
      { status: 400 },
    );
  }

  const deleted = await deleteSchedule(auth.user.churchId, parsed.data.scheduleId);
  if (!deleted) {
    return NextResponse.json({ error: "Schedule not found" }, { status: 404 });
  }

  return NextResponse.json({ deletedId: deleted.id }, { status: 200 });
}
