import mongoose from "mongoose";
import SSLCommerzPayment from "sslcommerz-lts";
import { env } from "../../config/env.js";
import { AppError } from "../../utils/http.js";
import { CartModel } from "../cart/cart.model.js";
import { OrderModel } from "../orders/order.model.js";
import { ProductModel } from "../products/product.model.js";
import { TransactionModel } from "./transaction.model.js";
import { UserModel } from "../users/user.model.js";

const toObjectId = (id: string, label = "ID") => {
  if (!mongoose.Types.ObjectId.isValid(id)) throw new AppError(400, `Invalid ${label}`);
  return new mongoose.Types.ObjectId(id);
};

const getSSLCommerzClient = () => {
  if (!env.SSLCOMMERZ_STORE_ID || !env.SSLCOMMERZ_STORE_PASSWORD) {
    throw new AppError(500, "SSLCommerz is not configured on the server");
  }
  return new SSLCommerzPayment(
    env.SSLCOMMERZ_STORE_ID,
    env.SSLCOMMERZ_STORE_PASSWORD,
    env.sslCommerzIsLive
  );
};

const restoreStockForOrder = async (order: any) => {
  for (const item of order.items) {
    await ProductModel.findByIdAndUpdate(item.productId, { $inc: { stock: item.quantity } });
  }
};

const clearCustomerCart = async (customerId: string) => {
  await CartModel.findOneAndUpdate(
    { customerId: toObjectId(customerId, "customer ID") },
    { $set: { items: [], subtotal: 0, totalItems: 0 } }
  );
};

export const initiateSSLCommerzPayment = async (orderId: string, customerId: string) => {
  const order = await OrderModel.findById(toObjectId(orderId, "order ID"));
  if (!order) throw new AppError(404, "Order not found");
  if (order.customerId.toString() !== customerId) {
    throw new AppError(403, "You can only pay for your own order");
  }
  if (order.paymentMethod !== "sslcommerz") {
    throw new AppError(400, "This order is not configured for SSLCommerz payment");
  }
  if (order.paymentStatus === "paid") {
    throw new AppError(400, "This order is already paid");
  }
  if (order.orderStatus === "cancelled") {
    throw new AppError(400, "Cannot pay for a cancelled order");
  }

  const transaction = order.transactionId
    ? await TransactionModel.findById(order.transactionId)
    : await TransactionModel.findOne({ orderId: order._id, paymentMethod: "sslcommerz" });

  if (!transaction) throw new AppError(404, "Transaction not found for this order");
  if (transaction.status === "success") {
    throw new AppError(400, "Transaction is already completed");
  }

  const customer = await UserModel.findById(order.customerId).lean();

  const tranId = transaction.tranId;
  const successUrl = env.SSLCOMMERZ_SUCCESS_URL || `${env.BETTER_AUTH_URL}/api/payments/success`;
  const failUrl = env.SSLCOMMERZ_FAIL_URL || `${env.BETTER_AUTH_URL}/api/payments/fail`;
  const cancelUrl = env.SSLCOMMERZ_CANCEL_URL || `${env.BETTER_AUTH_URL}/api/payments/cancel`;
  const ipnUrl = env.SSLCOMMERZ_IPN_URL || `${env.BETTER_AUTH_URL}/api/payments/ipn`;

  const data = {
    total_amount: order.totalAmount,
    currency: "BDT",
    tran_id: tranId,
    success_url: successUrl,
    fail_url: failUrl,
    cancel_url: cancelUrl,
    ipn_url: ipnUrl,
    shipping_method: "Home Delivery",
    product_name: `GreenBasket Order ${order.orderNumber}`,
    product_category: "Grocery",
    product_profile: "general",
    cus_name: order.deliveryName || (customer as any)?.name || "Customer",
    cus_email: (customer as any)?.email || "customer@example.com",
    cus_add1: order.deliveryAddress,
    cus_add2: "",
    cus_city: "Dhaka",
    cus_state: "Dhaka",
    cus_postcode: "1000",
    cus_country: "Bangladesh",
    cus_phone: order.contactNumber,
    cus_fax: "",
    ship_name: order.deliveryName,
    ship_add1: order.deliveryAddress,
    ship_add2: "",
    ship_city: "Dhaka",
    ship_state: "Dhaka",
    ship_postcode: "1000",
    ship_country: "Bangladesh",
  };

  const sslcz = getSSLCommerzClient();
  const apiResponse = await sslcz.init(data);

  if (!apiResponse?.GatewayPageURL) {
    throw new AppError(502, "Failed to initialize SSLCommerz payment session");
  }

  transaction.status = "pending";
  transaction.gatewaySessionKey = apiResponse.sessionkey || null;
  transaction.gatewayResponse = apiResponse as Record<string, unknown>;
  await transaction.save();

  order.paymentStatus = "pending";
  await order.save();

  return {
    gatewayUrl: apiResponse.GatewayPageURL,
    tranId,
    orderId: order._id.toString(),
    amount: order.totalAmount,
  };
};

