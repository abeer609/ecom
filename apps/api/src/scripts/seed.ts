import "dotenv/config";
import { connectDb, disconnectDb } from "../db.js";
import { loadEnv } from "../config/env.js";
import { Product } from "../models/Product.js";
import { User } from "../models/User.js";

interface SeedProduct {
  title: string;
  description: string;
  category: string;
  images: string[];
  price: number;
  stock: number;
}

interface SeedSeller {
  name: string;
  email: string;
  products: SeedProduct[];
}

const seedSellers: SeedSeller[] = [
  {
    name: "Tech Hub",
    email: "seed-seller-1@example.com",
    products: [
      {
        title: "Rechargeable Optical Mouse 2.4GHz",
        description: "Rechargeable optical wireless mouse with 2.4GHz connection for everyday use.",
        category: "electronics",
        images: [
          "https://img.drz.lazcdn.com/g/kf/S9d58fa93c09242c4ac7d58fce6dd9810a.jpg_400x400q80.jpg",
        ],
        price: 28900,
        stock: 25,
      },
      {
        title: "Rechargeable Wireless RGB Optical Mouse",
        description: "Waterproof RGB optical mouse with nano receiver and palm grip.",
        category: "electronics",
        images: [
          "https://img.drz.lazcdn.com/static/bd/p/bdc79abe23f6ad92a54fe94bf9280c93.png_400x400q80.png",
        ],
        price: 26500,
        stock: 20,
      },
      {
        title: "W10 Wireless RGB Bluetooth Mouse",
        description: "Slim rechargeable mouse with RGB lighting and Bluetooth connectivity.",
        category: "electronics",
        images: [
          "https://img.drz.lazcdn.com/static/bd/p/d65098bf91259e7bf38e9cf98ef5800c.png_400x400q80.png",
        ],
        price: 23400,
        stock: 18,
      },
      {
        title: "HP W10 Rechargeable Bluetooth Mouse",
        description: "Silent-click dual mode mouse with 2.4G and Bluetooth support.",
        category: "electronics",
        images: [
          "https://img.drz.lazcdn.com/g/kf/S7e51d13f19cf4f8397c74491bb122ff4M.jpg_400x400q80.jpg",
        ],
        price: 29300,
        stock: 15,
      },
      {
        title: "FANTECH RAIGOR III WG12R Wireless Mouse",
        description: "2000DPI Pixart sensor gaming mouse with ambidextrous design.",
        category: "electronics",
        images: [
          "https://img.drz.lazcdn.com/static/bd/p/e6de090fb4c2a1d4d2ed4a59677663f2.jpg_400x400q80.jpg",
        ],
        price: 89900,
        stock: 12,
      },
      {
        title: "Air Mouse Remote Control 2.4GHz",
        description: "Backlit air mouse and remote combo for Android boxes and smart TVs.",
        category: "electronics",
        images: [
          "https://img.drz.lazcdn.com/g/kf/S202477db66ec40ef89f3ab849bc6dfba6.jpg_400x400q80.jpg",
        ],
        price: 57900,
        stock: 10,
      },
      {
        title: "EXCELL EK-108 Multimedia Keyboard",
        description: "Full-size wired multimedia keyboard for PC and laptop.",
        category: "electronics",
        images: [
          "https://img.drz.lazcdn.com/static/bd/p/33d764be12b278d0d9750b66f9cd4ccf.png_400x400q80.png",
        ],
        price: 27300,
        stock: 22,
      },
      {
        title: "FANTECH MK211 ATOM61 Mechanical Keyboard",
        description: "Compact mechanical gaming keyboard with tactile switches.",
        category: "electronics",
        images: [
          "https://img.drz.lazcdn.com/static/bd/p/3ab2213a00608211e2426f910cc1a8b1.jpg_400x400q80.jpg",
        ],
        price: 156000,
        stock: 8,
      },
      {
        title: "FANTECH ATOM X63 MK611 Mechanical Keyboard",
        description: "White and blue mechanical gaming keyboard in the ATOM edition.",
        category: "electronics",
        images: [
          "https://img.drz.lazcdn.com/static/bd/p/2dcdc06e51e6fa32853efb8fa5b8c537.jpg_400x400q80.jpg",
        ],
        price: 237000,
        stock: 6,
      },
      {
        title: "FANTECH GO K211 Typing Keyboard",
        description: "104-key spill-resistant English and Bangla USB keyboard.",
        category: "electronics",
        images: [
          "https://img.drz.lazcdn.com/static/bd/p/93a8acad980b01fdac86bb840c5f4a36.jpg_400x400q80.jpg",
        ],
        price: 44000,
        stock: 14,
      },
      {
        title: "JEDEL-K1000 Slim Mini Keyboard",
        description: "Ultra-slim wired mini keyboard with Bangla legends.",
        category: "electronics",
        images: [
          "https://img.drz.lazcdn.com/static/bd/p/769ec1745837243fe343db183215a5b2.jpg_400x400q80.jpg",
        ],
        price: 35000,
        stock: 16,
      },
      {
        title: "RGB Gaming Keyboard and Mouse Combo",
        description: "Backlit rainbow keyboard and gaming mouse combo with 104 keys.",
        category: "electronics",
        images: [
          "https://img.drz.lazcdn.com/static/bd/p/bea9e1fda0bdda2c79b82f139f0ddf65.jpg_400x400q80.jpg",
        ],
        price: 119900,
        stock: 9,
      },
    ],
  },
  {
    name: "Book Nook",
    email: "seed-seller-2@example.com",
    products: [
      {
        title: "Magic Handwriting Practice Book for Kids",
        description: "Preschool workbook with five sheets and a pen for ages 3+.",
        category: "books",
        images: [
          "https://img.drz.lazcdn.com/g/kf/S29e86d6874e148e0bc76dc780f299ef9i.jpg_400x400q80.jpg",
        ],
        price: 16500,
        stock: 30,
      },
      {
        title: "5 Pcs Magic Practice Book Set for Kids",
        description: "Five handwriting practice books with pen, refills, and gripper.",
        category: "books",
        images: [
          "https://img.drz.lazcdn.com/g/kf/Sbaff808503a64d679e5e313b3effbb9d6.jpg_400x400q80.jpg",
        ],
        price: 30900,
        stock: 20,
      },
      {
        title: "Gan Box 32 Pcs Kids Learning Book Set",
        description: "Waterproof hardboard mini books for toddlers and early learners.",
        category: "books",
        images: [
          "https://img.drz.lazcdn.com/static/bd/p/4a7bf4dcd22257dc3be1c1bd9d908f52.jpg_400x400q80.jpg",
        ],
        price: 33900,
        stock: 15,
      },
      {
        title: "3 Pcs Magic Practice Book Set for Kids",
        description: "Three reusable handwriting practice books with pen and gripper.",
        category: "books",
        images: [
          "https://img.drz.lazcdn.com/g/kf/Sec780452f5b84d63a0e96f02bd7673c9N.jpg_400x400q80.jpg",
        ],
        price: 20900,
        stock: 22,
      },
      {
        title: "IELTS Official 10 to 20 Academic Book",
        description: "IELTS academic practice tests book set without DVD.",
        category: "books",
        images: [
          "https://img.drz.lazcdn.com/static/bd/p/eba7d5099d20924d333fea81fe4bad71.jpg_400x400q80.jpg",
        ],
        price: 30100,
        stock: 10,
      },
      {
        title: "Gan Box 32 Pcs Hardboard Book Set",
        description: "Educational hardboard mini book set for toddlers.",
        category: "books",
        images: [
          "https://img.drz.lazcdn.com/static/bd/p/42cb3bbde9376e90f81d010c9ca973a9.png_400x400q80.png",
        ],
        price: 34900,
        stock: 12,
      },
      {
        title: "IELTS Academic 11-21 Book Series",
        description: "Cambridge IELTS academic book series in new print.",
        category: "books",
        images: [
          "https://img.drz.lazcdn.com/static/bd/p/cff981f368d1221184f71382a1669207.jpg_400x400q80.jpg",
        ],
        price: 7400,
        stock: 12,
      },
      {
        title: "IELTS Official 11 to 20 Academic",
        description: "IELTS academic practice tests covering tests 11 to 20.",
        category: "books",
        images: [
          "https://img.drz.lazcdn.com/static/bd/p/620e10888097f049987dd2df5ee6b650.jpg_400x400q80.jpg",
        ],
        price: 30000,
        stock: 9,
      },
      {
        title: "Handy Vegetable Chopper with 3 Blades",
        description: "Pull-string vegetable chopper with three stainless steel blades.",
        category: "home",
        images: [
          "https://img.drz.lazcdn.com/g/kf/S97bdaa4f982843c7807c764c9e96f6f1e.png_400x400q80.png",
        ],
        price: 18500,
        stock: 25,
      },
      {
        title: "2 in 1 Magic Cake Maker",
        description: "Dumpling and cake wrapper presser kitchen gadget.",
        category: "home",
        images: [
          "https://img.drz.lazcdn.com/g/kf/S52d97faa63714fafb4314e47b6c0850fl.jpg_400x400q80.jpg",
        ],
        price: 9900,
        stock: 20,
      },
      {
        title: "4-Section Spice Storage Box",
        description: "Kitchen spice organizer with lids and serving spoons.",
        category: "home",
        images: [
          "https://img.drz.lazcdn.com/g/kf/S050e12e75b584d66af3834fb4caaec7f1.jpg_400x400q80.jpg",
        ],
        price: 9900,
        stock: 30,
      },
      {
        title: "2 in 1 Glass Oil Spray Bottle 470ml",
        description: "Glass oil sprayer and dispenser bottle for cooking and grilling.",
        category: "home",
        images: [
          "https://img.drz.lazcdn.com/g/kf/Sf392a97970b14b5e9f14a66febe9b3fae.jpg_400x400q80.jpg",
        ],
        price: 28900,
        stock: 14,
      },
    ],
  },
];

