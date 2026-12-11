import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { ProfileModel, TripModel, isMongoId, serializeProfile } from "@/lib/models";
import { isDuplicateKeyError } from "@/lib/mongo-utils";
import { profileSchema } from "@/lib/validation";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const { id } = await context.params;
  if (!isMongoId(id)) return Response.json({ error: "Profile not found." }, { status: 404 });
  const parsed = profileSchema.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: "Enter a profile name." }, { status: 400 });

  try {
    await connectToDatabase();
    const profile = await ProfileModel.findByIdAndUpdate(id, parsed.data, {
      new: true,
      runValidators: true,
    }).lean();
    if (!profile) return Response.json({ error: "Profile not found." }, { status: 404 });
    return Response.json(serializeProfile(profile));
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return Response.json({ error: "A profile with this name already exists." }, { status: 409 });
    }
    throw error;
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  if (!isMongoId(id)) return Response.json({ error: "Profile not found." }, { status: 404 });
  await connectToDatabase();
  const deleted = await mongoose.connection.transaction(async (session) => {
    const profile = await ProfileModel.findByIdAndDelete(id).session(session);
    if (!profile) return false;
    await TripModel.deleteMany({ profileId: id }).session(session);
    return true;
  });
  if (!deleted) return Response.json({ error: "Profile not found." }, { status: 404 });
  return Response.json({ ok: true });
}
