/** Everything a product changes first. Safe to import anywhere: no secrets here. */
export type Limits = { members: number; storageMb: number } & Record<string, number>;
export type Plan = {
  id: string;
  name: string;
  /** Shown to buyers. The amount charged is set in Stripe under the price id. */
  monthly: number;
  currency: string;
  /** Name of the environment variable that holds the Stripe price id. */
  stripePriceEnv?: string;
  limits: Limits;
};

export const product = {
  name: "Dutyback",
  /** Short, lower case. Used for cookies and file names. */
  slug: "dutyback",
  port: 5234,
  trialDays: 14,
  /** What a new workspace gets during its trial, and what a sample workspace gets. */
  trial: { id: "trial", name: "Free trial", monthly: 0, currency: "USD", limits: { members: 3, storageMb: 50, entries: 100 } } as Plan,
  plans: [
    { id: "importer", name: "Importer", monthly: 49, currency: "USD", stripePriceEnv: "STRIPE_PRICE_IMPORTER", limits: { members: 3, storageMb: 500, entries: 1000 } },
    { id: "busy", name: "Busy importer", monthly: 149, currency: "USD", stripePriceEnv: "STRIPE_PRICE_BUSY", limits: { members: 10, storageMb: 2000, entries: 10000 } },
  ] as Plan[],
  uploads: {
    maxMb: 20,
    /** Checked against the bytes of the file, not its name. */
    types: ["text/csv", "text/plain", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/pdf"],
  },
};
