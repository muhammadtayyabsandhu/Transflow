import type { TripFields } from "@/lib/models";
import type { serializeTrip } from "@/lib/models";

export type TripRecord = ReturnType<typeof serializeTrip> & { supplierBalance: number };

export function withBalance<T extends Pick<TripFields, "supplierRate" | "paidAdvance">>(trip: T) {
  return { ...trip, supplierBalance: Math.round((trip.supplierRate - trip.paidAdvance) * 100) / 100 };
}

export function normalizeTripInput(input: Record<string, unknown>) {
  return {
    loadingDate: input.loadingDate,
    driverName: input.driverName,
    truckNumber: input.truckNumber,
    containerNumber: input.containerNumber ?? "",
    containerSize: input.containerSize ?? "",
    esrNumber: input.esrNumber ?? "",
    naqalPermitNumber: input.naqalPermitNumber ?? "",
    naqalPermitCharges: input.naqalPermitCharges ?? 0,
    waitingCharges: input.waitingCharges ?? 0,
    gatePassCharges: input.gatePassCharges ?? 0,
    washingCharges: input.washingCharges ?? 0,
    inspectionCharges: input.inspectionCharges ?? 0,
    offloadingDate: input.offloadingDate ?? null,
    offloadingPoint: input.offloadingPoint ?? "",
    loadingNote: input.loadingNote ?? "",
    loadingPoint: input.loadingPoint,
    paidTo: input.paidTo ?? "",
    supplierRate: input.supplierRate,
    paidAdvance: input.paidAdvance ?? 0,
    paidDate: input.paidDate ?? null,
    confirmOverpayment: input.confirmOverpayment === true,
  };
}
