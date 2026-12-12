import { connectToDatabase } from "@/lib/db";
import { exportWorkbook } from "@/lib/excel";
import { isMongoId, ProfileModel, TripModel } from "@/lib/models";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const allProfiles = params.get("all") === "1";
  const profileId = params.get("profileId");
  if (!allProfiles && !profileId) {
    return Response.json({ error: "Select a profile to export." }, { status: 400 });
  }
  if (!allProfiles && !isMongoId(profileId!)) {
    return Response.json({ error: "No matching profiles were found." }, { status: 404 });
  }
  await connectToDatabase();
  const profiles = await ProfileModel.find(allProfiles ? {} : { _id: profileId })
    .sort({ name: 1 })
    .lean();
  if (!profiles.length) return Response.json({ error: "No matching profiles were found." }, { status: 404 });

  const from = params.get("from");
  const to = params.get("to");
  const point = params.get("point");
  const status = params.get("status");
  const search = params.get("search")?.trim().toLowerCase();
  const entries = await Promise.all(profiles.map(async (profile) => {
    const trips = await TripModel.find({
      profileId: profile._id,
      ...(from ? { loadingDate: { $gte: from } } : {}),
      ...(to ? { loadingDate: { $lte: to } } : {}),
      ...(point ? { loadingPoint: point } : {}),
    })
      .sort({ loadingDate: 1, tripNumber: 1 })
      .lean();
    const filtered = trips.filter((trip) => {
      const balance = trip.supplierRate - trip.paidAdvance;
      if (status === "unpaid" && balance <= 0) return false;
      if (status === "paid" && balance > 0) return false;
      if (search && ![trip.driverName, trip.truckNumber, trip.containerNumber, trip.esrNumber, trip.naqalPermitNumber, trip.loadingNote, trip.loadingPoint, trip.offloadingPoint, trip.paidTo]
        .some((value) => String(value ?? "").toLowerCase().includes(search))) return false;
      return true;
    });
    return { profile, trips: filtered };
  }));
  const buffer = await exportWorkbook(entries);
  const fileName = allProfiles ? "transflow-all-profiles.xlsx" : `${profiles[0].name.replace(/[^a-z0-9-]/gi, "-").toLowerCase()}-trips.xlsx`;
  return new Response(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}
