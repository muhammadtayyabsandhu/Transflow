import { connectToDatabase } from "@/lib/db";
import { isMongoId, serializeTrip, TripModel } from "@/lib/models";
import { withBalance } from "@/lib/trip-utils";
import { tripUpdateSchema } from "@/lib/validation";

type RouteContext = { params: Promise<{ id: string; tripId: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const { id, tripId } = await context.params;
  if (!isMongoId(id) || !isMongoId(tripId)) {
    return Response.json({ error: "Trip not found." }, { status: 404 });
  }
  const raw = await request.json();
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return Response.json({ error: "Check the trip details." }, { status: 400 });
  }
  const parsed = tripUpdateSchema.safeParse(raw);
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? "Check the trip details." }, { status: 400 });
  }

  const suppliedKeys = new Set(Object.keys(raw));
  const { confirmOverpayment, ...validatedChanges } = parsed.data;
  const changes = Object.fromEntries(
    Object.entries(validatedChanges).filter(([key]) => suppliedKeys.has(key)),
  );
  if (!Object.keys(changes).length) {
    return Response.json({ error: "Select at least one trip field to update." }, { status: 400 });
  }
  await connectToDatabase();
  const current = await TripModel.findOne({ _id: tripId, profileId: id });
  if (!current) return Response.json({ error: "Trip not found." }, { status: 404 });

  const rate = changes.supplierRate ?? current.supplierRate;
  const advance = changes.paidAdvance ?? current.paidAdvance;
  if (advance > rate && !confirmOverpayment) {
    return Response.json({ error: "Confirm the advance exceeds the supplier rate." }, { status: 400 });
  }

  const trip = await TripModel.findOneAndUpdate(
    { _id: tripId, profileId: id },
    changes,
    { new: true, runValidators: true },
  );
  if (!trip) return Response.json({ error: "Trip not found." }, { status: 404 });
  return Response.json(withBalance(serializeTrip(trip)));
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { id, tripId } = await context.params;
  if (!isMongoId(id) || !isMongoId(tripId)) {
    return Response.json({ error: "Trip not found." }, { status: 404 });
  }
  await connectToDatabase();
  const trip = await TripModel.findOneAndDelete({ _id: tripId, profileId: id });
  if (!trip) return Response.json({ error: "Trip not found." }, { status: 404 });
  return Response.json({ ok: true });
}
