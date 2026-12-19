import { env } from "../../config/env.js";
import { Product } from "../product/product.model.js";

const createError = (message: string, statusCode: number) =>
  Object.assign(new Error(message), { statusCode });

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
  error?: {
    message?: string;
  };
}

export const chatWithAssistant = async (message: string) => {
  if (!env.GEMINI_API_KEY) {
    throw createError(
      "The grocery assistant is not configured yet.",
      503
    );
  }

  const products = await Product.find({
    isActive: true,
    stock: { $gt: 0 }
  })
    .select("name description price unit stock categoryId storeId isFeatured")
    .populate({
      path: "storeId",
      match: { status: "active" },
      select: "name"
    })
    .populate({
      path: "categoryId",
      match: { isActive: true },
      select: "name"
    })
    .sort({ isFeatured: -1, createdAt: -1 })
    .limit(30)
    .lean();

  const catalogue = products
    .filter((product) => product.storeId && product.categoryId)
    .map((product) => {
      const store = product.storeId as unknown as
        | { name?: string }
        | null;
      const category = product.categoryId as unknown as
        | { name?: string }
        | null;

      return {
        name: product.name,
        description: product.description,
        price: product.price,
        unit: product.unit,
        stock: product.stock,
        category: category?.name ?? "Uncategorized",
        store: store?.name ?? "Unknown store"
      };
    });

  const prompt = `
You are GreenBasket's friendly grocery shopping assistant.

Rules:
1. Recommend products ONLY from the catalogue supplied below.
2. Never invent product names, prices, stock, stores, or availability.
3. Prices are in Bangladeshi Taka (BDT).
4. If a requested product is not in the catalogue, say so honestly.
5. If the catalogue is empty, explain that product information is currently unavailable.
6. You may suggest meal ideas, weekly grocery lists, quantities, substitutions,
   and general grocery advice. Clearly distinguish general advice from products
   actually available in GreenBasket.
7. Keep answers helpful, concise, and easy to understand.
8. Reply in the language used by the customer when possible.

CURRENT AVAILABLE PRODUCT CATALOGUE:
${JSON.stringify(catalogue)}

CUSTOMER MESSAGE:
${message}
`;

  const endpoint =
    `https://generativelanguage.googleapis.com/v1beta/models/` +
    `${encodeURIComponent(env.GEMINI_MODEL)}:generateContent`;

  let response: Response;

  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": env.GEMINI_API_KEY
      },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [{ text: prompt }]
          }
        ],
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 700
        }
      }),
      signal: AbortSignal.timeout(20000)
    });
  } catch {
    throw createError(
      "The grocery assistant is temporarily unavailable.",
      503
    );
  }

  const result = await response.json() as GeminiResponse;

  if (!response.ok) {
    if (response.status === 429) {
      throw createError(
        "The assistant is receiving too many requests. Please try again shortly.",
        429
      );
    }

    throw createError(
      "The grocery assistant could not process your request.",
      502
    );
  }

  const answer = result.candidates?.[0]?.content?.parts
    ?.map((part) => part.text ?? "")
    .join("")
    .trim();

  if (!answer) {
    throw createError(
      "The assistant could not generate an answer. Please try again.",
      502
    );
  }

  return { answer };
};