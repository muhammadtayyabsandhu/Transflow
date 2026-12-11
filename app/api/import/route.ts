import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { parseTripWorkbook, WorkbookImportError } from "@/lib/excel";
import { isMongoId, ProfileModel, TripModel } from "@/lib/models";

export async function POST(request: Request) {
  const form = await request.formData();
  const file = form.get("file");
  const profileId = form.get("profileId");
  const confirmOverpayment = form.get("confirmOverpayment") === "true";
  if (!(file instanceof File) || typeof profileId !== "string") {
    return Response.json({ error: "Choose an Excel workbook and a profile." }, { status: 400 });
  }
  if (!isMongoId(profileId)) return Response.json({ error: "Profile not found." }, { status: 404 });
  if (!file.name.toLowerCase().endsWith(".xlsx") || file.size > 10 * 1024 * 1024) {
    return Response.json({ error: "Upload an .xlsx workbook smaller than 10 MB." }, { status: 400 });
  }
  await connectToDatabase();
  const profile = await ProfileModel.findById(profileId).lean();
  if (!profile) return Response.json({ error: "Profile not found." }, { status: 404 });

  let imported: Awaited<ReturnType<typeof parseTripWorkbook>>;
  try {
    imported = await parseTripWorkbook(Buffer.from(await file.arrayBuffer()), profileId);
  } catch (error) {
    if (error instanceof WorkbookImportError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    throw error;
  }
  if (!confirmOverpayment && imported.some((trip) => trip.paidAdvance > trip.supplierRate)) {
    return Response.json({
      error: "This workbook includes advances above the supplier rate. Confirm the import to continue.",
      requiresOverpaymentConfirmation: true,
    }, { status: 409 });
  }

  const result = await mongoose.connection.transaction(async (session) => {
    const currentProfile = await ProfileModel.findById(profileId).session(session);
    if (!currentProfile) return null;
    const existing = await TripModel.find({ profileId })
      .select("tripNumber")
      .session(session)
      .lean();
    const usedNumbers = new Set(existing.map((trip) => trip.tripNumber));
    let nextNumber = currentProfile.nextTripNumber;
    const records = imported.map(({ tripNumber, ...trip }) => {
      const assignedNumber = tripNumber > 0 && !usedNumbers.has(tripNumber) ? tripNumber : nextNumber;
      usedNumbers.add(assignedNumber);
      nextNumber = Math.max(nextNumber, assignedNumber + 1);
      return { ...trip, profileId: currentProfile._id, tripNumber: assignedNumber };
    });
    if (records.length) await TripModel.insertMany(records, { session });
    currentProfile.nextTripNumber = Math.max(currentProfile.nextTripNumber, nextNumber);
    await currentProfile.save({ session });
    return records.length;
  });
  if (result === null) return Response.json({ error: "Profile not found." }, { status: 404 });
  return Response.json({ imported: result });
}
