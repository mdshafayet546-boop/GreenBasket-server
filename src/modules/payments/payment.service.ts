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

const validateWithGateway = async (valId: string, tranId: string, amount: number) => {
  const sslcz = getSSLCommerzClient();
  // sslcommerz-lts validate takes (data, callback?) in some versions; but also has validate()
  // Common signature: sslcz.validate({ val_id: valId })
  const validation = await sslcz.validate({ val_id: valId });
  return validation;
};

export const handleSSLCommerzSuccess = async (payload: any) => {
  const tranId = payload?.tran_id;
  const valId = payload?.val_id;

  if (!tranId) throw new AppError(400, "Missing tran_id in payment callback");

  const transaction = await TransactionModel.findOne({ tranId });
  if (!transaction) throw new AppError(404, "Transaction not found");

  const order = await OrderModel.findById(transaction.orderId);
  if (!order) throw new AppError(404, "Order not found for transaction");

  // Idempotency: if already successful, return current state
  if (transaction.status === "success" && order.paymentStatus === "paid") {
    return { order: order.toObject(), transaction: transaction.toObject(), alreadyProcessed: true };
  }

  // Verify with SSLCommerz server
  if (!valId) {
    throw new AppError(400, "Missing val_id in payment callback");
  }

  const validation = await validateWithGateway(valId, tranId, transaction.amount);

  const validStatuses = ["VALID", "VALIDATED"];
  const status = String(validation?.status || "").toUpperCase();
  const validatedTranId = validation?.tran_id;
  const validatedAmount = Number(validation?.amount);
  const currency = String(validation?.currency || "BDT").toUpperCase();

  if (!validStatuses.includes(status)) {
    throw new AppError(400, `Payment validation failed with status: ${status || "UNKNOWN"}`);
  }
  if (validatedTranId !== tranId) {
    throw new AppError(400, "Transaction ID mismatch during validation");
  }
  if (Number.isFinite(validatedAmount) && Math.abs(validatedAmount - transaction.amount) > 0.01) {
    throw new AppError(400, "Payment amount mismatch during validation");
  }
  if (currency !== "BDT") {
    throw new AppError(400, "Payment currency mismatch during validation");
  }

  // Prevent duplicate processing / stale replays
  if (transaction.status === "success") {
    return { order: order.toObject(), transaction: transaction.toObject(), alreadyProcessed: true };
  }

  transaction.status = "success";
  transaction.valId = valId;
  transaction.paidAt = new Date();
  transaction.gatewayResponse = {
    ...(transaction.gatewayResponse || {}),
    callback: payload,
    validation,
  } as any;
  await transaction.save();

  order.paymentStatus = "paid";
  if (order.orderStatus === "pending") {
    order.orderStatus = "confirmed";
  }
  await order.save();

  // Clear cart only after successful verified payment
  await clearCustomerCart(order.customerId.toString());

  return { order: order.toObject(), transaction: transaction.toObject(), alreadyProcessed: false };
};

export const handleSSLCommerzFail = async (payload: any) => {
  const tranId = payload?.tran_id;
  if (!tranId) throw new AppError(400, "Missing tran_id in payment callback");

  const transaction = await TransactionModel.findOne({ tranId });
  if (!transaction) throw new AppError(404, "Transaction not found");
  const order = await OrderModel.findById(transaction.orderId);
  if (!order) throw new AppError(404, "Order not found");

  if (transaction.status === "success") {
    return { order: order.toObject(), transaction: transaction.toObject(), alreadyProcessed: true };
  }

  transaction.status = "failed";
  transaction.gatewayResponse = { ...(transaction.gatewayResponse || {}), failCallback: payload } as any;
  await transaction.save();

  // Restore stock because order was reserved at creation
  if (order.orderStatus !== "cancelled") {
    await restoreStockForOrder(order);
  }

  order.paymentStatus = "failed";
  order.orderStatus = "cancelled";
  order.cancelReason = "Payment failed";
  await order.save();

  return { order: order.toObject(), transaction: transaction.toObject(), alreadyProcessed: false };
};

export const handleSSLCommerzCancel = async (payload: any) => {
  const tranId = payload?.tran_id;
  if (!tranId) throw new AppError(400, "Missing tran_id in payment callback");

  const transaction = await TransactionModel.findOne({ tranId });
  if (!transaction) throw new AppError(404, "Transaction not found");
  const order = await OrderModel.findById(transaction.orderId);
  if (!order) throw new AppError(404, "Order not found");

  if (transaction.status === "success") {
    return { order: order.toObject(), transaction: transaction.toObject(), alreadyProcessed: true };
  }

  transaction.status = "cancelled";
  transaction.gatewayResponse = { ...(transaction.gatewayResponse || {}), cancelCallback: payload } as any;
  await transaction.save();

  if (order.orderStatus !== "cancelled") {
    await restoreStockForOrder(order);
  }

  order.paymentStatus = "cancelled";
  order.orderStatus = "cancelled";
  order.cancelReason = "Payment cancelled by customer";
  await order.save();

  return { order: order.toObject(), transaction: transaction.toObject(), alreadyProcessed: false };
};

export const handleSSLCommerzIPN = async (payload: any) => {
  // IPN is server-to-server. Verify same as success.
  const tranId = payload?.tran_id;
  const valId = payload?.val_id;
  if (!tranId) throw new AppError(400, "Missing tran_id in IPN payload");

  const transaction = await TransactionModel.findOne({ tranId });
  if (!transaction) throw new AppError(404, "Transaction not found");

  if (transaction.status === "success") {
    return { message: "Already processed", tranId };
  }

  // Reuse success flow for verification
  return handleSSLCommerzSuccess(payload);
};
