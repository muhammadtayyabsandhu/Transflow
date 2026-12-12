import mongoose, { model, models, Schema, Types, type Model } from "mongoose";

export interface ProfileFields {
  name: string;
  nextTripNumber: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface TripFields {
  profileId: Types.ObjectId;
  tripNumber: number;
  loadingDate: string;
  driverName: string;
  truckNumber: string;
  containerNumber: string;
  containerSize: string;
  esrNumber: string;
  naqalPermitNumber: string;
  naqalPermitCharges: number;
  waitingCharges: number;
  gatePassCharges: number;
  washingCharges: number;
  inspectionCharges: number;
  offloadingDate: string | null;
  offloadingPoint: string;
  loadingNote: string;
  loadingPoint: string;
  paidTo: string;
  supplierRate: number;
  paidAdvance: number;
  paidDate: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const ProfileSchema = new Schema<ProfileFields>(
  {
    name: { type: String, required: true, unique: true, trim: true, maxlength: 80 },
    nextTripNumber: { type: Number, required: true, default: 1, min: 1 },
  },
  { timestamps: true },
);

const TripSchema = new Schema<TripFields>(
  {
    profileId: { type: Schema.Types.ObjectId, ref: "Profile", required: true },
    tripNumber: { type: Number, required: true, min: 1 },
    loadingDate: { type: String },
    driverName: { type: String, trim: true, maxlength: 120 },
    truckNumber: { type: String, trim: true, maxlength: 40 },
    containerNumber: { type: String, default: "", trim: true, maxlength: 60 },
    containerSize: { type: String, default: "", trim: true, maxlength: 30 },
    esrNumber: { type: String, default: "", trim: true, maxlength: 60 },
    naqalPermitNumber: { type: String, default: "", trim: true, maxlength: 60 },
    naqalPermitCharges: { type: Number, required: true, default: 0, min: 0 },
    waitingCharges: { type: Number, required: true, default: 0, min: 0 },
    gatePassCharges: { type: Number, required: true, default: 0, min: 0 },
    washingCharges: { type: Number, required: true, default: 0, min: 0 },
    inspectionCharges: { type: Number, required: true, default: 0, min: 0 },
    offloadingDate: { type: String, default: null },
    offloadingPoint: { type: String, default: "", trim: true, maxlength: 80 },
    loadingNote: { type: String, default: "", maxlength: 120 },
    loadingPoint: { type: String, trim: true, maxlength: 80 },
    paidTo: { type: String, default: "", maxlength: 120 },
    supplierRate: { type: Number, required: true, min: 0 },
    paidAdvance: { type: Number, required: true, default: 0, min: 0 },
    paidDate: { type: String, default: null },
  },
  { timestamps: true },
);
TripSchema.index({ profileId: 1, tripNumber: 1 }, { unique: true });
TripSchema.index({ profileId: 1, loadingDate: 1 });
TripSchema.index({ profileId: 1, loadingPoint: 1 });

export const ProfileModel =
  (models.Profile as Model<ProfileFields> | undefined) ?? model<ProfileFields>("Profile", ProfileSchema);
export const TripModel =
  (models.Trip as Model<TripFields> | undefined) ?? model<TripFields>("Trip", TripSchema);

export type ProfileDocument = ProfileFields & { _id: Types.ObjectId };
export type TripDocument = TripFields & { _id: Types.ObjectId };

export function serializeProfile(profile: ProfileDocument) {
  return {
    id: profile._id.toString(),
    name: profile.name,
    nextTripNumber: profile.nextTripNumber,
    createdAt: profile.createdAt.toISOString(),
    updatedAt: profile.updatedAt.toISOString(),
  };
}

export function serializeTrip(trip: TripDocument) {
  return {
    id: trip._id.toString(),
    profileId: trip.profileId.toString(),
    tripNumber: trip.tripNumber,
    loadingDate: trip.loadingDate,
    driverName: trip.driverName,
    truckNumber: trip.truckNumber,
    containerNumber: trip.containerNumber ?? "",
    containerSize: trip.containerSize ?? "",
    esrNumber: trip.esrNumber ?? "",
    naqalPermitNumber: trip.naqalPermitNumber ?? "",
    naqalPermitCharges: trip.naqalPermitCharges ?? 0,
    waitingCharges: trip.waitingCharges ?? 0,
    gatePassCharges: trip.gatePassCharges ?? 0,
    washingCharges: trip.washingCharges ?? 0,
    inspectionCharges: trip.inspectionCharges ?? 0,
    offloadingDate: trip.offloadingDate ?? null,
    offloadingPoint: trip.offloadingPoint ?? "",
    loadingNote: trip.loadingNote,
    loadingPoint: trip.loadingPoint,
    paidTo: trip.paidTo,
    supplierRate: trip.supplierRate,
    paidAdvance: trip.paidAdvance,
    paidDate: trip.paidDate,
    createdAt: trip.createdAt.toISOString(),
    updatedAt: trip.updatedAt.toISOString(),
  };
}

export function isMongoId(value: string) {
  return mongoose.isValidObjectId(value);
}
