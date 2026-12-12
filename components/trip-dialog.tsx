"use client";

import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { Trip, TripDraft } from "@/lib/types";

const draftSchema = z.object({
  loadingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  driverName: z.string().trim().min(1, "Enter a driver name."),
  truckNumber: z.string().trim().min(1, "Enter a truck number."),
  containerNumber: z.string().trim(),
  containerSize: z.string().trim(),
  esrNumber: z.string().trim(),
  naqalPermitNumber: z.string().trim(),
  naqalPermitCharges: z.number().finite().nonnegative(),
  waitingCharges: z.number().finite().nonnegative(),
  gatePassCharges: z.number().finite().nonnegative(),
  washingCharges: z.number().finite().nonnegative(),
  inspectionCharges: z.number().finite().nonnegative(),
  offloadingDate: z.string().nullable(),
  offloadingPoint: z.string().trim(),
  loadingNote: z.string().trim(),
  loadingPoint: z.string().trim().min(1, "Choose or enter a loading point."),
  paidTo: z.string().trim(),
  supplierRate: z.number().finite().nonnegative("Rate must be zero or more."),
  paidAdvance: z.number().finite().nonnegative("Advance must be zero or more."),
  paidDate: z.string().nullable(),
});

function localDate() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function emptyDraft(point = ""): TripDraft {
  return {
    loadingDate: "",
    driverName: "",
    truckNumber: "",
    containerNumber: "",
    containerSize: "",
    esrNumber: "",
    naqalPermitNumber: "",
    naqalPermitCharges: 0,
    waitingCharges: 0,
    gatePassCharges: 0,
    washingCharges: 0,
    inspectionCharges: 0,
    offloadingDate: null,
    offloadingPoint: "",
    loadingNote: "",
    loadingPoint: point,
    paidTo: "",
    supplierRate: 0,
    paidAdvance: 0,
    paidDate: null,
  };
}

