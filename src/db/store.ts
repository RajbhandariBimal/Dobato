import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  adminAnnouncements,
  adminCredentials,
  bookingNegotiations,
  bookings,
  cargoImages,
  cargoReports,
  cargoRequests,
  conversations,
  disputes,
  emergencyAlerts,
  messages,
  notifications,
  otpChallenges,
  payments,
  reviews,
  shipments,
  shipmentUpdates,
  transportCompanies,
  userProfiles,
  users,
  vehicleDocuments,
  vehicleRoutes,
  vehicles,
} from './schema.ts';

export type UserRow = typeof users.$inferSelect;
export type OtpChallengeRow = typeof otpChallenges.$inferSelect;
export type UserProfileRow = typeof userProfiles.$inferSelect;
export type TransportCompanyRow = typeof transportCompanies.$inferSelect;
export type VehicleRow = typeof vehicles.$inferSelect;
export type VehicleDocumentRow = typeof vehicleDocuments.$inferSelect;
export type VehicleRouteRow = typeof vehicleRoutes.$inferSelect;
export type CargoRequestRow = typeof cargoRequests.$inferSelect;
export type CargoImageRow = typeof cargoImages.$inferSelect;
export type BookingRow = typeof bookings.$inferSelect;
export type BookingNegotiationRow = typeof bookingNegotiations.$inferSelect;
export type ShipmentRow = typeof shipments.$inferSelect;
export type ShipmentUpdateRow = typeof shipmentUpdates.$inferSelect;
export type PaymentRow = typeof payments.$inferSelect;
export type ReviewRow = typeof reviews.$inferSelect;
export type NotificationRow = typeof notifications.$inferSelect;
export type EmergencyAlertRow = typeof emergencyAlerts.$inferSelect;
export type DisputeRow = typeof disputes.$inferSelect;
export type ConversationRow = typeof conversations.$inferSelect;
export type MessageRow = typeof messages.$inferSelect;
export type CargoReportRow = typeof cargoReports.$inferSelect;
export type AdminAnnouncementRow = typeof adminAnnouncements.$inferSelect;
export type AdminCredentialRow = typeof adminCredentials.$inferSelect;

export interface StoreTables {
  users: UserRow[];
  otpChallenges: OtpChallengeRow[];
  userProfiles: UserProfileRow[];
  transportCompanies: TransportCompanyRow[];
  vehicles: VehicleRow[];
  vehicleDocuments: VehicleDocumentRow[];
  vehicleRoutes: VehicleRouteRow[];
  cargoRequests: CargoRequestRow[];
  cargoImages: CargoImageRow[];
  bookings: BookingRow[];
  bookingNegotiations: BookingNegotiationRow[];
  shipments: ShipmentRow[];
  shipmentUpdates: ShipmentUpdateRow[];
  payments: PaymentRow[];
  reviews: ReviewRow[];
  notifications: NotificationRow[];
  emergencyAlerts: EmergencyAlertRow[];
  disputes: DisputeRow[];
  conversations: ConversationRow[];
  messages: MessageRow[];
  cargoReports: CargoReportRow[];
  adminAnnouncements: AdminAnnouncementRow[];
  adminCredentials: AdminCredentialRow[];
}

export type TableName = keyof StoreTables;

const DATE_KEYS = new Set([
  'createdAt',
  'updatedAt',
  'verifiedAt',
  'deliveredAt',
  'confirmedByCustomerAt',
  'resolvedAt',
  'lastMessageAt',
  'readAt',
  'expiresAt',
  'consumedAt',
  'hygieneVerifiedAt',
  'pickupOtpVerifiedAt',
  'deliveryOtpVerifiedAt',
  'lastPingAt',
  'nextPingAt',
]);

const STORE_FILE = path.join(os.tmpdir(), 'dobato-store-v2.json');

function createEmptyTables(): StoreTables {
  return {
    users: [],
    otpChallenges: [],
    userProfiles: [],
    transportCompanies: [],
    vehicles: [],
    vehicleDocuments: [],
    vehicleRoutes: [],
    cargoRequests: [],
    cargoImages: [],
    bookings: [],
    bookingNegotiations: [],
    shipments: [],
    shipmentUpdates: [],
    payments: [],
    reviews: [],
    notifications: [],
    emergencyAlerts: [],
    disputes: [],
    conversations: [],
    messages: [],
    cargoReports: [],
    adminAnnouncements: [],
    adminCredentials: [],
  };
}

