import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDatabase } from "../config/database.js";
import { migrateLegacyAccounts } from "../modules/auth/migrate-accounts.js";
import { Category } from "../modules/category/category.model.js";
import { User } from "../modules/user/user.model.js";

const categories = [
  ["Vegetables", "vegetables"],
  ["Fruits", "fruits"],
  ["Dairy", "dairy"],
  ["Meat & Fish", "meat-fish"],
  ["Bakery", "bakery"],
  ["Beverages", "beverages"]
];

const seed = async (): Promise<void> => {
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD ?? "";

  if (!email || password.length < 8 || !/[a-z]/.test(password) || !/[A-Z]/.test(password)) {
    throw new Error(
      "Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (8+ characters, upper and lowercase) in .env"
    );
  }

  await connectDatabase();

  const existing = await User.findOne({ email });

  if (existing && existing.role !== "admin") {
    throw new Error("SEED_ADMIN_EMAIL belongs to a non-admin account. Use another email.");
  }

  if (!existing) {
    await User.create({
      name: "GreenBasket Admin",
      email,
      passwordHash: await bcrypt.hash(password, 12),
      role: "admin",
      accountStatus: "active",
      authProvider: "credentials",
      emailVerified: true
    });
    console.log("Admin account created");
  } else {
    console.log("Admin account already exists (password unchanged)");
  }

  await migrateLegacyAccounts();

  for (const [name, slug] of categories) {
    await Category.updateOne(
      { slug },
      { $setOnInsert: { name, slug, isActive: true } },
      { upsert: true }
    );
  }
  console.log("Categories ready");
};

seed()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
