/** Background work. A job may run more than once: handlers are idempotent. */
export interface Jobs {
  inboundMessage(businessId: string, messageId: string): Promise<void>;
  deliverOrder(orderId: string): Promise<void>;
}