const validateWithGateway = async (valId: string) => {
  const sslcz = getSSLCommerzClient();
  // sslcommerz-lts: sslcz.validate({ val_id })
  return sslcz.validate({ val_id: valId });
};

const queryTransactionByTranId = async (tranId: string) => {
  const sslcz = getSSLCommerzClient();
  // sslcommerz-lts: sslcz.transactionQueryByTransactionId({ tran_id })
  return sslcz.transactionQueryByTransactionId({ tran_id: tranId });
};

const normalizeGatewayStatus = (status: unknown) => String(status || "").trim().toUpperCase();

const isGatewaySuccessStatus = (status: string) => status === "VALID" || status === "VALIDATED";
const isGatewayFailedStatus = (status: string) => status === "FAILED";
const isGatewayCancelledStatus = (status: string) => status === "CANCELLED" || status === "EXPIRED";

const extractGatewayRecord = (response: any): any => {
  if (!response) return null;
  if (Array.isArray(response?.element) && response.element.length > 0) return response.element[0];
  if (Array.isArray(response?.data) && response.data.length > 0) return response.data[0];
  if (response?.element && typeof response.element === "object") return response.element;
  return response;
};

const verifyGatewayTransaction = async (args: { tranId: string; valId?: string; expectedAmount: number }) => {
  const { tranId, valId, expectedAmount } = args;

  // Prefer validation API when val_id is present (authoritative for completed card/mobile payments).
  if (valId) {
    const validation = await validateWithGateway(valId);
    const record = extractGatewayRecord(validation);
    const status = normalizeGatewayStatus(record?.status);
    const recordTranId = String(record?.tran_id || "").trim();
    const recordValId = String(record?.val_id || "").trim();
    const amount = Number(record?.amount);
    const currency = normalizeGatewayStatus(record?.currency || "BDT");

    if (recordTranId && recordTranId !== tranId) {
      throw new AppError(400, "Gateway verification tran_id mismatch");
    }
    if (recordValId && recordValId !== valId) {
      // Some responses omit val_id; only reject when explicitly mismatched.
      throw new AppError(400, "Gateway verification val_id mismatch");
    }
    if (Number.isFinite(amount) && Math.abs(amount - expectedAmount) > 0.01) {
      throw new AppError(400, "Gateway verification amount mismatch");
    }
    if (currency && currency !== "BDT") {
      throw new AppError(400, "Gateway verification currency mismatch");
    }
    return { status, record, source: "validation" as const };
  }

  // Fallback: transaction query by tran_id (server-to-server with store credentials).
  const query = await queryTransactionByTranId(tranId);
  const record = extractGatewayRecord(query);
  const status = normalizeGatewayStatus(record?.status);
  const recordTranId = String(record?.tran_id || "").trim();
  const amount = Number(record?.amount);
  const currency = normalizeGatewayStatus(record?.currency || "BDT");

  // If SSLCommerz cannot confirm this tran_id, do not trust the public callback.
  if (!record || (recordTranId && recordTranId !== tranId)) {
    throw new AppError(409, "Unable to verify transaction with SSLCommerz");
  }
  if (recordTranId && recordTranId !== tranId) {
    throw new AppError(400, "Gateway verification tran_id mismatch");
  }
  if (Number.isFinite(amount) && Math.abs(amount - expectedAmount) > 0.01) {
    throw new AppError(400, "Gateway verification amount mismatch");
  }
  if (currency && currency !== "BDT") {
    throw new AppError(400, "Gateway verification currency mismatch");
  }

  return { status, record, source: "transaction_query" as const };
};

