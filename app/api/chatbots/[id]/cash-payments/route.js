import { paymentHandlers } from '@/lib/payment-handlers';
const handlers = paymentHandlers('cash');
export const POST = handlers.POST;
export const DELETE = handlers.DELETE;
