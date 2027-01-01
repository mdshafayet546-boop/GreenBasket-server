import { GoogleGenerativeAI, GoogleGenerativeAIFetchError } from "@google/generative-ai";
import { env } from "../../config/env.js";
import { AppError } from "../../utils/http.js";
import { ProductModel } from "../products/product.model.js";

const GEMINI_TIMEOUT_MS = 30_000;

const getModel = () => {
  if (!env.GEMINI_API_KEY) {
    throw new AppError(503, "AI assistant is not configured. Please set GEMINI_API_KEY on the server.");
  }
  const genAI = new GoogleGenerativeAI(env.GEMINI_API_KEY);
  return genAI.getGenerativeModel(
    { model: env.GEMINI_MODEL },
    { timeout: GEMINI_TIMEOUT_MS }
  );
};

const parseRetryAfterSeconds = (error: unknown): number | undefined => {
  const details = (error as { errorDetails?: Array<Record<string, unknown>> })?.errorDetails;
  if (Array.isArray(details)) {
    for (const detail of details) {
      const retryDelay = detail?.retryDelay;
      if (typeof retryDelay === "string") {
        // Formats like "38s" or "1.5s"
        const match = retryDelay.match(/([\d.]+)\s*s/i);
        if (match) {
          const seconds = Number(match[1]);
          if (Number.isFinite(seconds) && seconds > 0) return Math.ceil(seconds);
        }
      }
      if (typeof retryDelay === "object" && retryDelay !== null) {
        const seconds = (retryDelay as { seconds?: number | string }).seconds;
        const n = typeof seconds === "string" ? Number(seconds) : seconds;
        if (typeof n === "number" && Number.isFinite(n) && n > 0) return Math.ceil(n);
      }
    }
  }

  const message = error instanceof Error ? error.message : String(error ?? "");
  const msgMatch = message.match(/retry in\s+([\d.]+)\s*s/i) || message.match(/retryDelay["']?\s*:\s*["']?([\d.]+)s/i);
  if (msgMatch) {
    const seconds = Number(msgMatch[1]);
    if (Number.isFinite(seconds) && seconds > 0) return Math.ceil(seconds);
  }

  return undefined;
};

const getProviderErrorMessage = (status?: number) => {
  if (status === 429) {
    return "The AI provider (Gemini) quota/rate limit was reached. Please wait and try again.";
  }
  if (status === 503) {
    return "The AI provider (Gemini) is temporarily overloaded. Please try again shortly.";
  }
  return "AI assistant is currently unavailable. Please try again later.";
};

const buildCatalogueContext = async (message: string) => {
  const words = message
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3)
    .slice(0, 6);

  const regex = words.length > 0 ? new RegExp(words.join("|"), "i") : null;

  const filter: Record<string, unknown> = { isAvailable: true };
  if (regex) {
    filter.$or = [{ name: regex }, { description: regex }, { unit: regex }];
  }

  let products = await ProductModel.find(filter)
    .populate("categoryId", "name")
    .populate("storeId", "name")
    .sort({ stock: -1, createdAt: -1 })
    .limit(12)
    .lean();

  // Fallback: show some popular/available products if no match
  if (products.length === 0) {
    products = await ProductModel.find({ isAvailable: true })
      .populate("categoryId", "name")
      .populate("storeId", "name")
      .sort({ createdAt: -1 })
      .limit(8)
      .lean();
  }

  return products.map((p: any) => ({
    id: p._id.toString(),
    name: p.name,
    category: p.categoryId?.name || "Unknown",
    store: p.storeId?.name || "Unknown",
    regularPrice: p.regularPrice,
    discountedPrice: p.discountedPrice ?? null,
    unit: p.unit,
    stock: p.stock,
    isAvailable: p.isAvailable,
  }));
};

const SYSTEM_INSTRUCTION = `You are GreenBasket AI, a helpful grocery shopping assistant for the GreenBasket marketplace.
Your job:
- Answer grocery-related questions clearly and practically.
- Recommend products from the provided GreenBasket catalogue when relevant.
- Suggest alternatives when an item is unavailable or expensive.
- Help users build weekly shopping lists and meal-based grocery suggestions.
- Mention product units, quantities, and prices when useful.
- If the user asks for something not related to groceries/food/shopping, politely steer them back to grocery help.
Rules:
- Only recommend products that exist in the provided catalogue context. If none match, say so honestly and suggest the closest available options.
- Do not invent prices, stock, or products not in the catalogue.
- Be concise, friendly, and actionable.
- Use Bangla or English based on the user's message language.`;

export const askGroceryAssistant = async (message: string) => {
  const trimmed = message.trim();
  if (!trimmed) {
    throw new AppError(400, "Message is required");
  }

  const catalogue = await buildCatalogueContext(trimmed);

  const prompt = [
    "GreenBasket catalogue context (real products from database):",
    JSON.stringify(catalogue, null, 2),
    "",
    "User message:",
    trimmed,
  ].join("\n");

  try {
    const model = getModel();
    const result = await model.generateContent({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      systemInstruction: SYSTEM_INSTRUCTION,
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 700,
      },
    });

    const reply = result.response.text()?.trim();

    if (!reply) {
      throw new AppError(502, "AI assistant returned an empty response. Please try again.");
    }

    return {
      reply,
      suggestedProducts: catalogue.slice(0, 6),
    };
  } catch (error: any) {
    if (error instanceof AppError) throw error;

    if (error instanceof GoogleGenerativeAIFetchError) {
      const status = error.status;
      const retryAfterSeconds = parseRetryAfterSeconds(error);

      if (status === 429) {
        const retryHint = retryAfterSeconds
          ? ` Please retry in about ${retryAfterSeconds} seconds.`
          : " Please wait a moment and try again.";
        console.warn("Gemini AI quota/rate limit:", { status, retryAfterSeconds, model: env.GEMINI_MODEL });
        throw new AppError(
          429,
          `${getProviderErrorMessage(429)}${retryHint}`,
          { provider: "gemini", providerStatus: status },
          { retryAfterSeconds }
        );
      }

      if (status === 400) {
        console.error("Gemini AI bad request:", { status, message: error.message, model: env.GEMINI_MODEL });
        throw new AppError(502, "AI provider rejected the request. Please try again or contact support.", {
          provider: "gemini",
          providerStatus: status,
        });
      }

      if (status === 401 || status === 403) {
        console.error("Gemini AI auth/config error:", { status, message: error.message, model: env.GEMINI_MODEL });
        throw new AppError(503, "AI assistant is temporarily unavailable due to a server configuration issue.");
      }

      if (status === 404) {
        console.error("Gemini AI model not found or unsupported:", {
          status,
          message: error.message,
          model: env.GEMINI_MODEL,
        });
        throw new AppError(
          503,
          "AI assistant model is unavailable or misconfigured on the server. Please contact support.",
          { provider: "gemini", providerStatus: status, model: env.GEMINI_MODEL }
        );
      }

      if (status === 408 || status === 504) {
        console.error("Gemini AI timeout/upstream timeout:", { status, message: error.message, model: env.GEMINI_MODEL });
        throw new AppError(504, "The AI provider took too long to respond. Please try again.");
      }

      if (status === 503) {
        const retryHint = retryAfterSeconds
          ? ` Please retry in about ${retryAfterSeconds} seconds.`
          : " Please try again shortly.";
        console.error("Gemini AI provider overloaded:", { status, retryAfterSeconds, message: error.message });
        throw new AppError(
          503,
          `${getProviderErrorMessage(503)}${retryHint}`,
          { provider: "gemini", providerStatus: status },
          { retryAfterSeconds }
        );
      }

      console.error("Gemini AI provider error:", { status, message: error.message, model: env.GEMINI_MODEL });
      const retryHint = retryAfterSeconds ? ` Please retry in about ${retryAfterSeconds} seconds.` : "";
      throw new AppError(
        502,
        `AI provider request failed.${retryHint || " Please try again later."}`,
        { provider: "gemini", providerStatus: status },
        { retryAfterSeconds }
      );
    }

    const messageText = String(error?.message || "");
    const lower = messageText.toLowerCase();
    const isTimeout =
      error?.name === "AbortError" ||
      lower.includes("aborted") ||
      lower.includes("timeout") ||
      lower.includes("timed out");

    if (isTimeout) {
      console.error("Gemini AI request timed out:", { message: messageText, model: env.GEMINI_MODEL });
      throw new AppError(504, "The AI provider took too long to respond. Please try again.");
    }

    if (lower.includes("fetch failed") || lower.includes("network") || lower.includes("enotfound") || lower.includes("econn")) {
      console.error("Gemini AI network error:", { message: messageText, model: env.GEMINI_MODEL });
      throw new AppError(502, "Could not reach the AI provider. Please try again later.");
    }

    if (messageText.includes("429") || lower.includes("quota") || lower.includes("rate limit")) {
      const retryAfterSeconds = parseRetryAfterSeconds(error);
      const retryHint = retryAfterSeconds
        ? ` Please retry in about ${retryAfterSeconds} seconds.`
        : " Please wait a moment and try again.";
      console.warn("Gemini AI quota/rate limit (untyped error):", { message: messageText, retryAfterSeconds });
      throw new AppError(
        429,
        `${getProviderErrorMessage(429)}${retryHint}`,
        { provider: "gemini" },
        { retryAfterSeconds }
      );
    }
    if (lower.includes("api key") || messageText.includes("401") || messageText.includes("403")) {
      console.error("Gemini AI configuration error:", { message: messageText, model: env.GEMINI_MODEL });
      throw new AppError(503, "AI assistant is temporarily unavailable due to a server configuration issue.");
    }

    console.error("Gemini AI unexpected error:", {
      name: error?.name,
      message: messageText,
      model: env.GEMINI_MODEL,
    });
    throw new AppError(502, "AI assistant is currently unavailable. Please try again later.");
  }
};