export const handleSSLCommerzSuccess = async (payload: any) => {
  const tranId = String(payload?.tran_id || "").trim();
  const valId = String(payload?.val_id || "").trim();

  if (!tranId) throw new AppError(400, "Missing tran_id in payment callback");
  if (!valId) throw new AppError(400, "Missing val_id in payment callback");

  const transaction = await TransactionModel.findOne({ tranId });
  if (!transaction) throw new AppError(404, "Transaction not found");
  if (transaction.paymentMethod !== "sslcommerz") {
    throw new AppError(400, "Transaction is not an SSLCommerz payment");
  }

  const order = await OrderModel.findById(transaction.orderId);
  if (!order) throw new AppError(404, "Order not found for transaction");

  // Idempotency: if already successful, return current state
  if (transaction.status === "success" && order.paymentStatus === "paid") {
    return { order: order.toObject(), transaction: transaction.toObject(), alreadyProcessed: true };
  }

  // Do not revive an order that was already cancelled/failed (stock may have been restored).
  if (order.orderStatus === "cancelled" || transaction.status === "failed" || transaction.status === "cancelled") {
    throw new AppError(409, "Payment cannot be marked successful because the order/transaction is already cancelled");
  }

  // Verify with SSLCommerz server before mutating state.
  const verification = await verifyGatewayTransaction({ tranId, valId, expectedAmount: transaction.amount });
  const status = verification.status;
  if (!isGatewaySuccessStatus(status)) {
    throw new AppError(400, `Payment validation failed with status: ${status || "UNKNOWN"}`);
  }
  const validation = verification.record;

  // Re-read for idempotency in case of duplicate/concurrent callbacks.
  const freshTransaction = await TransactionModel.findById(transaction._id);
  const freshOrder = await OrderModel.findById(order._id);
  if (!freshTransaction || !freshOrder) throw new AppError(404, "Order/transaction not found during verification");
  if (freshTransaction.status === "success" && freshOrder.paymentStatus === "paid") {
    return { order: freshOrder.toObject(), transaction: freshTransaction.toObject(), alreadyProcessed: true };
  }
  if (freshOrder.orderStatus === "cancelled" || freshTransaction.status === "failed" || freshTransaction.status === "cancelled") {
    throw new AppError(409, "Payment cannot be marked successful because the order/transaction is already cancelled");
  }

  freshTransaction.status = "success";
  freshTransaction.valId = valId;
  freshTransaction.paidAt = new Date();
  freshTransaction.gatewayResponse = {
    ...(freshTransaction.gatewayResponse || {}),
    callback: payload,
    validation,
  } as any;
  await freshTransaction.save();

  freshOrder.paymentStatus = "paid";
  if (freshOrder.orderStatus === "pending") {
    freshOrder.orderStatus = "confirmed";
  }
  await freshOrder.save();

  // Clear cart only after successful verified payment
  await clearCustomerCart(freshOrder.customerId.toString());

  return { order: freshOrder.toObject(), transaction: freshTransaction.toObject(), alreadyProcessed: false };
};

