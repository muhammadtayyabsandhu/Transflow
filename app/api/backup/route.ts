import { z } from "zod";
import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { ProfileModel, TripModel } from "@/lib/models";
import { dateString } from "@/lib/validation";

const backupSchema = z.object({
  version: z.literal(1),
  profiles: z.array(z.object({
    name: z.string().trim().min(1).max(80),
    trips: z.array(z.object({
      tripNumber: z.number().int().positive(),
      loadingDate: z.union([dateString, z.literal("")]),
      driverName: z.string(),
      truckNumber: z.string(),
      loadingNote: z.string().default(""),
      loadingPoint: z.string(),
      paidTo: z.string().default(""),
      supplierRate: z.number().finite().nonnegative(),
      paidAdvance: z.number().finite().nonnegative(),
      paidDate: dateString.nullable().optional(),
      containerNumber: z.string().default(""),
      containerSize: z.string().default(""),
      esrNumber: z.string().default(""),
      naqalPermitNumber: z.string().default(""),
      naqalPermitCharges: z.number().finite().nonnegative().default(0),
      waitingCharges: z.number().finite().nonnegative().default(0),
      gatePassCharges: z.number().finite().nonnegative().default(0),
      washingCharges: z.number().finite().nonnegative().default(0),
      inspectionCharges: z.number().finite().nonnegative().default(0),
      offloadingDate: dateString.nullable().optional(),
      offloadingPoint: z.string().default(""),
    })),
  })),
});

export async function GET() {
  await connectToDatabase();
  const profiles = await ProfileModel.find().sort({ name: 1 }).lean();
  const entries = await Promise.all(profiles.map(async ({ name, _id }) => ({
    name,
    trips: await TripModel.find({ profileId: _id })
      .sort({ loadingDate: 1, tripNumber: 1 })
      .select("tripNumber loadingDate driverName truckNumber loadingNote loadingPoint paidTo supplierRate paidAdvance paidDate containerNumber containerSize esrNumber naqalPermitNumber naqalPermitCharges waitingCharges gatePassCharges washingCharges inspectionCharges offloadingDate offloadingPoint")
      .lean(),
  })));
  return Response.json({
    version: 1,
    backedUpAt: new Date().toISOString(),
    profiles: entries.map(({ name, trips }) => ({
      name,
      trips: trips.map(({ tripNumber, loadingDate, driverName, truckNumber, loadingNote, loadingPoint, paidTo, supplierRate, paidAdvance, paidDate, containerNumber, containerSize, esrNumber, naqalPermitNumber, naqalPermitCharges, waitingCharges, gatePassCharges, washingCharges, inspectionCharges, offloadingDate, offloadingPoint }) => ({
        tripNumber, loadingDate, driverName, truckNumber, loadingNote, loadingPoint, paidTo, supplierRate, paidAdvance, paidDate,
        containerNumber: containerNumber ?? "", containerSize: containerSize ?? "", esrNumber: esrNumber ?? "",
        naqalPermitNumber: naqalPermitNumber ?? "", naqalPermitCharges: naqalPermitCharges ?? 0,
        waitingCharges: waitingCharges ?? 0, gatePassCharges: gatePassCharges ?? 0,
        washingCharges: washingCharges ?? 0, inspectionCharges: inspectionCharges ?? 0,
        offloadingDate: offloadingDate ?? null, offloadingPoint: offloadingPoint ?? "",
      })),
    })),
  });
}

export async function POST(request: Request) {
  const body = await request.json() as { confirmReplace?: boolean; backup?: unknown };
  if (body.confirmReplace !== true) {
    return Response.json({ error: "Confirm replacing all current profile and trip data." }, { status: 400 });
  }
  const parsed = backupSchema.safeParse(body.backup);
  if (!parsed.success) return Response.json({ error: "This backup file is invalid or unsupported." }, { status: 400 });

  const names = parsed.data.profiles.map((profile) => profile.name.toLocaleLowerCase());
  if (new Set(names).size !== names.length) {
    return Response.json({ error: "The backup contains duplicate profile names." }, { status: 400 });
  }
  for (const profile of parsed.data.profiles) {
    const tripNumbers = profile.trips.map((trip) => trip.tripNumber);
    if (new Set(tripNumbers).size !== tripNumbers.length) {
      return Response.json({ error: `The backup contains duplicate trip numbers in ${profile.name}.` }, { status: 400 });
    }
  }
  await connectToDatabase();
  await mongoose.connection.transaction(async (session) => {
    await TripModel.deleteMany({}).session(session);
    await ProfileModel.deleteMany({}).session(session);
    for (const entry of parsed.data.profiles) {
      const [profile] = await ProfileModel.create([{
          name: entry.name,
          nextTripNumber: entry.trips.reduce((next, trip) => Math.max(next, trip.tripNumber + 1), 1),
        }], { session });
      if (entry.trips.length) {
        await TripModel.insertMany(
          entry.trips.map((trip) => ({ ...trip, profileId: profile._id })),
          { session },
        );
      }
    }
  });
  return Response.json({ restoredProfiles: parsed.data.profiles.length });
}
