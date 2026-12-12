"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  ArrowDownToLine,
  ArrowRight,
  BarChart3,
  CalendarDays,
  CheckCheck,
  CircleDollarSign,
  FileSpreadsheet,
  LayoutDashboard,
  Menu,
  Moon,
  Plus,
  Search,
  Settings2,
  Sun,
  Trash2,
  Truck,
  Upload,
  Wallet,
  X,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast, Toaster } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { TripDialog } from "@/components/trip-dialog";
import type { ProfileSummary, Trip, TripDraft, TripFilters } from "@/lib/types";

type View = "profiles" | "overview" | "trips" | "today";
type SortKey = "tripNumber" | "loadingDate" | "supplierRate" | "supplierBalance";
type EditableKey =
  | "loadingDate" | "driverName" | "truckNumber" | "containerNumber" | "containerSize"
  | "esrNumber" | "naqalPermitNumber" | "naqalPermitCharges" | "waitingCharges"
  | "gatePassCharges" | "washingCharges" | "inspectionCharges" | "offloadingDate"
  | "offloadingPoint" | "loadingNote" | "loadingPoint" | "paidTo" | "supplierRate"
  | "paidAdvance" | "paidDate";
type TripEdits = Partial<Record<EditableKey, string>>;

const editableColumns: Array<{ key: EditableKey; label: string; type: "text" | "date" | "number" }> = [
  { key: "loadingDate", label: "Loading date", type: "date" },
  { key: "driverName", label: "Driver name", type: "text" },
  { key: "truckNumber", label: "Truck number", type: "text" },
  { key: "containerNumber", label: "Container number", type: "text" },
  { key: "containerSize", label: "Container size", type: "text" },
  { key: "esrNumber", label: "ESR number", type: "text" },
  { key: "naqalPermitNumber", label: "Naqal seekah permit", type: "text" },
  { key: "naqalPermitCharges", label: "Permit charges", type: "number" },
  { key: "waitingCharges", label: "Waiting charges", type: "number" },
  { key: "gatePassCharges", label: "Gate pass charges", type: "number" },
  { key: "washingCharges", label: "Washing charges", type: "number" },
  { key: "inspectionCharges", label: "Inspection charges", type: "number" },
  { key: "offloadingDate", label: "Off-loading date", type: "date" },
  { key: "offloadingPoint", label: "Off-loading point", type: "text" },
  { key: "loadingNote", label: "Loading note / DO", type: "text" },
  { key: "loadingPoint", label: "Loading point", type: "text" },
  { key: "paidTo", label: "Paid to", type: "text" },
  { key: "supplierRate", label: "Supplier rate", type: "number" },
  { key: "paidAdvance", label: "Paid advance", type: "number" },
  { key: "paidDate", label: "Paid date", type: "date" },
];

const initialFilters: TripFilters = { search: "", point: "", from: "", to: "", status: "all" };
const themeEvent = "transflow-theme-change";

function subscribeTheme(callback: () => void) {
  window.addEventListener(themeEvent, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(themeEvent, callback);
    window.removeEventListener("storage", callback);
  };
}

function getThemeSnapshot() {
  return localStorage.getItem("transflow-theme") === "dark";
}

function getServerThemeSnapshot() {
  return false;
}

function toggleTheme() {
  const nextTheme = localStorage.getItem("transflow-theme") === "dark" ? "light" : "dark";
  localStorage.setItem("transflow-theme", nextTheme);
  window.dispatchEvent(new Event(themeEvent));
}

function localDate() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function currency(value: number) {
  return new Intl.NumberFormat("en-AE", { style: "currency", currency: "AED", maximumFractionDigits: 2 }).format(value);
}

async function requestJSON<T>(url: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(url, { ...init, headers });
  const contentType = response.headers.get("content-type") ?? "";
  const payload = contentType.includes("application/json") ? await response.json() : null;
  if (!response.ok) throw new Error(payload?.error ?? `Request failed (${response.status}).`);
  return payload as T;
}

function EmptyState({ title, copy, icon = <Truck size={21} /> }: { title: string; copy: string; icon?: React.ReactNode }) {
  return (
    <div className="empty-state">
      <div className="empty-icon">{icon}</div>
      <div className="empty-title">{title}</div>
      <div className="empty-copy">{copy}</div>
    </div>
  );
}

function LoadingState({ label = "Loading your workspace…" }: { label?: string }) {
  return <div className="loading-screen"><span className="spinner" />{label}</div>;
}

function StatCard({ label, value, hint, icon, alert = false }: { label: string; value: string; hint: string; icon: React.ReactNode; alert?: boolean }) {
  return (
    <article className={`card stat-card ${alert ? "alert" : ""}`}>
      <div className="stat-top"><span>{label}</span><span className="stat-icon">{icon}</span></div>
      <div className="stat-value">{value}</div>
      <div className="stat-hint">{hint}</div>
    </article>
  );
}