export const handleSSLCommerzFail = async (payload: any) => {
  const tranId = String(payload?.tran_id || "").trim();
  const valId = String(payload?.val_id || "").trim() || undefined;
  if (!tranId) throw new AppError(400, "Missing tran_id in payment callback");

  const transaction = await TransactionModel.findOne({ tranId });
  if (!transaction) throw new AppError(404, "Transaction not found");
  if (transaction.paymentMethod !== "sslcommerz") {
    throw new AppError(400, "Transaction is not an SSLCommerz payment");
  }
  const order = await OrderModel.findById(transaction.orderId);
  if (!order) throw new AppError(404, "Order not found");

  // Idempotent: never downgrade a successful payment.
  if (transaction.status === "success" || order.paymentStatus === "paid") {
    return { order: order.toObject(), transaction: transaction.toObject(), alreadyProcessed: true };
  }
  // Idempotent duplicate callback.
  if (transaction.status === "failed" && order.orderStatus === "cancelled") {
    return { order: order.toObject(), transaction: transaction.toObject(), alreadyProcessed: true };
  }

  // Never trust a public fail callback by tran_id alone. Verify server-side with SSLCommerz.
  let verification: { status: string; record: any; source: "validation" | "transaction_query" } | null = null;
  try {
    verification = await verifyGatewayTransaction({ tranId, valId, expectedAmount: transaction.amount });
  } catch (error) {
    console.error("[payments] fail callback verification unavailable", { tranId, message: (error as any)?.message });
    return { order: order.toObject(), transaction: transaction.toObject(), alreadyProcessed: false, ignored: true, reason: "verification_unavailable" };
  }

  if (isGatewaySuccessStatus(verification.status)) {
    // Do not cancel a transaction that gateway reports as successful/validated.
    return { order: order.toObject(), transaction: transaction.toObject(), alreadyProcessed: false, ignored: true, reason: "gateway_reports_success" };
  }
  if (!isGatewayFailedStatus(verification.status) && !isGatewayCancelledStatus(verification.status)) {
    // Unknown/unverified state (e.g. INITIATED/PENDING) — do not mutate.
    return { order: order.toObject(), transaction: transaction.toObject(), alreadyProcessed: false, ignored: true, reason: "unconfirmed_gateway_status" };
  }

  // Conditional/idempotent update: only mark failed/cancelled if not already successful/paid.
  const now = new Date();
  const txUpdate = await TransactionModel.updateOne(
    { _id: transaction._id, status: { $nin: ["success"] } },
    {
      $set: {
        status: "failed",
        gatewayResponse: { ...(transaction.gatewayResponse || {}), failCallback: payload, verification: verification.record, verifiedBy: verification.source, verifiedAt: now } as any,
      },
    }
  );

  // Restore stock only when we actually transition the order out of a non-cancelled state.
  const orderUpdate = await OrderModel.updateOne(
    { _id: order._id, orderStatus: { $ne: "cancelled" }, paymentStatus: { $ne: "paid" } },
    {
      $set: {
        paymentStatus: "failed",
        orderStatus: "cancelled",
        cancelReason: order.cancelReason || "Payment failed",
      },
    }
  );

  if (orderUpdate.modifiedCount > 0) {
    await restoreStockForOrder(order);
  }

  const freshOrder = await OrderModel.findById(order._id);
  const freshTx = await TransactionModel.findById(transaction._id);
  return { order: (freshOrder || order).toObject(), transaction: (freshTx || transaction).toObject(), alreadyProcessed: txUpdate.modifiedCount === 0 && orderUpdate.modifiedCount === 0 };
};

