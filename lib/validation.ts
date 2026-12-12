import { z } from "zod";

export const dateString = z.string().refine((value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}, "Enter a valid date.");

export const profileSchema = z.object({
  name: z.string().trim().min(1).max(80),
});

const tripFields = z.object({
  loadingDate: dateString,
  driverName: z.string().trim().min(1).max(120),
  truckNumber: z.string().trim().min(1).max(40),
  containerNumber: z.string().trim().max(60).default(""),
  containerSize: z.string().trim().max(30).default(""),
  esrNumber: z.string().trim().max(60).default(""),
  naqalPermitNumber: z.string().trim().max(60).default(""),
  naqalPermitCharges: z.number().finite().nonnegative().default(0),
  waitingCharges: z.number().finite().nonnegative().default(0),
  gatePassCharges: z.number().finite().nonnegative().default(0),
  washingCharges: z.number().finite().nonnegative().default(0),
  inspectionCharges: z.number().finite().nonnegative().default(0),
  offloadingDate: dateString.nullable().default(null),
  offloadingPoint: z.string().trim().max(80).default(""),
  loadingNote: z.string().trim().max(120).default(""),
  loadingPoint: z.string().trim().min(1).max(80),
  paidTo: z.string().trim().max(120).default(""),
  supplierRate: z.number().finite().nonnegative(),
  paidAdvance: z.number().finite().nonnegative(),
  paidDate: dateString.nullable().optional(),
  confirmOverpayment: z.boolean().optional(),
});

export const tripSchema = tripFields.superRefine((trip, ctx) => {
  if (trip.paidAdvance > trip.supplierRate && !trip.confirmOverpayment) {
    ctx.addIssue({
      code: "custom",
      path: ["confirmOverpayment"],
      message: "Confirm the advance exceeds the supplier rate.",
    });
  }
});

export const tripImportSchema = tripFields.extend({
  loadingDate: z.union([dateString, z.literal("")]),
  driverName: z.string().trim().max(120).default(""),
  truckNumber: z.string().trim().max(40).default(""),
  loadingPoint: z.string().trim().max(80).default(""),
}).superRefine((trip, ctx) => {
  if (trip.paidAdvance > trip.supplierRate && !trip.confirmOverpayment) {
    ctx.addIssue({
      code: "custom",
      path: ["confirmOverpayment"],
      message: "Confirm the advance exceeds the supplier rate.",
    });
  }
});

export const tripUpdateSchema = tripFields.partial().extend({
  confirmOverpayment: z.boolean().optional(),
});

export type TripInput = z.infer<typeof tripSchema>;
