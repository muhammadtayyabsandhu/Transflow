import ExcelJS from "exceljs";
import type { ProfileDocument, TripDocument } from "@/lib/models";
import { tripImportSchema } from "@/lib/validation";

const columns = [
  "SL / Trip ID",
  "Loading date",
  "Driver name",
  "Truck number",
  "Loading note / DO",
  "Loading point",
  "Transporter (supplier)",
  "Paid to",
  "Supplier rate",
  "Paid advance",
  "Supplier balance",
  "Paid date",
];

export class WorkbookImportError extends Error {}

function uniqueSheetName(profileName: string, usedNames: Set<string>) {
  const base = profileName.replace(/[\\/:*?\[\]]/g, " ").trim().slice(0, 31) || "Trips";
  let name = base;
  let suffix = 2;
  while (usedNames.has(name.toLocaleLowerCase())) {
    const ending = ` (${suffix++})`;
    name = `${base.slice(0, 31 - ending.length)}${ending}`;
  }
  usedNames.add(name.toLocaleLowerCase());
  return name;
}

function addTripSheet(
  workbook: ExcelJS.Workbook,
  profileName: string,
  trips: TripDocument[],
  usedNames: Set<string>,
) {
  const worksheet = workbook.addWorksheet(uniqueSheetName(profileName, usedNames));
  worksheet.mergeCells("A1:L1");
  worksheet.mergeCells("A2:L2");
  worksheet.getCell("A1").value = profileName;
  worksheet.getCell("A2").value = `COMPANY TRIP REGISTER  ·  Generated ${new Date().toLocaleDateString("en-AE", { day: "2-digit", month: "short", year: "numeric" })}`;
  worksheet.getRow(1).height = 36;
  worksheet.getRow(1).font = { bold: true, size: 18, color: { argb: "FFFFFFFF" } };
  worksheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF173B35" } };
  worksheet.getRow(1).alignment = { horizontal: "left", vertical: "middle", indent: 1 };
  worksheet.getRow(2).height = 24;
  worksheet.getRow(2).font = { bold: true, size: 10, color: { argb: "FF355B52" } };
  worksheet.getRow(2).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8F0EC" } };
  worksheet.getRow(2).alignment = { horizontal: "left", vertical: "middle", indent: 1 };
  worksheet.columns = columns.map((_, index) => ({
    key: String(index),
    width: [13, 15, 22, 16, 20, 18, 22, 18, 16, 14, 18, 15][index],
  }));
  columns.forEach((header, index) => {
    worksheet.getCell(3, index + 1).value = header;
  });
  worksheet.views = [{ state: "frozen", ySplit: 3 }];
  worksheet.autoFilter = { from: "A3", to: "L3" };
  worksheet.getRow(3).height = 28;
  worksheet.getRow(3).font = { bold: true, color: { argb: "FFFFFFFF" } };
  worksheet.getRow(3).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF277C65" } };
  worksheet.getRow(3).alignment = { vertical: "middle", wrapText: true };
  worksheet.pageSetup = {
    paperSize: 9,
    orientation: "landscape",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    printTitlesRow: "1:3",
    margins: { left: 0.25, right: 0.25, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
  };

  trips.forEach((trip, index) => {
    const rowNumber = index + 4;
    const row = worksheet.addRow([
      trip.tripNumber,
      trip.loadingDate,
      trip.driverName,
      trip.truckNumber,
      trip.loadingNote,
      trip.loadingPoint,
      profileName,
      trip.paidTo,
      trip.supplierRate,
      trip.paidAdvance,
      { formula: `I${rowNumber}-J${rowNumber}`, result: trip.supplierRate - trip.paidAdvance },
      trip.paidDate ?? "",
    ]);
    row.height = 22;
    row.alignment = { vertical: "middle" };
    row.border = { bottom: { style: "hair", color: { argb: "FFD8E2DD" } } };
    if (index % 2 === 1) {
      row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3F7F5" } };
    }
  });

  const firstDataRow = 4;
  const totalRow = trips.length + firstDataRow;
  const lastDataRow = totalRow - 1;
  worksheet.addRow([
    "TOTAL",
    "", "", "", "", "", "", "",
    trips.length ? { formula: `SUM(I${firstDataRow}:I${lastDataRow})` } : 0,
    trips.length ? { formula: `SUM(J${firstDataRow}:J${lastDataRow})` } : 0,
    trips.length ? { formula: `I${totalRow}-J${totalRow}` } : 0,
    "",
  ]);
  worksheet.getRow(totalRow).height = 26;
  worksheet.getRow(totalRow).font = { bold: true, color: { argb: "FF173B35" } };
  worksheet.getRow(totalRow).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8F0EC" } };
  worksheet.getRow(totalRow).border = { top: { style: "thin", color: { argb: "FFCBD5D1" } } };
  worksheet.getColumn(9).numFmt = '"AED" #,##0.00';
  worksheet.getColumn(10).numFmt = '"AED" #,##0.00';
  worksheet.getColumn(11).numFmt = '"AED" #,##0.00';
  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber >= firstDataRow && rowNumber < totalRow) {
      row.getCell(2).numFmt = "dd-mmm-yyyy";
      row.getCell(12).numFmt = "dd-mmm-yyyy";
    }
  });
}