export function TripDialog({
  open,
  onOpenChange,
  profileName,
  trips,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profileName: string;
  trips: Trip[];
  onSave: (draft: TripDraft, confirmOverpayment: boolean) => Promise<void>;
}) {
  const [draft, setDraft] = useState<TripDraft>(() => ({
    ...emptyDraft(trips[0]?.loadingPoint ?? ""),
    supplierRate: trips[0]?.supplierRate ?? 0,
    paidAdvance: trips[0]?.paidAdvance ?? 0,
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [newPoint, setNewPoint] = useState(false);
  const points = useMemo(() => [...new Set(trips.map((trip) => trip.loadingPoint).filter(Boolean))].sort(), [trips]);
  const drivers = useMemo(() => [...new Set(trips.map((trip) => trip.driverName).filter(Boolean))], [trips]);
  const trucks = useMemo(() => [...new Set(trips.map((trip) => trip.truckNumber).filter(Boolean))], [trips]);

  useEffect(() => {
    if (open) {
      setDraft((current) => current.loadingDate ? current : { ...current, loadingDate: localDate() });
    }
  }, [open]);

  function update<K extends keyof TripDraft>(key: K, value: TripDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function selectPoint(point: string) {
    update("loadingPoint", point);
    const previous = trips.find((trip) => trip.loadingPoint.toLowerCase() === point.toLowerCase());
    if (previous) {
      update("supplierRate", previous.supplierRate);
      update("paidAdvance", previous.paidAdvance);
    } else {
      update("supplierRate", 0);
      update("paidAdvance", 0);
    }
    setNewPoint(false);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const parsed = draftSchema.safeParse(draft);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the trip details.");
      return;
    }
    const confirmOverpayment = parsed.data.paidAdvance > parsed.data.supplierRate;
    if (confirmOverpayment && !window.confirm("The advance is higher than the supplier rate. Save this trip anyway?")) return;
    setBusy(true);
    try {
      await onSave(parsed.data, confirmOverpayment);
      const point = draft.loadingPoint;
      const date = draft.loadingDate;
      setDraft({
        ...emptyDraft(point),
        loadingDate: date,
        supplierRate: draft.supplierRate,
        paidAdvance: draft.paidAdvance,
      });
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save this trip.");
    } finally {
      setBusy(false);
    }
  }

  const balance = Number(draft.supplierRate || 0) - Number(draft.paidAdvance || 0);

  return (
    <Dialog
      description={`Add a trip for company ${profileName}. The loading point and date stay selected after saving.`}
      onOpenChange={onOpenChange}
      open={open}
      title="Add trip"
    >
      <form onSubmit={submit}>
        <div className="form-grid">
          <label className="form-field">
            <span className="form-label">Loading date</span>
            <input className="input" onChange={(event) => update("loadingDate", event.target.value)} required type="date" value={draft.loadingDate} />
          </label>
          <label className="form-field">
            <span className="form-label">Loading point</span>
            <div style={{ display: "flex", gap: 6 }}>
              {newPoint
                ? <input autoFocus className="input" onChange={(event) => update("loadingPoint", event.target.value)} placeholder="Enter loading point" value={draft.loadingPoint} />
                : <select className="select" onChange={(event) => event.target.value === "__new__" ? setNewPoint(true) : selectPoint(event.target.value)} value={points.includes(draft.loadingPoint) ? draft.loadingPoint : ""}>
                    <option value="">Choose a point</option>
                    {points.map((point) => <option key={point} value={point}>{point}</option>)}
                    <option value="__new__">+ Add a new point</option>
                  </select>}
              <Button aria-label={newPoint ? "Choose an existing point" : "Add a new point"} className="button-icon" onClick={() => setNewPoint((value) => !value)} type="button" variant="secondary">
                {newPoint ? "−" : "+"}
              </Button>
            </div>
            {points.length > 0 && !newPoint && (
              <div className="quick-points">
                {points.slice(0, 5).map((point) => (
                  <button className={`point-chip ${draft.loadingPoint === point ? "selected" : ""}`} key={point} onClick={() => selectPoint(point)} type="button">{point}</button>
                ))}
              </div>
            )}
          </label>
          <label className="form-field">
            <span className="form-label">Driver name</span>
            <input autoComplete="off" className="input" list="driver-suggestions" onChange={(event) => update("driverName", event.target.value)} placeholder="e.g. Rashid Khan" value={draft.driverName} />
            <datalist id="driver-suggestions">{drivers.map((driver) => <option key={driver} value={driver} />)}</datalist>
          </label>
          <label className="form-field">
            <span className="form-label">Truck number</span>
            <input autoComplete="off" className="input" list="truck-suggestions" onChange={(event) => update("truckNumber", event.target.value)} placeholder="e.g. DXB 48321" value={draft.truckNumber} />
            <datalist id="truck-suggestions">{trucks.map((truck) => <option key={truck} value={truck} />)}</datalist>
          </label>
          <label className="form-field">
            <span className="form-label">Container number</span>
            <input className="input" onChange={(event) => update("containerNumber", event.target.value)} placeholder="e.g. CONT 123456" value={draft.containerNumber} />
          </label>
          <label className="form-field">
            <span className="form-label">Container size</span>
            <input className="input" onChange={(event) => update("containerSize", event.target.value)} placeholder="e.g. 20ft / 40ft" value={draft.containerSize} />
          </label>
          <label className="form-field">
            <span className="form-label">ESR number</span>
            <input className="input" onChange={(event) => update("esrNumber", event.target.value)} value={draft.esrNumber} />
          </label>
          <label className="form-field">
            <span className="form-label">Naqal seekah permit number</span>
            <input className="input" onChange={(event) => update("naqalPermitNumber", event.target.value)} value={draft.naqalPermitNumber} />
          </label>
          <label className="form-field">
            <span className="form-label">Naqal seekah permit charges · AED</span>
            <input className="input" min="0" onChange={(event) => update("naqalPermitCharges", Number(event.target.value))} step="0.01" type="number" value={draft.naqalPermitCharges} />
          </label>
          <label className="form-field">
            <span className="form-label">Waiting charges · AED</span>
            <input className="input" min="0" onChange={(event) => update("waitingCharges", Number(event.target.value))} step="0.01" type="number" value={draft.waitingCharges} />
          </label>
          <label className="form-field">
            <span className="form-label">Gate pass charges · AED</span>
            <input className="input" min="0" onChange={(event) => update("gatePassCharges", Number(event.target.value))} step="0.01" type="number" value={draft.gatePassCharges} />
          </label>
          <label className="form-field">
            <span className="form-label">Washing charges · AED</span>
            <input className="input" min="0" onChange={(event) => update("washingCharges", Number(event.target.value))} step="0.01" type="number" value={draft.washingCharges} />
          </label>
          <label className="form-field">
            <span className="form-label">Inspection charges · AED</span>
            <input className="input" min="0" onChange={(event) => update("inspectionCharges", Number(event.target.value))} step="0.01" type="number" value={draft.inspectionCharges} />
          </label>
          <label className="form-field">
            <span className="form-label">Off-loading date</span>
            <input className="input" onChange={(event) => update("offloadingDate", event.target.value || null)} type="date" value={draft.offloadingDate ?? ""} />
          </label>
          <label className="form-field">
            <span className="form-label">Off-loading point</span>
            <input className="input" onChange={(event) => update("offloadingPoint", event.target.value)} value={draft.offloadingPoint} />
          </label>
          <label className="form-field">
            <span className="form-label">Loading note / DO</span>
            <input className="input" onChange={(event) => update("loadingNote", event.target.value)} placeholder="Delivery order no." value={draft.loadingNote} />
          </label>
          <label className="form-field">
            <span className="form-label">Paid to</span>
            <input className="input" onChange={(event) => update("paidTo", event.target.value)} placeholder="Recipient name" value={draft.paidTo} />
          </label>
          <label className="form-field">
            <span className="form-label">Supplier rate · AED</span>
            <input className="input" min="0" onChange={(event) => update("supplierRate", Number(event.target.value))} step="0.01" type="number" value={draft.supplierRate} />
          </label>
          <label className="form-field">
            <span className="form-label">Paid advance · AED</span>
            <input className="input" min="0" onChange={(event) => update("paidAdvance", Number(event.target.value))} step="0.01" type="number" value={draft.paidAdvance} />
          </label>
          <label className="form-field full">
            <span className="form-label">Paid date</span>
            <input className="input" onChange={(event) => update("paidDate", event.target.value || null)} type="date" value={draft.paidDate ?? ""} />
          </label>
          <div className="form-field full">
            <div className="balance-preview"><span>Supplier balance · calculated automatically</span><strong>AED {balance.toLocaleString("en-AE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></div>
          </div>
        </div>
        {error && <div className="field-error" role="alert">{error}</div>}
        <div className="form-actions">
          <Button onClick={() => onOpenChange(false)} type="button" variant="secondary">Done</Button>
          <Button disabled={busy} type="submit">{busy ? "Saving…" : "Save trip"}</Button>
        </div>
        <p className="form-footnote">Tip: pressing Enter saves and keeps the date and loading point ready for your next entry.</p>
      </form>
    </Dialog>
  );
}