function normalizeUrl(url: string) {
  return url.replace(/\/+$/, "");
}

async function ensureSeller(
  webUrl: string,
  seller: SeedSeller,
  password: string,
) {
  const headers = {
    "Content-Type": "application/json",
    Origin: webUrl,
  };

  const signUp = await fetch(`${webUrl}/api/auth/sign-up/email`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      name: seller.name,
      email: seller.email,
      password,
      signupRole: "seller",
    }),
  });

  if (!signUp.ok) {
    const signIn = await fetch(`${webUrl}/api/auth/sign-in/email`, {
      method: "POST",
      headers,
      body: JSON.stringify({ email: seller.email, password }),
    });
    if (!signIn.ok) {
      const detail = await signIn.text();
      throw new Error(
        `Could not seed seller ${seller.email}: ${signIn.status} ${detail}`,
      );
    }
  }

  const user = await User.findOne({ email: seller.email })
    .select("_id role")
    .lean();
  if (!user) {
    throw new Error(`Seeded seller not found in database: ${seller.email}`);
  }
  if (user.role !== "seller") {
    throw new Error(
      `Seeded seller ${seller.email} has role "${user.role}", expected "seller"`,
    );
  }
  return user._id;
}

async function main() {
  const env = loadEnv();
  const webUrl = normalizeUrl(env.WEB_URL);
  const password = process.env.SEED_PASSWORD ?? "Password123!";

  await connectDb(env.MONGODB_URI, env.MONGODB_DB);

  try {
    for (const seller of seedSellers) {
      const sellerId = await ensureSeller(webUrl, seller, password);
      await Product.deleteMany({
        sellerId,
        "images.0": /^https:\/\/placehold\.co\//,
      });

      for (const product of seller.products) {
        await Product.findOneAndUpdate(
          { sellerId, title: product.title },
          { $set: { ...product, sellerId, isDeleted: false } },
          { upsert: true, returnDocument: "after" },
        );
      }

      console.log(
        `Seeded ${seller.products.length} products for ${seller.email} (${sellerId.toString()})`,
      );
    }
  } finally {
    await disconnectDb();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
