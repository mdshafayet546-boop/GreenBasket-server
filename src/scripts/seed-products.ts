import "dotenv/config";
import mongoose from "mongoose";
import { env } from "../config/env.js";
import { CategoryModel } from "../modules/categories/category.model.js";
import { ProductModel } from "../modules/products/product.model.js";
import { StoreModel } from "../modules/stores/store.model.js";
import { UserModel } from "../modules/users/user.model.js";

type SeedProduct = {
  name: string;
  description: string;
  categorySlug: string;
  unit: string;
  regularPrice: number;
  discountedPrice: number | null;
  stock: number;
  image: string;
};

const CATEGORIES = [
  { name: "Fruits", slug: "fruits", description: "Fresh seasonal fruits." },
  { name: "Dairy & Eggs", slug: "dairy-eggs", description: "Milk, eggs, and dairy essentials." },
  { name: "Grains & Staples", slug: "grains-staples", description: "Rice, flour, and pantry staples." },
  { name: "Vegetables", slug: "vegetables", description: "Fresh vegetables and greens." },
  { name: "Pantry", slug: "pantry", description: "Oils, honey, and pantry essentials." },
] as const;

const PRODUCTS: SeedProduct[] = [
  {
    name: "Organic Hass Avocados",
    description: "Creamy organic Hass avocados, perfect for salads, toast, and smoothies.",
    categorySlug: "fruits",
    unit: "1 pc",
    regularPrice: 180,
    discountedPrice: 150,
    stock: 120,
    image: "https://images.unsplash.com/photo-1523049673857-eb18f1d7b578?w=800&q=80&auto=format&fit=crop",
  },
  {
    name: "Fresh Red Apples",
    description: "Crisp and sweet red apples sourced fresh for everyday snacking.",
    categorySlug: "fruits",
    unit: "1 kg",
    regularPrice: 320,
    discountedPrice: 280,
    stock: 80,
    image: "https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?w=800&q=80&auto=format&fit=crop",
  },
  {
    name: "Premium Bananas",
    description: "Naturally sweet premium bananas, rich in potassium and ready to eat.",
    categorySlug: "fruits",
    unit: "1 dozen",
    regularPrice: 120,
    discountedPrice: null,
    stock: 150,
    image: "https://images.unsplash.com/photo-1571771894821-ce9b6c11b08e?w=800&q=80&auto=format&fit=crop",
  },
  {
    name: "Fresh Whole Milk",
    description: "Pure whole milk, freshly packed for daily breakfast and cooking needs.",
    categorySlug: "dairy-eggs",
    unit: "1 liter",
    regularPrice: 90,
    discountedPrice: 80,
    stock: 200,
    image: "https://images.unsplash.com/photo-1563636619-e9143da7973b?w=800&q=80&auto=format&fit=crop",
  },
  {
    name: "Farm Fresh Eggs",
    description: "Farm-fresh eggs with clean shells, ideal for breakfast and baking.",
    categorySlug: "dairy-eggs",
    unit: "12 pcs",
    regularPrice: 180,
    discountedPrice: null,
    stock: 100,
    image: "https://images.unsplash.com/photo-1582722872445-44dc5f7e3c8f?w=800&q=80&auto=format&fit=crop",
  },
  {
    name: "Basmati Rice",
    description: "Long-grain aromatic basmati rice for biryani, pulao, and daily meals.",
    categorySlug: "grains-staples",
    unit: "5 kg",
    regularPrice: 850,
    discountedPrice: 780,
    stock: 60,
    image: "https://images.unsplash.com/photo-1586201375761-83865001e31c?w=800&q=80&auto=format&fit=crop",
  },
  {
    name: "Organic Spinach",
    description: "Fresh organic spinach leaves, washed and packed for healthy cooking.",
    categorySlug: "vegetables",
    unit: "500 g",
    regularPrice: 60,
    discountedPrice: null,
    stock: 70,
    image: "https://images.unsplash.com/photo-1576045057995-568f588f82fb?w=800&q=80&auto=format&fit=crop",
  },
  {
    name: "Fresh Tomatoes",
    description: "Juicy fresh tomatoes, great for curries, salads, and sauces.",
    categorySlug: "vegetables",
    unit: "1 kg",
    regularPrice: 90,
    discountedPrice: 75,
    stock: 90,
    image: "https://images.unsplash.com/photo-1546094096-0df4bcaaa337?w=800&q=80&auto=format&fit=crop",
  },
  {
    name: "Pure Honey",
    description: "Natural pure honey with rich flavor, ideal for tea, toast, and wellness.",
    categorySlug: "pantry",
    unit: "500 g",
    regularPrice: 550,
    discountedPrice: 499,
    stock: 50,
    image: "https://images.unsplash.com/photo-1587049352846-4a222e784d38?w=800&q=80&auto=format&fit=crop",
  },
  {
    name: "Extra Virgin Olive Oil",
    description: "Cold-pressed extra virgin olive oil for cooking, dressing, and dipping.",
    categorySlug: "pantry",
    unit: "1 liter",
    regularPrice: 1450,
    discountedPrice: null,
    stock: 40,
    image: "https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=800&q=80&auto=format&fit=crop",
  },
];

const SEED_MANAGER_EMAIL = "storemanager.seed@greenbasket.local";
const SEED_STORE_NAME = "GreenBasket Fresh Mart";

