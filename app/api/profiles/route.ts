import { profileSchema } from "@/lib/validation";
import { connectToDatabase } from "@/lib/db";
import { ProfileModel, TripModel, serializeProfile } from "@/lib/models";
import { isDuplicateKeyError } from "@/lib/mongo-utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await connectToDatabase();
    const [profiles, totals] = await Promise.all([
      ProfileModel.find().sort({ name: 1 }).lean(),
      TripModel.aggregate<{
        _id: { toString(): string };
        tripCount: number;
        totalRate: number;
        totalPaid: number;
        lastUpdated: string | null;
      }>([
        {
          $group: {
            _id: "$profileId",
            tripCount: { $sum: 1 },
            totalRate: { $sum: "$supplierRate" },
            totalPaid: { $sum: "$paidAdvance" },
            lastUpdated: { $max: "$loadingDate" },
          },
        },
      ]),
    ]);
    const totalsByProfile = new Map(totals.map((entry) => [entry._id.toString(), entry]));
    return Response.json(profiles.map((profile) => {
      const summary = totalsByProfile.get(profile._id.toString());
      return {
        ...serializeProfile(profile),
        tripCount: summary?.tripCount ?? 0,
        balanceDue: Math.round(((summary?.totalRate ?? 0) - (summary?.totalPaid ?? 0)) * 100) / 100,
        lastUpdated: summary?.lastUpdated ?? null,
      };
    }));
  } catch (error) {
    console.error("Could not load company profiles:", error);
    return Response.json(
      { error: "Database connection failed. Check the live DATABASE_URL and MongoDB Atlas network access." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const parsed = profileSchema.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: "Enter a profile name." }, { status: 400 });

  try {
    await connectToDatabase();
    const profile = await ProfileModel.create(parsed.data);
    return Response.json(serializeProfile(profile), { status: 201 });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return Response.json({ error: "A profile with this name already exists." }, { status: 409 });
    }
    throw error;
  }
}
