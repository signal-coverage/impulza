export interface PaymentPreference {
  preferenceId: string;
  url: string;
}

export interface Payment {
  status: string;
  amount: number;
  currency: string;
  /** The order the preference was created for. */
  orderId: string | null;
}

export interface Payments {
  createPreference(order: {
    id: string;
    amountArs: number;
    title: string;
  }): Promise<PaymentPreference>;
  /** Null when the payment does not exist. */
  getPayment(id: string): Promise<Payment | null>;
}