async function ensureStoreManager() {
  const existingManager = await UserModel.findOne({ role: "store_manager", isActive: true }).sort({ createdAt: 1 });
  if (existingManager) return { user: existingManager, created: false };

  const byEmail = await UserModel.findOne({ email: SEED_MANAGER_EMAIL });
  if (byEmail) return { user: byEmail, created: false };

  const created = await UserModel.create({
    name: "GreenBasket Store Manager",
    email: SEED_MANAGER_EMAIL,
    emailVerified: true,
    role: "store_manager",
    isActive: true,
    phone: "01700000000",
    address: "Dhaka, Bangladesh",
    image: null,
  });
  return { user: created, created: true };
}

async function ensureStore(managerId: mongoose.Types.ObjectId, creatorId: mongoose.Types.ObjectId) {
  const existing = await StoreModel.findOne({
    $or: [{ ownerManagerId: managerId }, { name: SEED_STORE_NAME }],
  }).sort({ createdAt: 1 });
  if (existing) {
    // Only fill missing ownership link if unset (do not overwrite real data).
    let changed = false;
    if (!existing.ownerManagerId) {
      existing.ownerManagerId = managerId;
      changed = true;
    }
    if (changed) await existing.save();
    return { store: existing, created: false };
  }

  const store = await StoreModel.create({
    name: SEED_STORE_NAME,
    description: "Fresh groceries, fruits, dairy, and pantry essentials.",
    logo: null,
    address: "Dhaka, Bangladesh",
    phone: "01700000000",
    email: "freshmart@greenbasket.local",
    status: "active",
    ownerManagerId: managerId,
    createdBy: creatorId,
  });
  return { store, created: true };
}

async function ensureCategory(
  input: { name: string; slug: string; description: string },
  createdBy: mongoose.Types.ObjectId
) {
  const existing = await CategoryModel.findOne({
    $or: [{ slug: input.slug }, { name: input.name }],
  });
  if (existing) return { category: existing, created: false };

  const category = await CategoryModel.create({
    name: input.name,
    slug: input.slug,
    description: input.description,
    image: null,
    isActive: true,
    createdBy,
  });
  return { category, created: true };
}

async function main() {
  if (!env.MONGODB_URI) {
    throw new Error("MONGODB_URI is missing");
  }

  await mongoose.connect(env.MONGODB_URI);
  console.log("Connected to MongoDB");

  try {
    const managerResult = await ensureStoreManager();
    const manager = managerResult.user;
    console.log(`${managerResult.created ? "Created" : "Using existing"} store manager: ${manager.name} (${manager._id.toString()})`);

    const storeResult = await ensureStore(manager._id as mongoose.Types.ObjectId, manager._id as mongoose.Types.ObjectId);
    const store = storeResult.store;
    console.log(`${storeResult.created ? "Created" : "Using existing"} store: ${store.name} (${store._id.toString()})`);

    // Ensure manager is linked to store if missing.
    if (!manager.storeId) {
      manager.storeId = store._id as mongoose.Types.ObjectId;
      await manager.save();
      console.log(`Linked store manager to store ${store._id.toString()}`);
    }

    const categoryMap = new Map<string, mongoose.Types.ObjectId>();
    let categoriesCreated = 0;
    for (const cat of CATEGORIES) {
      const result = await ensureCategory(cat, manager._id as mongoose.Types.ObjectId);
      categoryMap.set(cat.slug, result.category._id as mongoose.Types.ObjectId);
      if (result.created) categoriesCreated++;
      console.log(`${result.created ? "Created" : "Using existing"} category: ${result.category.name} (${result.category._id.toString()})`);
    }

    let inserted = 0;
    let skipped = 0;
    const insertedIds: string[] = [];

    for (const p of PRODUCTS) {
      const categoryId = categoryMap.get(p.categorySlug);
      if (!categoryId) throw new Error(`Missing category for slug: ${p.categorySlug}`);

      const existing = await ProductModel.findOne({
        name: p.name,
        storeId: store._id,
      }).lean();

      if (existing) {
        skipped++;
        console.log(`SKIP (already exists): ${p.name} (${String(existing._id)})`);
        continue;
      }

      const created = await ProductModel.create({
        name: p.name,
        description: p.description,
        image: p.image,
        categoryId,
        storeId: store._id,
        regularPrice: p.regularPrice,
        discountedPrice: p.discountedPrice,
        unit: p.unit,
        stock: p.stock,
        isAvailable: true,
        createdBy: manager._id,
      });
      inserted++;
      insertedIds.push(created._id.toString());
      console.log(`INSERTED: ${created.name} (${created._id.toString()})`);
    }

    const totalInDb = await ProductModel.countDocuments();
    const storeProducts = await ProductModel.countDocuments({ storeId: store._id });

    console.log("\n=== Seed Summary ===");
    console.log(`Store: ${store.name} (${store._id.toString()})`);
    console.log(`Store manager: ${manager.email} (${manager._id.toString()})`);
    console.log(`Categories created: ${categoriesCreated} (of ${CATEGORIES.length} ensured)`);
    console.log(`Products inserted: ${inserted}`);
    console.log(`Products skipped (already existed): ${skipped}`);
    console.log(`Total products in DB: ${totalInDb}`);
    console.log(`Products in seed store: ${storeProducts}`);
    if (insertedIds.length > 0) {
      console.log(`Inserted product IDs: ${insertedIds.join(", ")}`);
    }
  } finally {
    await mongoose.disconnect();
    console.log("Disconnected from MongoDB");
  }
}

main().catch((error) => {
  console.error("Seed failed:", error);
  process.exit(1);
});