export const handleSSLCommerzCancel = async (payload: any) => {
  const tranId = String(payload?.tran_id || "").trim();
  const valId = String(payload?.val_id || "").trim() || undefined;
  if (!tranId) throw new AppError(400, "Missing tran_id in payment callback");

  const transaction = await TransactionModel.findOne({ tranId });
  if (!transaction) throw new AppError(404, "Transaction not found");
  if (transaction.paymentMethod !== "sslcommerz") {
    throw new AppError(400, "Transaction is not an SSLCommerz payment");
  }
  const order = await OrderModel.findById(transaction.orderId);
  if (!order) throw new AppError(404, "Order not found");

  // Idempotent: never downgrade a successful payment.
  if (transaction.status === "success" || order.paymentStatus === "paid") {
    return { order: order.toObject(), transaction: transaction.toObject(), alreadyProcessed: true };
  }
  // Idempotent duplicate callback.
  if (transaction.status === "cancelled" && order.orderStatus === "cancelled") {
    return { order: order.toObject(), transaction: transaction.toObject(), alreadyProcessed: true };
  }

  // Never trust a public cancel callback by tran_id alone. Verify server-side with SSLCommerz.
  let verification: { status: string; record: any; source: "validation" | "transaction_query" } | null = null;
  try {
    verification = await verifyGatewayTransaction({ tranId, valId, expectedAmount: transaction.amount });
  } catch (error) {
    console.error("[payments] cancel callback verification unavailable", { tranId, message: (error as any)?.message });
    return { order: order.toObject(), transaction: transaction.toObject(), alreadyProcessed: false, ignored: true, reason: "verification_unavailable" };
  }

  if (isGatewaySuccessStatus(verification.status)) {
    // Do not cancel a transaction that gateway reports as successful/validated.
    return { order: order.toObject(), transaction: transaction.toObject(), alreadyProcessed: false, ignored: true, reason: "gateway_reports_success" };
  }
  if (!isGatewayCancelledStatus(verification.status) && !isGatewayFailedStatus(verification.status)) {
    // Unknown/unverified state (e.g. INITIATED/PENDING) — do not mutate.
    return { order: order.toObject(), transaction: transaction.toObject(), alreadyProcessed: false, ignored: true, reason: "unconfirmed_gateway_status" };
  }

  // Conditional/idempotent update: only mark cancelled if not already successful/paid.
  const now = new Date();
  const txUpdate = await TransactionModel.updateOne(
    { _id: transaction._id, status: { $nin: ["success"] } },
    {
      $set: {
        status: "cancelled",
        gatewayResponse: { ...(transaction.gatewayResponse || {}), cancelCallback: payload, verification: verification.record, verifiedBy: verification.source, verifiedAt: now } as any,
      },
    }
  );

  // Restore stock only when we actually transition the order out of a non-cancelled state.
  const orderUpdate = await OrderModel.updateOne(
    { _id: order._id, orderStatus: { $ne: "cancelled" }, paymentStatus: { $ne: "paid" } },
    {
      $set: {
        paymentStatus: "cancelled",
        orderStatus: "cancelled",
        cancelReason: order.cancelReason || "Payment cancelled by customer",
      },
    }
  );

  if (orderUpdate.modifiedCount > 0) {
    await restoreStockForOrder(order);
  }

  const freshOrder = await OrderModel.findById(order._id);
  const freshTx = await TransactionModel.findById(transaction._id);
  return { order: (freshOrder || order).toObject(), transaction: (freshTx || transaction).toObject(), alreadyProcessed: txUpdate.modifiedCount === 0 && orderUpdate.modifiedCount === 0 };
};

export const handleSSLCommerzIPN = async (payload: any) => {
  // IPN is server-to-server. Always verify via SSLCommerz APIs before mutating.
  const tranId = String(payload?.tran_id || "").trim();
  const valId = String(payload?.val_id || "").trim();
  if (!tranId) throw new AppError(400, "Missing tran_id in IPN payload");

  const transaction = await TransactionModel.findOne({ tranId });
  if (!transaction) throw new AppError(404, "Transaction not found");
  if (transaction.status === "success") {
    return { message: "Already processed", tranId };
  }

  const status = String(payload?.status || "").toUpperCase();
  if (status === "FAILED") return handleSSLCommerzFail({ ...payload, tran_id: tranId, val_id: valId || undefined });
  if (status === "CANCELLED" || status === "EXPIRED") return handleSSLCommerzCancel({ ...payload, tran_id: tranId, val_id: valId || undefined });

  if (!valId) throw new AppError(400, "Invalid IPN: val_id is required for success validation");
  return handleSSLCommerzSuccess({ ...payload, tran_id: tranId, val_id: valId });
};
