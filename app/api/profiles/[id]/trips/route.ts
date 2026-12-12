import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { isMongoId, ProfileModel, serializeTrip, TripModel } from "@/lib/models";
import { normalizeTripInput, withBalance } from "@/lib/trip-utils";
import { tripSchema } from "@/lib/validation";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  const { id } = await context.params;
  if (!isMongoId(id)) return Response.json({ error: "Profile not found." }, { status: 404 });
  await connectToDatabase();
  const query = new URL(request.url).searchParams;
  const from = query.get("from");
  const to = query.get("to");
  const point = query.get("point");
  const search = query.get("search")?.trim().toLowerCase();
  const status = query.get("status");

  const trips = await TripModel.find({ profileId: id })
    .sort({ loadingDate: -1, tripNumber: -1 })
    .lean();
  return Response.json(trips.filter((trip) => {
    const balance = trip.supplierRate - trip.paidAdvance;
    if (from && trip.loadingDate < from) return false;
    if (to && trip.loadingDate > to) return false;
    if (point && trip.loadingPoint !== point) return false;
    if (status === "unpaid" && balance <= 0) return false;
    if (status === "paid" && balance > 0) return false;
    if (search && ![trip.driverName, trip.truckNumber, trip.containerNumber, trip.esrNumber, trip.naqalPermitNumber, trip.loadingNote, trip.loadingPoint, trip.offloadingPoint, trip.paidTo]
      .some((value) => String(value ?? "").toLowerCase().includes(search))) return false;
    return true;
  }).map((trip) => withBalance(serializeTrip(trip))));
}

export async function POST(request: Request, context: RouteContext) {
  const { id } = await context.params;
  if (!isMongoId(id)) return Response.json({ error: "Profile not found." }, { status: 404 });
  const raw = await request.json() as Record<string, unknown>;
  const parsed = tripSchema.safeParse(normalizeTripInput(raw));
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? "Check the trip details." }, { status: 400 });
  }
  if (parsed.data.paidAdvance > parsed.data.supplierRate && !raw.confirmOverpayment) {
    return Response.json({ error: "Confirm the advance exceeds the supplier rate." }, { status: 400 });
  }

  const tripData = { ...parsed.data };
  delete tripData.confirmOverpayment;
  await connectToDatabase();
  const trip = await mongoose.connection.transaction(async (session) => {
    const profile = await ProfileModel.findByIdAndUpdate(
      id,
      { $inc: { nextTripNumber: 1 } },
      { new: true, session },
    ).select("nextTripNumber");
    if (!profile) return null;
    const [created] = await TripModel.create(
      [{ ...tripData, profileId: profile._id, tripNumber: profile.nextTripNumber - 1 }],
      { session },
    );
    return created;
  });
  if (!trip) return Response.json({ error: "Profile not found." }, { status: 404 });
  return Response.json(withBalance(serializeTrip(trip)), { status: 201 });
}