export async function exportWorkbook(
  profiles: Array<{ profile: ProfileDocument; trips: TripDocument[] }>,
) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "TransFlow";
  workbook.created = new Date();
  workbook.calcProperties.fullCalcOnLoad = true;
  const usedNames = new Set<string>();
  for (const { profile, trips } of profiles) {
    addTripSheet(workbook, profile.name, trips, usedNames);
  }
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

function normalizedHeader(value: unknown) {
  return String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function cellValue(value: ExcelJS.CellValue): unknown {
  if (value && typeof value === "object" && "result" in value) {
    return value.result;
  }
  if (value && typeof value === "object" && "text" in value) {
    return value.text;
  }
  return value;
}

function readDate(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.valueOf())) {
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    const date = new Date(Date.UTC(1899, 11, 30) + Math.round(value * 86400000));
    return date.toISOString().slice(0, 10);
  }
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const alternate = trimmed.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (alternate) {
    const [, first, second, year] = alternate;
    const [day, month] = Number(first) > 12 ? [first, second] : [second, first];
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }
  return null;
}

export async function parseTripWorkbook(buffer: Uint8Array, profileId: string) {
  const workbook = new ExcelJS.Workbook();
  const excelBuffer = new ArrayBuffer(buffer.byteLength);
  new Uint8Array(excelBuffer).set(buffer);
  try {
    await workbook.xlsx.load(excelBuffer);
  } catch {
    throw new WorkbookImportError("The workbook could not be read. Check that it is a valid .xlsx file.");
  }
  const worksheet = workbook.worksheets[0];
  if (!worksheet) throw new WorkbookImportError("The workbook has no worksheets.");

  let headerRowNumber = 1;
  let headers = new Map<string, number>();
  for (let rowNumber = 1; rowNumber <= worksheet.rowCount; rowNumber += 1) {
    const rowHeaders = new Map<string, number>();
    worksheet.getRow(rowNumber).eachCell((cell, column) => {
      rowHeaders.set(normalizedHeader(cellValue(cell.value)), column);
    });
    if (
      ["Loading date", "Date"].some((name) => rowHeaders.has(normalizedHeader(name))) &&
      ["Driver name", "Driver"].some((name) => rowHeaders.has(normalizedHeader(name))) &&
      ["Truck no", "Truck number", "Truck"].some((name) => rowHeaders.has(normalizedHeader(name)))
    ) {
      headerRowNumber = rowNumber;
      headers = rowHeaders;
      break;
    }
  }
  const column = (...names: string[]) => names.map(normalizedHeader).map((name) => headers.get(name)).find(Boolean);
  const tripNumberColumn = column("SL / Trip ID", "Trip ID", "SL");
  const dateColumn = column("Loading date", "Date");
  const driverColumn = column("Driver name", "Driver");
  const truckColumn = column("Truck no", "Truck number", "Truck");
  const noteColumn = column("Loading note / DO", "Loading note", "DO");
  const pointColumn = column("Loading point", "Point");
  const paidToColumn = column("Paid to");
  const rateColumn = column("Supplier rate", "Rate");
  const advanceColumn = column("PAID ADV", "Paid advance", "Advance");
  const paidDateColumn = column("PAID DATE", "Paid date");
  const containerNumberColumn = column("Container number");
  const containerSizeColumn = column("Container size");
  const esrNumberColumn = column("ESR number");
  const permitNumberColumn = column("Naqal seekah permit number", "Naqal seekah permit");
  const permitChargesColumn = column("Naqal seekah permit charges", "Permit charges");
  const waitingChargesColumn = column("Waiting charges");
  const gatePassChargesColumn = column("Gate pass charges");
  const washingChargesColumn = column("Washing charges");
  const inspectionChargesColumn = column("Inspection charges");
  const offloadingDateColumn = column("Off-loading date", "Offloading date");
  const offloadingPointColumn = column("Off-loading point", "Offloading point");

  if (!dateColumn || !driverColumn || !truckColumn || !pointColumn || !rateColumn) {
    throw new WorkbookImportError("The first worksheet is missing required trip columns.");
  }

  const imported: Array<{
    profileId: string;
    tripNumber: number;
    loadingDate: string;
    driverName: string;
    truckNumber: string;
    loadingNote: string;
    loadingPoint: string;
    paidTo: string;
    supplierRate: number;
    paidAdvance: number;
    paidDate: string | null;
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
  }> = [];
  const errors: string[] = [];

  worksheet.eachRow((row, rowNumber) => {
    let hasValues = false;
    row.eachCell({ includeEmpty: false }, (cell) => {
      const value = cellValue(cell.value);
      if (value != null && value !== "") hasValues = true;
    });
    if (rowNumber <= headerRowNumber || !hasValues) return;
    const get = (index?: number) => index ? cellValue(row.getCell(index).value) : null;
    if (String(get(1) ?? "").trim().toLowerCase() === "total") return;
    const rawDate = get(dateColumn);
    const date = readDate(rawDate);
    const rate = Number(get(rateColumn));
    const advanceRaw = advanceColumn ? get(advanceColumn) : 0;
    const advance = advanceRaw == null || advanceRaw === "" ? 0 : Number(advanceRaw);
    const numberValue = (index?: number) => {
      if (!index) return 0;
      const value = get(index);
      return value == null || value === "" ? 0 : Number(value);
    };
    const raw = {
      loadingDate: date ?? (rawDate == null || rawDate === "" ? "" : null),
      driverName: String(get(driverColumn) ?? "").trim(),
      truckNumber: String(get(truckColumn) ?? "").trim(),
      loadingNote: String(get(noteColumn) ?? "").trim(),
      loadingPoint: String(get(pointColumn) ?? "").trim(),
      paidTo: String(get(paidToColumn) ?? "").trim(),
      supplierRate: rate,
      paidAdvance: advance,
      paidDate: readDate(get(paidDateColumn)),
      containerNumber: String(get(containerNumberColumn) ?? "").trim(),
      containerSize: String(get(containerSizeColumn) ?? "").trim(),
      esrNumber: String(get(esrNumberColumn) ?? "").trim(),
      naqalPermitNumber: String(get(permitNumberColumn) ?? "").trim(),
      naqalPermitCharges: numberValue(permitChargesColumn),
      waitingCharges: numberValue(waitingChargesColumn),
      gatePassCharges: numberValue(gatePassChargesColumn),
      washingCharges: numberValue(washingChargesColumn),
      inspectionCharges: numberValue(inspectionChargesColumn),
      offloadingDate: readDate(get(offloadingDateColumn)),
      offloadingPoint: String(get(offloadingPointColumn) ?? "").trim(),
      confirmOverpayment: true,
    };
    const parsed = tripImportSchema.safeParse(raw);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const fieldNames: Record<string, string> = {
        loadingDate: "Loading date",
        driverName: "Driver name",
        truckNumber: "Truck no",
        loadingPoint: "Loading point",
        supplierRate: "Supplier rate",
        paidAdvance: "Paid advance",
        paidDate: "Paid date",
      };
      const field = issue?.path[0];
      const fieldName = typeof field === "string" ? fieldNames[field] : undefined;
      errors.push(`Row ${rowNumber}${fieldName ? ` (${fieldName})` : ""}: ${issue?.message ?? "Invalid trip data."}`);
      return;
    }
    const tripId = Number(get(tripNumberColumn));
    const tripData = { ...parsed.data };
    delete tripData.confirmOverpayment;
    imported.push({
      ...tripData,
      paidDate: tripData.paidDate ?? null,
      offloadingDate: tripData.offloadingDate ?? null,
      profileId,
      tripNumber: Number.isSafeInteger(tripId) && tripId > 0 ? tripId : 0,
    });
  });

  if (errors.length) throw new WorkbookImportError(errors.slice(0, 5).join(" "));
  return imported;
}
