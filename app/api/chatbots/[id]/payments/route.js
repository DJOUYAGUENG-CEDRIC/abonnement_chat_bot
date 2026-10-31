import { paymentHandlers } from '@/lib/payment-handlers';
const handlers = paymentHandlers('monthly');
export const POST = handlers.POST;
export const DELETE = handlers.DELETE;
