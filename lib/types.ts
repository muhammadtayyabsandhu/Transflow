export type ProfileSummary = {
  id: string;
  name: string;
  tripCount: number;
  balanceDue: number;
  lastUpdated: string | null;
};

export type Trip = {
  id: string;
  profileId: string;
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
  supplierBalance: number;
  paidDate: string | null;
  createdAt: string;
  updatedAt: string;
};

export type TripDraft = Omit<Trip, "id" | "profileId" | "tripNumber" | "supplierBalance" | "createdAt" | "updatedAt">;

export type TripFilters = {
  search: string;
  point: string;
  from: string;
  to: string;
  status: "all" | "paid" | "unpaid";
};