function ProfileFormDialog({
  open,
  onOpenChange,
  profile,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: ProfileSummary | null;
  onSave: (name: string) => Promise<void>;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const name = new FormData(event.currentTarget).get("name");
      await onSave(typeof name === "string" ? name.trim() : "");
      onOpenChange(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save this profile.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      description={profile ? "Update the company name." : "Create a dedicated trip ledger for a company."}
      onOpenChange={onOpenChange}
      open={open}
      title={profile ? "Rename company" : "Add company"}
    >
      <form onSubmit={submit}>
        <label className="form-field">
          <span className="form-label">Company / transporter name</span>
          <input autoFocus className="input" defaultValue={profile?.name ?? ""} key={profile?.id ?? "new"} maxLength={80} name="name" placeholder="Write your company name" required />
        </label>
        {error && <div className="field-error" role="alert">{error}</div>}
        <div className="form-actions">
          <Button onClick={() => onOpenChange(false)} type="button" variant="secondary">Cancel</Button>
          <Button disabled={busy} type="submit">{busy ? "Saving…" : profile ? "Save changes" : "Create profile"}</Button>
        </div>
      </form>
    </Dialog>
  );
}

function TripsTable({
  trips,
  profileId,
  profileName,
  loading,
  onSaveChanges,
  onDeleted,
  onPaid,
}: {
  trips: Trip[];
  profileId: string;
  profileName: string;
  loading: boolean;
  onSaveChanges: (tripId: string, changes: TripEdits) => Promise<boolean>;
  onDeleted: (trip: Trip) => void;
  onPaid: (trip: Trip) => void;
}) {
  const [editing, setEditing] = useState<{ tripId: string; key: EditableKey } | null>(null);
  const [drafts, setDrafts] = useState<Record<string, TripEdits>>({});
  const [savingTripId, setSavingTripId] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>("loadingDate");
  const [descending, setDescending] = useState(true);

  const sortedTrips = useMemo(() => [...trips].sort((a, b) => {
    const left = a[sortKey];
    const right = b[sortKey];
    const result = typeof left === "number" && typeof right === "number"
      ? left - right
      : String(left).localeCompare(String(right));
    return descending ? -result : result;
  }), [trips, sortKey, descending]);
  const totals = useMemo(() => trips.reduce((sum, trip) => ({
    rate: sum.rate + trip.supplierRate,
    advance: sum.advance + trip.paidAdvance,
    balance: sum.balance + trip.supplierBalance,
  }), { rate: 0, advance: 0, balance: 0 }), [trips]);

  function toggleSort(key: SortKey) {
    if (sortKey === key) setDescending((value) => !value);
    else {
      setSortKey(key);
      setDescending(true);
    }
  }

  function editableCell(trip: Trip, key: EditableKey) {
    const column = editableColumns.find((item) => item.key === key)!;
    const savedValue = trip[key] ?? "";
    const previousDraft = drafts[trip.id]?.[key];
    const current = previousDraft ?? String(savedValue);
    if (editing?.tripId === trip.id && editing.key === key) {
      return (
        <input
          autoFocus
          className="cell-input"
          min={column.type === "number" ? 0 : undefined}
          onBlur={() => setEditing(null)}
          onChange={(event) => setDrafts((existing) => ({
            ...existing,
            [trip.id]: { ...existing[trip.id], [key]: event.target.value },
          }))}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
            if (event.key === "Escape") {
              event.currentTarget.value = current;
              setDrafts((existing) => {
                const rowDraft = { ...existing[trip.id] };
                if (previousDraft === undefined) delete rowDraft[key];
                else rowDraft[key] = previousDraft;
                const next = { ...existing };
                if (Object.keys(rowDraft).length) next[trip.id] = rowDraft;
                else delete next[trip.id];
                return next;
              });
              event.currentTarget.blur();
            }
          }}
          step={column.type === "number" ? "0.01" : undefined}
          type={column.type}
          defaultValue={current}
        />
      );
    }
    return (
      <button
        aria-label={`Edit ${column.label}`}
        className="table-cell-button"
        onClick={() => setEditing({ tripId: trip.id, key })}
        title={`Click to edit ${column.label.toLowerCase()}`}
        type="button"
      >
        {["supplierRate", "paidAdvance", "naqalPermitCharges", "waitingCharges", "gatePassCharges", "washingCharges", "inspectionCharges"].includes(key)
          ? currency(Number(current))
          : current || <span style={{ color: "#b1bbb6" }}>—</span>}
      </button>
    );
  }

  async function saveDraft(tripId: string) {
    const changes = drafts[tripId];
    if (!changes || !Object.keys(changes).length) return;
    setSavingTripId(tripId);
    try {
      if (await onSaveChanges(tripId, changes)) {
        setDrafts((existing) => {
          const next = { ...existing };
          delete next[tripId];
          return next;
        });
      }
    } finally {
      setSavingTripId(null);
    }
  }

  if (loading) {
    return <div className="card"><EmptyState title="Loading trips" copy="Your profile ledger is on its way." icon={<span className="spinner" />} /></div>;
  }
  if (!sortedTrips.length) {
    return <div className="card"><EmptyState title="No trips match this view" copy="Try changing your filters, or add a new trip to this profile." /></div>;
  }

  return (
    <div className="table-wrap">
      <table className="trips-table">
        <thead>
          <tr>
            <th><button className="table-cell-button" onClick={() => toggleSort("tripNumber")} type="button">SL / Trip ID</button></th>
            {editableColumns.map((column) => (
              <th key={column.key}>{column.key === "loadingDate"
                ? <button className="table-cell-button" onClick={() => toggleSort("loadingDate")} type="button">{column.label}</button>
                : column.label}</th>
            ))}
            <th>Transporter (supplier)</th>
            <th><button className="table-cell-button" onClick={() => toggleSort("supplierBalance")} type="button">Balance</button></th>
            <th>Payment</th>
            <th aria-label="Actions" />
          </tr>
        </thead>
        <tbody>
          {sortedTrips.map((trip) => (
            <tr key={`${profileId}-${trip.id}`}>
              <td className="trip-number">#{String(trip.tripNumber).padStart(3, "0")}</td>
              {editableColumns.map((column) => <td key={column.key}>{editableCell(trip, column.key)}</td>)}
              <td>{profileName}</td>
              <td>
                <span className={`balance-badge ${trip.supplierBalance > 0 ? "due" : "clear"}`}>{currency(trip.supplierBalance)}</span>
              </td>
              <td>
                <span className={`balance-badge ${trip.supplierBalance > 0 ? "due" : "clear"}`}>
                  {trip.supplierBalance > 0 ? "Due" : "Cleared"}
                </span>
              </td>
              <td>
                <div className="table-actions">
                  {drafts[trip.id] && (
                    <>
                      <Button disabled={savingTripId === trip.id} onClick={() => void saveDraft(trip.id)} size="small">
                        {savingTripId === trip.id ? "Saving…" : "Save"}
                      </Button>
                      <Button disabled={savingTripId === trip.id} onClick={() => setDrafts((existing) => {
                        const next = { ...existing };
                        delete next[trip.id];
                        return next;
                      })} size="small" variant="secondary">Cancel</Button>
                    </>
                  )}
                  {trip.supplierBalance > 0 && (
                    <button className="icon-button" onClick={() => onPaid(trip)} title="Mark balance paid" type="button"><CheckCheck size={15} /></button>
                  )}
                  <button className="icon-button" onClick={() => onDeleted(trip)} title="Delete trip" type="button"><Trash2 size={15} /></button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={editableColumns.length + 2}>TOTAL · {trips.length} {trips.length === 1 ? "trip" : "trips"}</td>
            <td className="table-total">{currency(totals.balance)}</td>
            <td colSpan={2} />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function ProfilesHome({
  profiles,
  loading,
  onSelect,
  onCreate,
  onEdit,
  onDelete,
  onExportAll,
}: {
  profiles: ProfileSummary[];
  loading: boolean;
  onSelect: (profile: ProfileSummary) => void;
  onCreate: () => void;
  onEdit: (profile: ProfileSummary) => void;
  onDelete: (profile: ProfileSummary) => void;
  onExportAll: () => void;
}) {
  return (
    <>
      <header className="page-header">
        <div><h1 className="page-title">Company profiles</h1><p className="page-subtitle">Companies and transporters, each with a separate trip ledger.</p></div>
        <div className="page-actions">
          {profiles.length > 0 && <Button onClick={onExportAll} variant="secondary"><FileSpreadsheet size={14} />Export all companies</Button>}
          <Button onClick={onCreate}><Plus size={15} />Add company</Button>
        </div>
      </header>
      {loading ? <LoadingState label="Loading companies…" /> : profiles.length === 0 ? (
        <div className="card"><EmptyState title="Create your first company profile" copy="Each company keeps its own trips, advances, balances, and exports." icon={<Truck size={22} />} /></div>
      ) : (
        <div className="profile-cards">
          {profiles.map((profile) => (
            <article className="card profile-card" key={profile.id}>
              <div className="profile-card-top">
                <span className="profile-card-avatar">{profile.name.slice(0, 2).toUpperCase()}</span>
                <button className="icon-button profile-menu-button" onClick={() => onEdit(profile)} title={`Rename ${profile.name}`} type="button"><Settings2 size={16} /></button>
              </div>
              <h2>{profile.name}</h2>
              <div className="profile-card-trips">{profile.tripCount} {profile.tripCount === 1 ? "trip" : "trips"} recorded</div>
              <div className="profile-card-balance">
                <div><span>Balance due</span><strong className={profile.balanceDue > 0 ? "due-text" : "clear-text"}>{currency(profile.balanceDue)}</strong></div>
                <div><span>Last updated</span><strong>{profile.lastUpdated ? new Date(`${profile.lastUpdated}T12:00:00`).toLocaleDateString("en-AE", { day: "numeric", month: "short", year: "numeric" }) : "—"}</strong></div>
              </div>
              <div className="profile-card-footer">
                <Button className="profile-open" onClick={() => onSelect(profile)} variant="secondary">Open company <ArrowRight size={14} /></Button>
                <button className="icon-button delete-profile" onClick={() => onDelete(profile)} title="Delete company" type="button"><Trash2 size={15} /></button>
              </div>
            </article>
          ))}
          <button className="card add-profile-card" onClick={onCreate} type="button"><span className="add-profile-icon"><Plus size={19} /></span><strong>Add another company</strong><span>Start a new company ledger</span></button>
        </div>
      )}
    </>
  );
}

function RecentTripCell({
  trip,
  field,
  onUpdated,
}: {
  trip: Trip;
  field: EditableKey;
  onUpdated: (tripId: string, key: EditableKey, value: string) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const column = editableColumns.find((item) => item.key === field)!;
  const current = trip[field] ?? "";

  if (editing) {
    return (
      <input
        autoFocus
        className="cell-input"
        min={column.type === "number" ? 0 : undefined}
        onBlur={(event) => {
          setEditing(false);
          const value = event.currentTarget.value;
          if (String(current) !== value) void onUpdated(trip.id, field, value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
          if (event.key === "Escape") {
            event.currentTarget.value = String(current);
            event.currentTarget.blur();
          }
        }}
        step={column.type === "number" ? "0.01" : undefined}
        type={column.type}
        defaultValue={String(current)}
      />
    );
  }

  return (
    <button
      aria-label={`Edit ${column.label}`}
      className="table-cell-button"
      onClick={() => setEditing(true)}
      title={`Click to edit ${column.label.toLowerCase()}`}
      type="button"
    >
      {field === "supplierRate" || field === "paidAdvance"
        ? currency(Number(current))
        : current || <span style={{ color: "#b1bbb6" }}>—</span>}
    </button>
  );
}

function Dashboard({
  trips,
  profile,
  today,
  onShowTrips,
  onUpdated,
}: {
  trips: Trip[];
  profile: ProfileSummary;
  today: string;
  onShowTrips: () => void;
  onUpdated: (tripId: string, key: EditableKey, value: string) => Promise<void>;
}) {
  const totalRate = trips.reduce((sum, trip) => sum + trip.supplierRate, 0);
  const totalPaid = trips.reduce((sum, trip) => sum + trip.paidAdvance, 0);
  const totalBalance = trips.reduce((sum, trip) => sum + trip.supplierBalance, 0);
  const daily = useMemo(() => {
    if (!today) return [];
    const days = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(`${today}T12:00:00`);
      date.setDate(date.getDate() - (6 - index));
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
      return { key, day: date.toLocaleDateString("en", { weekday: "short" }), trips: 0 };
    });
    const byDate = new Map(days.map((day) => [day.key, day]));
    trips.forEach((trip) => {
      const day = byDate.get(trip.loadingDate);
      if (day) day.trips += 1;
    });
    return days;
  }, [today, trips]);
  const byPoint = useMemo(() => {
    const balances = new Map<string, number>();
    trips.forEach((trip) => balances.set(trip.loadingPoint, (balances.get(trip.loadingPoint) ?? 0) + Math.max(trip.supplierBalance, 0)));
    return [...balances.entries()].map(([point, balance]) => ({ point, balance })).sort((a, b) => b.balance - a.balance).slice(0, 5);
  }, [trips]);
  const maxPoint = Math.max(...byPoint.map((item) => item.balance), 1);
  const recent = [...trips].sort((a, b) => b.loadingDate.localeCompare(a.loadingDate) || b.tripNumber - a.tripNumber).slice(0, 5);

  return (
    <>
      <header className="page-header">
        <div>
          <div className="eyebrow">{today ? new Date(`${today}T12:00:00`).toLocaleDateString("en-AE", { weekday: "long", day: "numeric", month: "long" }) : ""}</div>
          <h1 className="page-title">{profile.name} overview</h1>
          <p className="page-subtitle">Here’s how your transporter ledger is looking.</p>
        </div>
        <Button onClick={onShowTrips} variant="secondary"><CalendarDays size={15} />View all trips</Button>
      </header>
      <div className="stats-grid">
        <StatCard hint="Across this profile" icon={<Truck size={16} />} label="Total trips" value={String(trips.length)} />
        <StatCard hint="Total supplier charges" icon={<BarChart3 size={16} />} label="Total rate" value={currency(totalRate)} />
        <StatCard hint="Advances paid to date" icon={<Wallet size={16} />} label="Total paid" value={currency(totalPaid)} />
        <StatCard alert={totalBalance > 0} hint="Outstanding supplier amount" icon={<CircleDollarSign size={16} />} label="Balance due" value={currency(totalBalance)} />
      </div>
      <div className="chart-grid">
        <section className="card chart-card">
          <div><h2 className="section-title">Trip activity</h2><p className="section-caption">Trips recorded over the last 7 days</p></div>
          <div className="chart-body">
            <ResponsiveContainer height="100%" width="100%">
              <BarChart data={daily} margin={{ top: 8, right: 4, left: -22, bottom: 0 }}>
                <CartesianGrid stroke="#edf1ee" strokeDasharray="3 5" vertical={false} />
                <XAxis axisLine={false} dataKey="day" tick={{ fill: "#82918b", fontSize: 10 }} tickLine={false} />
                <YAxis allowDecimals={false} axisLine={false} tick={{ fill: "#82918b", fontSize: 10 }} tickLine={false} />
                <Tooltip cursor={{ fill: "#f2f7f4" }} />
                <Bar dataKey="trips" fill="#277c65" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="card chart-card">
          <div><h2 className="section-title">Balance by loading point</h2><p className="section-caption">Outstanding amount by location</p></div>
          <div className="balance-point-list">
            {byPoint.length === 0 ? <div className="chart-empty">Loading point balances appear here.</div> : byPoint.map((item) => (
              <div className="list-row" key={item.point}>
                <span className="point-label">{item.point}</span>
                <span className="bar-track"><span className="bar-fill" style={{ width: `${Math.max(4, item.balance / maxPoint * 100)}%` }} /></span>
                <span className="amount">{currency(item.balance)}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
      <section className="card recent-card">
        <div className="card-heading"><div><h2 className="section-title">Recent trips</h2><p className="section-caption">Latest activity in {profile.name} · Click a value to edit</p></div><Button onClick={onShowTrips} size="small" variant="ghost">See all <ArrowRight size={13} /></Button></div>
        {recent.length === 0 ? <EmptyState title="No trips yet" copy="Add your first trip to see activity in your dashboard." /> : (
          <div className="table-wrap recent-table">
            <table className="trips-table">
              <thead><tr><th>Trip</th><th>Loading date</th><th>Driver</th><th>Truck</th><th>Loading point</th><th>Supplier rate</th><th>Balance</th></tr></thead>
              <tbody>{recent.map((trip) => (
                <tr key={trip.id}>
                  <td className="trip-number">#{String(trip.tripNumber).padStart(3, "0")}</td>
                  <td><RecentTripCell field="loadingDate" onUpdated={onUpdated} trip={trip} /></td>
                  <td><RecentTripCell field="driverName" onUpdated={onUpdated} trip={trip} /></td>
                  <td><RecentTripCell field="truckNumber" onUpdated={onUpdated} trip={trip} /></td>
                  <td><RecentTripCell field="loadingPoint" onUpdated={onUpdated} trip={trip} /></td>
                  <td><RecentTripCell field="supplierRate" onUpdated={onUpdated} trip={trip} /></td>
                  <td><span className={`balance-badge ${trip.supplierBalance > 0 ? "due" : "clear"}`}>{currency(trip.supplierBalance)}</span></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

export function TransflowApp() {
  const [today, setToday] = useState("");
  const [profiles, setProfiles] = useState<ProfileSummary[]>([]);
  const [profileId, setProfileId] = useState("");
  const [trips, setTrips] = useState<Trip[]>([]);
  const [view, setView] = useState<View>("profiles");
  const [filters, setFilters] = useState<TripFilters>(initialFilters);
  const [profileLoading, setProfileLoading] = useState(true);
  const [tripsLoading, setTripsLoading] = useState(false);
  const [tripsProfileId, setTripsProfileId] = useState("");
  const [profileDialogOpen, setProfileDialogOpen] = useState(false);
  const [profileToEdit, setProfileToEdit] = useState<ProfileSummary | null>(null);
  const [tripDialogOpen, setTripDialogOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const darkMode = useSyncExternalStore(subscribeTheme, getThemeSnapshot, getServerThemeSnapshot);
  const [importOpen, setImportOpen] = useState(false);
  const [importBusy, setImportBusy] = useState(false);
  const importInput = useRef<HTMLInputElement>(null);
  const restoreInput = useRef<HTMLInputElement>(null);

  const activeProfile = profiles.find((profile) => profile.id === profileId) ?? null;

  useEffect(() => {
    setToday(localDate());
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("theme-dark", darkMode);
  }, [darkMode]);

  const loadProfiles = useCallback(async () => {
    setProfileLoading(true);
    try {
      const result = await requestJSON<ProfileSummary[]>("/api/profiles");
      setProfiles(result);
      if (!result.some((profile) => profile.id === profileId)) {
        const savedId = localStorage.getItem("transflow-profile");
        setProfileId(result.find((profile) => profile.id === savedId)?.id ?? result[0]?.id ?? "");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not load profiles.");
    } finally {
      setProfileLoading(false);
    }
  }, [profileId]);

  const loadTrips = useCallback(async (id: string) => {
    if (!id) {
      setTrips([]);
      return;
    }
    setTripsLoading(true);
    try {
      const result = await requestJSON<Trip[]>(`/api/profiles/${id}/trips`);
      setTrips(result);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not load trips.");
    } finally {
      setTripsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!profileId) return;
    localStorage.setItem("transflow-profile", profileId);
    let active = true;
    requestJSON<Trip[]>(`/api/profiles/${profileId}/trips`)
      .then((result) => {
        if (!active) return;
        setTrips(result);
        setTripsProfileId(profileId);
      })
      .catch((error: unknown) => {
        if (active) toast.error(error instanceof Error ? error.message : "Could not load trips.");
      })
      .finally(() => {
        if (active) setTripsLoading(false);
      });
    return () => { active = false; };
  }, [profileId]);

  useEffect(() => {
    let active = true;
    requestJSON<ProfileSummary[]>("/api/profiles")
      .then((result) => {
        if (!active) return;
        setProfiles(result);
        setProfileId((current) => {
          if (result.some((profile) => profile.id === current)) return current;
          const savedId = localStorage.getItem("transflow-profile");
          return result.find((profile) => profile.id === savedId)?.id ?? result[0]?.id ?? "";
        });
      })
      .catch((error: unknown) => {
        if (active) toast.error(error instanceof Error ? error.message : "Could not load profiles.");
      })
      .finally(() => {
        if (active) setProfileLoading(false);
      });
    return () => { active = false; };
  }, []);

  const filteredTrips = useMemo(() => {
    const search = filters.search.trim().toLowerCase();
    return trips.filter((trip) => {
      if (view === "today" && (!today || trip.loadingDate !== today)) return false;
      if (filters.point && trip.loadingPoint !== filters.point) return false;
      if (filters.from && trip.loadingDate < filters.from) return false;
      if (filters.to && trip.loadingDate > filters.to) return false;
      if (filters.status === "unpaid" && trip.supplierBalance <= 0) return false;
      if (filters.status === "paid" && trip.supplierBalance > 0) return false;
      if (search && ![trip.driverName, trip.truckNumber, trip.containerNumber, trip.esrNumber, trip.naqalPermitNumber, trip.loadingNote, trip.loadingPoint, trip.offloadingPoint, trip.paidTo].some((value) => String(value ?? "").toLowerCase().includes(search))) return false;
      return true;
    });
  }, [filters, today, trips, view]);

  async function saveProfile(name: string) {
    if (!name) throw new Error("Enter a profile name.");
    const editingProfile = profileToEdit;
    const url = editingProfile ? `/api/profiles/${editingProfile.id}` : "/api/profiles";
    const saved = await requestJSON<{ id: string }>(url, { method: editingProfile ? "PATCH" : "POST", body: JSON.stringify({ name }) });
    await loadProfiles();
    if (!editingProfile) {
      setProfileId(saved.id);
      setView("overview");
    }
    toast.success(editingProfile ? "Company renamed." : "Company created.");
  }

  function openCreateProfile() {
    setProfileToEdit(null);
    setProfileDialogOpen(true);
  }

  function openEditProfile(profile: ProfileSummary) {
    setProfileToEdit(profile);
    setProfileDialogOpen(true);
  }

  async function deleteProfile(profile: ProfileSummary) {
    if (!window.confirm(`Delete ${profile.name} and all ${profile.tripCount} associated trips? This cannot be undone.`)) return;
    try {
      await requestJSON(`/api/profiles/${profile.id}`, { method: "DELETE" });
      if (profile.id === profileId) {
        setProfileId("");
        setTrips([]);
        setView("profiles");
      }
      toast.success(`${profile.name} profile deleted.`);
      await loadProfiles();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete the profile.");
    }
  }

  async function addTrip(draft: TripDraft, confirmOverpayment: boolean) {
    if (!profileId) throw new Error("Create or select a profile first.");
    await requestJSON(`/api/profiles/${profileId}/trips`, {
      method: "POST",
      body: JSON.stringify({ ...draft, confirmOverpayment }),
    });
    toast.success("Trip saved.");
    await Promise.all([loadTrips(profileId), loadProfiles()]);
  }

  async function updateTrip(tripId: string, key: EditableKey, rawValue: string) {
    await saveTripChanges(tripId, { [key]: rawValue });
  }

  async function saveTripChanges(tripId: string, rawChanges: TripEdits): Promise<boolean> {
    const trip = trips.find((item) => item.id === tripId);
    if (!trip) return false;
    const numericKeys: EditableKey[] = ["supplierRate", "paidAdvance", "naqalPermitCharges", "waitingCharges", "gatePassCharges", "washingCharges", "inspectionCharges"];
    const changes: Record<string, unknown> = {};
    for (const [field, rawValue] of Object.entries(rawChanges) as Array<[EditableKey, string]>) {
      if (numericKeys.includes(field)) {
        const amount = Number(rawValue);
        if (!Number.isFinite(amount) || amount < 0) {
          toast.error("Enter a valid non-negative amount.");
          return false;
        }
        changes[field] = amount;
      } else {
        changes[field] = (field === "paidDate" || field === "offloadingDate") && rawValue === ""
          ? null
          : rawValue;
      }
    }
    const rate = rawChanges.supplierRate !== undefined ? Number(rawChanges.supplierRate) : trip.supplierRate;
    const advance = rawChanges.paidAdvance !== undefined ? Number(rawChanges.paidAdvance) : trip.paidAdvance;
    const paymentChanged = rawChanges.supplierRate !== undefined || rawChanges.paidAdvance !== undefined;
    const confirmOverpayment = paymentChanged && advance > rate;
    if (confirmOverpayment && !window.confirm("The advance is higher than the supplier rate. Save this change anyway?")) return false;
    try {
      await requestJSON(`/api/profiles/${profileId}/trips/${tripId}`, {
        method: "PATCH",
        body: JSON.stringify({ ...changes, ...(confirmOverpayment ? { confirmOverpayment: true } : {}) }),
      });
      toast.success("Trip updated.");
      await Promise.all([loadTrips(profileId), loadProfiles()]);
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update this trip.");
      return false;
    }
  }

  async function deleteTrip(trip: Trip) {
    if (!window.confirm(`Delete trip #${String(trip.tripNumber).padStart(3, "0")} for ${trip.driverName}?`)) return;
    try {
      await requestJSON(`/api/profiles/${profileId}/trips/${trip.id}`, { method: "DELETE" });
      toast.success("Trip deleted.");
      await Promise.all([loadTrips(profileId), loadProfiles()]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete this trip.");
    }
  }

  async function markPaid(trip: Trip) {
    if (!window.confirm(`Mark the remaining ${currency(trip.supplierBalance)} as paid?`)) return;
    try {
      await requestJSON(`/api/profiles/${profileId}/trips/${trip.id}`, {
        method: "PATCH",
        body: JSON.stringify({ paidAdvance: trip.supplierRate, paidDate: localDate() }),
      });
      toast.success("Balance marked as paid.");
      await Promise.all([loadTrips(profileId), loadProfiles()]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update payment.");
    }
  }

  async function downloadFile(url: string, fallbackName: string, successMessage: string) {
    try {
      const response = await fetch(url);
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error ?? `Download failed (${response.status}).`);
      }
      const blob = await response.blob();
      const disposition = response.headers.get("Content-Disposition") ?? "";
      const filename = disposition.match(/filename="([^"]+)"/)?.[1] ?? fallbackName;
      const link = document.createElement("a");
      const href = URL.createObjectURL(blob);
      link.href = href;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(href);
      toast.success(successMessage);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not download the file.");
    }
  }

  function exportProfile(filtered: boolean) {
    if (!profileId) return;
    const params = new URLSearchParams({ profileId });
    if (filtered) {
      if (view === "today") {
        params.set("from", localDate());
        params.set("to", localDate());
      } else {
        if (filters.from) params.set("from", filters.from);
        if (filters.to) params.set("to", filters.to);
      }
      if (filters.point) params.set("point", filters.point);
      if (filters.status !== "all") params.set("status", filters.status);
      if (filters.search) params.set("search", filters.search);
    }
    void downloadFile(`/api/export?${params}`, `${activeProfile?.name ?? "trips"}.xlsx`, "Excel export downloaded.");
  }

  async function importWorkbook(file: File, confirmOverpayment = false) {
    if (!profileId) return;
    const form = new FormData();
    form.append("file", file);
    form.append("profileId", profileId);
    form.append("confirmOverpayment", String(confirmOverpayment));
    setImportBusy(true);
    try {
      const response = await fetch("/api/import", { method: "POST", body: form });
      let result: { error?: string; imported?: number; requiresOverpaymentConfirmation?: boolean };
      try {
        result = await response.json();
      } catch {
        throw new Error(`Import failed (${response.status}); the server returned an invalid response.`);
      }
      if (response.status === 409 && result.requiresOverpaymentConfirmation && !confirmOverpayment) {
        if (window.confirm(`${result.error} Continue importing this workbook?`)) {
          await importWorkbook(file, true);
        }
        return;
      }
      if (!response.ok) throw new Error(result.error ?? "Import failed.");
      toast.success(`${result.imported} ${result.imported === 1 ? "trip" : "trips"} imported.`);
      setImportOpen(false);
      if (importInput.current) importInput.current.value = "";
      await Promise.all([loadTrips(profileId), loadProfiles()]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not import this workbook.");
    } finally {
      setImportBusy(false);
    }
  }

  async function restoreBackup(file: File) {
    if (!window.confirm("Restore this backup? All current profiles and trips will be replaced.")) {
      if (restoreInput.current) restoreInput.current.value = "";
      return;
    }
    try {
      const backup = JSON.parse(await file.text());
      const result = await requestJSON<{ restoredProfiles: number }>("/api/backup", {
        method: "POST",
        body: JSON.stringify({ confirmReplace: true, backup }),
      });
      toast.success(`Restored ${result.restoredProfiles} profiles.`);
      setProfileId("");
      setView("profiles");
      await loadProfiles();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not restore this backup.");
    } finally {
      if (restoreInput.current) restoreInput.current.value = "";
    }
  }

  const todayCount = today ? trips.filter((trip) => trip.loadingDate === today).length : 0;
  const nav = (
    <>
      <div className="brand">
        <div className="brand-mark"><Truck size={20} /></div>
        <div><div className="brand-name">TransFlow</div><div className="brand-caption">Transporter ledger</div></div>
      </div>
      <div className="side-label">Workspace</div>
      <div className="nav-list">
        <button className={`nav-link ${view === "profiles" ? "active" : ""}`} onClick={() => { setView("profiles"); setMobileNavOpen(false); }} type="button"><LayoutDashboard size={16} />Company profiles</button>
        <button className={`nav-link ${view === "overview" ? "active" : ""}`} disabled={!activeProfile} onClick={() => { setView("overview"); setMobileNavOpen(false); }} type="button"><BarChart3 size={16} />Overview</button>
        <button className={`nav-link ${view === "trips" ? "active" : ""}`} disabled={!activeProfile} onClick={() => { setView("trips"); setMobileNavOpen(false); }} type="button"><Truck size={16} />All trips</button>
        <button className={`nav-link ${view === "today" ? "active" : ""}`} disabled={!activeProfile} onClick={() => { setView("today"); setMobileNavOpen(false); }} type="button"><CalendarDays size={16} />Today <span className="nav-count">{todayCount}</span></button>
      </div>
      <div className="profile-nav-heading"><span className="side-label">Companies</span><button aria-label="Add company" className="icon-button" onClick={openCreateProfile} type="button"><Plus size={15} /></button></div>
      <div className="profile-nav">
        {profiles.map((profile) => (
          <button className={`profile-item ${profile.id === profileId ? "selected" : ""}`} key={profile.id} onClick={() => { setProfileId(profile.id); setView("overview"); setFilters(initialFilters); setMobileNavOpen(false); }} type="button">
            <span className="profile-dot">{profile.name.slice(0, 2).toUpperCase()}</span><span className="profile-name">{profile.name}</span><span className="profile-count">{profile.tripCount}</span>
          </button>
        ))}
        {!profiles.length && !profileLoading && <div className="side-empty">No companies yet</div>}
      </div>
      <div className="sidebar-spacer" />
      <div className="sidebar-bottom">
        <button className="nav-link" onClick={toggleTheme} type="button">{darkMode ? <Sun size={16} /> : <Moon size={16} />}{darkMode ? "Light theme" : "Dark theme"}</button>
        <button className="nav-link" onClick={() => void downloadFile("/api/backup", "transflow-backup.json", "Backup downloaded.")} type="button"><ArrowDownToLine size={16} />Download backup</button>
        <button className="nav-link" onClick={() => restoreInput.current?.click()} type="button"><Upload size={16} />Restore backup</button>
      </div>
    </>
  );

  return (
    <div className="app-shell">
      {mobileNavOpen && <button aria-label="Close menu" className="mobile-overlay" onClick={() => setMobileNavOpen(false)} type="button" />}
      <aside className={`sidebar ${mobileNavOpen ? "mobile-open" : ""}`}>{nav}</aside>
      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button aria-label="Open menu" className="icon-button mobile-menu" onClick={() => setMobileNavOpen(true)} type="button"><Menu size={19} /></button>
            <div className="breadcrumb"><button className="breadcrumb-link" onClick={() => setView("profiles")} type="button">Company profiles</button>{activeProfile && <><span>/</span><strong>{activeProfile.name}</strong></>}</div>
          </div>
          <div className="topbar-actions">
            {activeProfile && (view === "trips" || view === "today") && (
              <label className="search-wrap"><Search size={15} /><input className="search-input" onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))} placeholder="Search driver, truck, DO…" value={filters.search} /></label>
            )}
            {activeProfile && <Button onClick={() => setTripDialogOpen(true)}><Plus size={15} />Add trip</Button>}
          </div>
        </header>
        <div className="page-content">
          {view === "profiles" ? (
            <ProfilesHome
              loading={profileLoading}
              onCreate={openCreateProfile}
              onDelete={(profile) => void deleteProfile(profile)}
              onEdit={openEditProfile}
              onExportAll={() => void downloadFile("/api/export?all=1", "transflow-all-profiles.xlsx", "All profiles exported.")}
              onSelect={(profile) => { setProfileId(profile.id); setView("overview"); }}
              profiles={profiles}
            />
          ) : !activeProfile ? (
            <div className="card"><EmptyState title="Select a transporter profile" copy="Choose one from the sidebar or create a new profile to get started." icon={<Truck size={22} />} /></div>
          ) : view === "overview" ? (
            tripsLoading ? <LoadingState label="Loading dashboard…" /> : (
              <Dashboard onShowTrips={() => { setView("trips"); setFilters(initialFilters); }} onUpdated={updateTrip} profile={activeProfile} today={today} trips={trips} />
            )
          ) : (
            <>
              <header className="page-header">
                <div>
                  <div className="eyebrow">{view === "today" ? today ? new Date(`${today}T12:00:00`).toLocaleDateString("en-AE", { weekday: "long", day: "numeric", month: "long" }) : "Today" : `${trips.length} total trips`}</div>
                  <h1 className="page-title">{view === "today" ? "Today’s trips" : `${activeProfile.name} trips`}</h1>
                  <p className="page-subtitle">{view === "today" ? "Quickly review today’s loads and settle outstanding balances." : "Search, filter, edit, and export your transporter ledger."}</p>
                </div>
                <div className="page-actions">
                  <Button onClick={() => setImportOpen(true)} variant="secondary"><Upload size={14} />Import Excel</Button>
                  <Button onClick={() => exportProfile(true)} variant="secondary"><FileSpreadsheet size={14} />Export</Button>
                  <Button onClick={() => exportProfile(false)} variant="ghost">All trips</Button>
                </div>
              </header>
              <div className="toolbar">
                {view === "trips" && <label className="search-wrap filter-search"><Search size={15} /><input className="search-input" onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))} placeholder="Search driver, truck, DO…" value={filters.search} /></label>}
                <select aria-label="Filter by loading point" className="filter-select" onChange={(event) => setFilters((current) => ({ ...current, point: event.target.value }))} value={filters.point}>
                  <option value="">All loading points</option>
                  {[...new Set(trips.map((trip) => trip.loadingPoint))].sort().map((point) => <option key={point} value={point}>{point}</option>)}
                </select>
                {view === "trips" && <>
                  <input aria-label="Start date" className="filter-date" onChange={(event) => setFilters((current) => ({ ...current, from: event.target.value }))} type="date" value={filters.from} />
                  <input aria-label="End date" className="filter-date" onChange={(event) => setFilters((current) => ({ ...current, to: event.target.value }))} type="date" value={filters.to} />
                </>}
                <select aria-label="Filter by payment status" className="filter-select" onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value as TripFilters["status"] }))} value={filters.status}>
                  <option value="all">All payments</option><option value="unpaid">Balance due</option><option value="paid">Cleared</option>
                </select>
                {(filters.point || filters.from || filters.to || filters.status !== "all" || filters.search) && (
                  <Button onClick={() => setFilters(initialFilters)} size="small" variant="ghost"><X size={13} />Clear</Button>
                )}
              </div>
              {view === "today" && trips.length === 0 && !tripsLoading ? (
                <div className="card"><EmptyState title="No trips recorded today" copy="When you add a trip for today, it will appear here for quick payment updates." /></div>
              ) : (
                <TripsTable loading={tripsLoading || tripsProfileId !== profileId} onDeleted={(trip) => void deleteTrip(trip)} onPaid={(trip) => void markPaid(trip)} onSaveChanges={saveTripChanges} profileId={profileId} profileName={activeProfile.name} trips={filteredTrips} />
              )}
            </>
          )}
        </div>
      </main>
      <TripDialog key={`trip-${profileId}-${tripDialogOpen}`} onOpenChange={setTripDialogOpen} onSave={addTrip} open={tripDialogOpen} profileName={activeProfile?.name ?? "your profile"} trips={trips} />
      <ProfileFormDialog key={`profile-${profileToEdit?.id ?? "new"}-${profileDialogOpen}`} onOpenChange={setProfileDialogOpen} onSave={saveProfile} open={profileDialogOpen} profile={profileToEdit} />
      <Dialog
        description={`Load an Excel workbook in the existing trip-column format into ${activeProfile?.name ?? "this profile"}.`}
        onOpenChange={setImportOpen}
        open={importOpen}
        title="Import trips from Excel"
      >
        <div className="import-drop">
          <span className="import-icon"><FileSpreadsheet size={22} /></span>
          <strong>Choose an .xlsx workbook</strong>
          <span>Your first worksheet should use the existing trip column names.</span>
          <input accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden-input" onChange={(event) => { const file = event.target.files?.[0]; if (file) void importWorkbook(file); }} ref={importInput} type="file" />
          <Button disabled={importBusy} onClick={() => importInput.current?.click()} variant="secondary"><Upload size={14} />{importBusy ? "Importing…" : "Select workbook"}</Button>
        </div>
        <p className="form-footnote">Rows with a trip number already in use are assigned the next available ID. Existing trips are not overwritten.</p>
      </Dialog>
      <input accept="application/json,.json" className="hidden-input" onChange={(event) => { const file = event.target.files?.[0]; if (file) void restoreBackup(file); }} ref={restoreInput} type="file" />
      <Toaster closeButton position="bottom-right" richColors />
    </div>
  );
}

export default function AppPage() {
  return <TransflowApp />;
}