function createEmptyCounters(): Record<TableName, number> {
  return {
    users: 1,
    otpChallenges: 1,
    userProfiles: 1,
    transportCompanies: 1,
    vehicles: 1,
    vehicleDocuments: 1,
    vehicleRoutes: 1,
    cargoRequests: 1,
    cargoImages: 1,
    bookings: 1,
    bookingNegotiations: 1,
    shipments: 1,
    shipmentUpdates: 1,
    payments: 1,
    reviews: 1,
    notifications: 1,
    emergencyAlerts: 1,
    disputes: 1,
    conversations: 1,
    messages: 1,
    cargoReports: 1,
    adminAnnouncements: 1,
    adminCredentials: 1,
  };
}

function reviveDates<T>(obj: T): T {
  if (Array.isArray(obj)) {
    return obj.map((item) => reviveDates(item)) as unknown as T;
  }
  if (obj && typeof obj === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (DATE_KEYS.has(k) && typeof v === 'string') {
        const parsed = new Date(v);
        out[k] = Number.isNaN(parsed.getTime()) ? v : parsed;
      } else {
        out[k] = reviveDates(v);
      }
    }
    return out as T;
  }
  return obj;
}

class LocalStore {
  public tables: StoreTables = createEmptyTables();
  private nextId: Record<TableName, number> = createEmptyCounters();
  private persistTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.loadFromDisk();
  }

  private loadFromDisk() {
    try {
      if (!fs.existsSync(STORE_FILE)) return;
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      if (!raw.trim()) return;
      const parsed = JSON.parse(raw);
      if (parsed?.tables) {
        const empty = createEmptyTables();
        for (const key of Object.keys(empty) as TableName[]) {
          const rows = Array.isArray(parsed.tables[key]) ? reviveDates(parsed.tables[key]) : [];
          (this.tables[key] as unknown[]) = rows;
          const maxExistingId = rows.reduce((max: number, r: any) => Math.max(max, Number(r?.id) || 0), 0);
          const storedNext = Number(parsed?.nextId?.[key]) || 1;
          this.nextId[key] = Math.max(storedNext, maxExistingId + 1);
        }
      }
    } catch (err) {
      console.warn('Could not load local store snapshot; starting fresh:', err);
      this.tables = createEmptyTables();
      this.nextId = createEmptyCounters();
    }
  }

  public scheduleSave() {
    if (this.persistTimer) return;
    this.persistTimer = setTimeout(() => {
      this.persistTimer = null;
      this.saveNow();
    }, 50);
  }

  public saveNow() {
    try {
      const payload = JSON.stringify({
        nextId: this.nextId,
        tables: this.tables,
      });
      const tmp = `${STORE_FILE}.tmp`;
      fs.writeFileSync(tmp, payload, 'utf8');
      fs.renameSync(tmp, STORE_FILE);
    } catch (err) {
      console.warn('Could not persist local store snapshot:', err);
    }
  }

  public allocateId(table: TableName): number {
    const id = this.nextId[table] || 1;
    this.nextId[table] = id + 1;
    return id;
  }

  public insertRow<K extends TableName>(
    table: K,
    row: Omit<StoreTables[K][number], 'id'> & { id?: number }
  ): StoreTables[K][number] {
    const id = row.id ?? this.allocateId(table);
    const created = { ...row, id } as StoreTables[K][number];
    (this.tables[table] as Array<StoreTables[K][number]>).push(created);
    this.scheduleSave();
    return created;
  }

  public insertMany<K extends TableName>(
    table: K,
    rows: Array<Omit<StoreTables[K][number], 'id'> & { id?: number }>
  ): Array<StoreTables[K][number]> {
    const inserted: Array<StoreTables[K][number]> = [];
    for (const row of rows) {
      const id = row.id ?? this.allocateId(table);
      const created = { ...row, id } as StoreTables[K][number];
      (this.tables[table] as Array<StoreTables[K][number]>).push(created);
      inserted.push(created);
    }
    this.scheduleSave();
    return inserted;
  }

  public updateRows<K extends TableName>(
    table: K,
    predicate: (row: StoreTables[K][number]) => boolean,
    patch: Partial<StoreTables[K][number]> | ((row: StoreTables[K][number]) => Partial<StoreTables[K][number]>)
  ): Array<StoreTables[K][number]> {
    const list = this.tables[table] as Array<StoreTables[K][number]>;
    const updated: Array<StoreTables[K][number]> = [];
    for (let i = 0; i < list.length; i++) {
      const cur = list[i];
      if (predicate(cur)) {
        const delta = typeof patch === 'function' ? patch(cur) : patch;
        const next = { ...cur, ...delta };
        list[i] = next;
        updated.push(next);
      }
    }
    if (updated.length > 0) {
      this.scheduleSave();
    }
    return updated;
  }
}

declare global {
  var _dobatoLocalStore: LocalStore | undefined;
}

export function getStore(): LocalStore {
  if (!global._dobatoLocalStore) {
    global._dobatoLocalStore = new LocalStore();
  }
  return global._dobatoLocalStore;
}

export const store = getStore();
