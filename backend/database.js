import crypto from "node:crypto";
import bcrypt from "bcryptjs";

import mysql from "mysql2/promise";
const driver = process.env.DB_DRIVER || "mysql";
if (!["mysql", "sqlite"].includes(driver))
  throw Error("DB_DRIVER must be mysql or sqlite");
const useMysql = driver === "mysql";
if(process.env.NODE_ENV==="production"&&!useMysql)throw Error("Production requires MySQL");
// Demo payments must be isolated before any DB connection or migration occurs.
const demoRequested=process.env.DEMO_PAYMENT === "true";
if(demoRequested && process.env.NODE_ENV === "production") throw Error("Demo payments are prohibited in production");
if(demoRequested && !["127.0.0.1","localhost","::1"].includes(process.env.HOST||"127.0.0.1")) throw Error("Demo payment mode requires a loopback backend host");
if(process.env.NODE_ENV === "production" && useMysql && /_(demo|test)$/i.test(process.env.DB_NAME||"")) throw Error("Production requires a non-demo database");
if(demoRequested && useMysql && !/_(demo|test)$/i.test(process.env.DB_NAME||"")) throw Error("Demo payments require a separate DB_NAME ending in _demo or _test (e.g. thulir_demo)");
async function connect() {
  if (!useMysql) {
    const { DatabaseSync } = await import("node:sqlite");
    return new DatabaseSync(demoRequested ? "thulir-demo.sqlite" : "thulir.sqlite");
  }
  const database = process.env.DB_NAME || "thulir";
  if (!/^[a-zA-Z0-9_]{1,64}$/.test(database))
    throw Error("Use letters, numbers and underscores for DB_NAME");
  const options = {
    allowPublicKeyRetrieval: (process.env.DB_HOST || "127.0.0.1") === "127.0.0.1" && process.env.NODE_ENV !== "production",
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    charset: "utf8mb4",
  };
  try {
    try {
      return await mysql.createConnection({ ...options, database });
    } catch (err) {
      if (err.code !== "ER_BAD_DB_ERROR") throw err;
      const init = await mysql.createConnection(options);
      try {
        await init.query(
          "CREATE DATABASE IF NOT EXISTS " +
            mysql.escapeId(database) +
            " CHARACTER SET utf8mb4",
        );
      } finally {
        await init.end();
      }
      return await mysql.createConnection({ ...options, database });
    }
  } catch (err) {
    console.error(
      "MySQL connection failed (" +
        err.code +
        "). Start MySQL Server and check backend/.env. If needed, create the database in Workbench using setup.sql.",
    );
    process.exit(1);
  }
}
const db = await connect();
export async function sql(query, params = []) {
  if (useMysql)
    return (
      params.length ? await db.execute(query, params) : await db.query(query)
    )[0];
  const statement = db.prepare(query);
  if (query.startsWith("SELECT")) return statement.all(...params);
  const result = statement.run(...params);
  return {
    insertId: Number(result.lastInsertRowid),
    affectedRows: result.changes,
  };
}
export const one = async (q, p) => (await sql(q, p))[0];
export function hash(password, salt = crypto.randomBytes(16).toString("hex")) {
  return salt + ":" + crypto.scryptSync(password, salt, 64).toString("hex");
}
export async function transaction(fn) {
  await sql(useMysql ? "START TRANSACTION" : "BEGIN IMMEDIATE");
  try {
    const result = await fn();
    await sql("COMMIT");
    return result;
  } catch (e) {
    await sql("ROLLBACK");
    throw e;
  }
}
const id = useMysql
  ? "INT PRIMARY KEY AUTO_INCREMENT"
  : "INTEGER PRIMARY KEY AUTOINCREMENT";
for (const [table, fields] of Object.entries({
  accounts:
    "name VARCHAR(120),email VARCHAR(180) UNIQUE,password VARCHAR(200),kind VARCHAR(20),brand VARCHAR(120),city VARCHAR(80),status VARCHAR(20),story TEXT,address TEXT,isTest INT NOT NULL DEFAULT 0",
  products:
    "seller INT,title VARCHAR(160),category VARCHAR(80),price INT,originalPrice INT,stock INT,image TEXT,description TEXT,status VARCHAR(20)",
  purchases:
    "buyer INT,seller INT,product INT,title VARCHAR(160),image TEXT,price INT,qty INT,size VARCHAR(30),address TEXT,status VARCHAR(30),created VARCHAR(30)",
  review_media: "reviewId INT UNIQUE,image TEXT",
  reviews: "buyer INT,product INT,stars INT,body TEXT,UNIQUE(buyer,product)",
  saved: "buyer INT,product INT,UNIQUE(buyer,product)",
  cart: "buyer INT,product INT,qty INT,UNIQUE(buyer,product)",
  // A separate table keeps the legacy one-line cart intact while allowing a
  // customer to add the same product in more than one size.
  cart_sizes: "buyer INT,product INT,size VARCHAR(30),qty INT,UNIQUE(buyer,product,size)",
  // Inventory is stored per product and size. products.stock remains the
  // denormalised total used by older screens and existing reports.
  product_sizes: "product INT,size VARCHAR(30),quantity INT,UNIQUE(product,size)",
  settings: "message TEXT",
  storefront_config: "code VARCHAR(40) UNIQUE,payload TEXT",
  product_metadata: "product INT UNIQUE,variantGroup VARCHAR(80),sizeLabel VARCHAR(40),colourLabel VARCHAR(40),sizeGuide TEXT,specifications TEXT",
  category_presentation: "category INT UNIQUE,image TEXT,ta VARCHAR(160),position INT,active INT,homepage INT",
  admin_audit: "account INT,action VARCHAR(80),target VARCHAR(160),created VARCHAR(30)",
  marketplace_categories: "name VARCHAR(80) UNIQUE,parent VARCHAR(80)",
  subscribers: "email VARCHAR(180) UNIQUE,created VARCHAR(30)",
  coupons: "code VARCHAR(32) UNIQUE,percent INT,minimum INT,active INT",
  coupon_rules: "code VARCHAR(32) UNIQUE,fixed INT,expires VARCHAR(30),usageLimit INT",
  coupon_redemptions: "code VARCHAR(32),buyer INT,created VARCHAR(30)",
  order_finance: "purchase INT UNIQUE,discount INT,commission INT,coupon VARCHAR(32)",
  product_images: "product INT,image TEXT",
  platform_config: "commissionRate INT",
  email_codes: "email VARCHAR(180),purpose VARCHAR(20),digest VARCHAR(128),expires VARCHAR(30),sent VARCHAR(30),attempts INT,UNIQUE(email,purpose)",
  credential_versions: "account INT UNIQUE,version VARCHAR(80)",
  account_contacts: "account INT UNIQUE,phone VARCHAR(20) UNIQUE,emailVerified INT,phoneVerified INT",
  admin_security: "account INT UNIQUE,mustChange INT",
  seller_applications: "account INT UNIQUE,created VARCHAR(30),category VARCHAR(80),locality VARCHAR(120),pin VARCHAR(10),referral VARCHAR(80)",
  // Retain a minimal seller identity snapshot after account deletion so old orders,
  // settlements and subscription payments remain attributable in Admin reports.
  deleted_sellers: "account INT UNIQUE,name VARCHAR(120),email VARCHAR(180),brand VARCHAR(120),city VARCHAR(80),phone VARCHAR(20),deletedAt VARCHAR(30)",
  subscription_plans: "code VARCHAR(30) UNIQUE,name VARCHAR(80),amount INT,days INT,productLimit INT,active INT",
  subscription_orders: "account INT,plan VARCHAR(30),planName VARCHAR(80),amount INT,days INT,productLimit INT,providerOrder VARCHAR(80) UNIQUE,providerPayment VARCHAR(80) UNIQUE,paymentMode VARCHAR(10),status VARCHAR(20),created VARCHAR(30),paidAt VARCHAR(30),expires VARCHAR(30)",
  admin_notice_reads: "account INT,notice VARCHAR(100),UNIQUE(account,notice)",
  schema_updates: "code VARCHAR(80) UNIQUE",
  policy_acceptances: "account INT,code VARCHAR(80),version INT,context VARCHAR(40),created VARCHAR(30)",
  checkout_requests: "buyer INT,requestKey VARCHAR(80),created VARCHAR(30),UNIQUE(buyer,requestKey)",
  policies: "code VARCHAR(80) UNIQUE,title VARCHAR(120),body TEXT,version INT",
  brand_profiles: "brand VARCHAR(160) UNIQUE,logo TEXT,featured INT",
  newsletter_jobs: "eventKey VARCHAR(150) UNIQUE,subject VARCHAR(200),payload TEXT,created VARCHAR(30)",
  newsletter_deliveries: "job INT,email VARCHAR(180),status VARCHAR(20),attempts INT,updated VARCHAR(30),UNIQUE(job,email)",
  translation_cache: "digest VARCHAR(64) UNIQUE,translated TEXT",
  enquiries: "account INT,email VARCHAR(180),body TEXT,status VARCHAR(20),created VARCHAR(30)",
  product_payments: "buyer INT,requestKey VARCHAR(80),providerOrder VARCHAR(80) UNIQUE,providerPayment VARCHAR(80) UNIQUE,paymentMode VARCHAR(10),paymentMethod VARCHAR(20),amount INT,subtotal INT,discount INT,coupon VARCHAR(32),snapshot TEXT,status VARCHAR(20),created VARCHAR(30),paidAt VARCHAR(30),failureReason VARCHAR(160),UNIQUE(buyer,requestKey)",
  payment_webhook_events: "eventId VARCHAR(80) UNIQUE,eventType VARCHAR(60),providerOrder VARCHAR(80),received VARCHAR(30),outcome VARCHAR(40)",
  seller_payouts: "purchase INT UNIQUE,seller INT,gross INT,commission INT,payable INT,status VARCHAR(20),providerTransfer VARCHAR(80),created VARCHAR(30),updated VARCHAR(30)",
}))
  await sql(
    "CREATE TABLE IF NOT EXISTS " + table + " (id " + id + ", " + fields + ")",
  );

// Safe test-seller administration: add an explicit marker without resetting existing accounts.
const accountTestColumn = useMysql
  ? await one("SELECT COLUMN_NAME AS name FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?", ["accounts", "isTest"])
  : await one("SELECT name FROM pragma_table_info(?) WHERE name=?", ["accounts", "isTest"]);
if (!accountTestColumn) await sql("ALTER TABLE accounts ADD COLUMN isTest INT NOT NULL DEFAULT 0");

// Preserve old purchase rows while adding the selected size to new
// orders. The duplicate-column guard makes this safe if a deployment has
// already applied the column manually.
if (!(await one("SELECT id FROM schema_updates WHERE code=?", ["round21-size-inventory"]))) {
  try {
    await sql("ALTER TABLE purchases ADD COLUMN size VARCHAR(30)");
  } catch (error) {
    const message = String(error?.message || "").toLowerCase();
    const duplicate = error?.code === "ER_DUP_FIELDNAME" || message.includes("duplicate column");
    if (!duplicate) throw error;
  }
  // Older single-size products used product_metadata.sizeLabel. Convert those
  // records into one inventory row; old multi-SKU variantGroup products remain
  // untouched and continue to work through their legacy variant picker.
  await sql(
    "INSERT INTO product_sizes(product,size,quantity) " +
      "SELECT p.id,m.sizeLabel,p.stock FROM products p " +
      "JOIN product_metadata m ON m.product=p.id " +
      "WHERE m.sizeLabel IS NOT NULL AND TRIM(m.sizeLabel)<>'' " +
      "AND (m.variantGroup IS NULL OR TRIM(m.variantGroup)='') " +
      "AND NOT EXISTS (SELECT 1 FROM product_sizes ps WHERE ps.product=p.id)",
  );
  // Preserve an existing customer's basket when an old one-size listing is
  // migrated: its prior product-only line now belongs to that product's size.
  await sql(
    "INSERT INTO cart_sizes(buyer,product,size,qty) " +
      "SELECT c.buyer,c.product,ps.size,c.qty FROM cart c " +
      "JOIN product_sizes ps ON ps.product=c.product " +
      "WHERE NOT EXISTS (SELECT 1 FROM cart_sizes cs WHERE cs.buyer=c.buyer AND cs.product=c.product AND cs.size=ps.size)",
  );
  // Keep legacy variant-group SKUs selectable, but persist the chosen label on
  // their cart lines so orders can record the size instead of relying on title text.
  await sql(
    "INSERT INTO cart_sizes(buyer,product,size,qty) " +
      "SELECT c.buyer,c.product,m.sizeLabel,c.qty FROM cart c " +
      "JOIN product_metadata m ON m.product=c.product " +
      "WHERE m.sizeLabel IS NOT NULL AND TRIM(m.sizeLabel)<>'' " +
      "AND m.variantGroup IS NOT NULL AND TRIM(m.variantGroup)<>'' " +
      "AND NOT EXISTS (SELECT 1 FROM product_sizes ps WHERE ps.product=c.product) " +
      "AND NOT EXISTS (SELECT 1 FROM cart_sizes cs WHERE cs.buyer=c.buyer AND cs.product=c.product AND cs.size=m.sizeLabel)",
  );
  await sql(
    "DELETE FROM cart WHERE product IN (SELECT product FROM product_sizes) " +
      "OR product IN (SELECT product FROM product_metadata WHERE sizeLabel IS NOT NULL AND TRIM(sizeLabel)<>'' AND variantGroup IS NOT NULL AND TRIM(variantGroup)<>'' AND product NOT IN (SELECT product FROM product_sizes))",
  );
  await sql("INSERT INTO schema_updates(code) VALUES(?)", ["round21-size-inventory"]);
}
for (const plan of [["startup","Startup",100000,365,15],["growth","Growth",300000,365,100],["premium","Premium",600000,365,0]]) {
 if (!(await one("SELECT id FROM subscription_plans WHERE code=?",[plan[0]]))) await sql("INSERT INTO subscription_plans(code,name,amount,days,productLimit,active) VALUES(?,?,?,?,?,1)",plan);
}
if(!await one("SELECT id FROM schema_updates WHERE code=?",["round3-plans"])) {
 await transaction(async()=>{for(const [code,amount,limit] of [["startup",100000,15],["growth",300000,100],["premium",600000,0]]) await sql("UPDATE subscription_plans SET amount=?,productLimit=? WHERE code=?",[amount,limit,code]);await sql("INSERT INTO schema_updates(code) VALUES(?)",["round3-plans"]);});
}
for(const [code,title,body] of [["privacy","Privacy policy","We use account, contact, delivery and order information to operate the marketplace. Newsletter subscriptions can be cancelled using the unsubscribe link. Contact THULIR support for privacy questions."],["terms","Terms and conditions","Customers must provide accurate information and use the marketplace responsibly. Product availability and final order totals are confirmed at checkout."],["returns","Return and refund policy","Use My Orders to request eligible returns or contact support. Refund eligibility and timing depend on the order and applicable policy."],["shipping","Shipping policy","Delivery availability and charges are shown at checkout. Order status is updated by the seller."],["seller","Seller policy","Sellers must provide accurate business and product information. Listings are subject to administrator approval."],["subscription","Subscription policy","Plan price, listing limit and validity are shown before payment. Access is subject to verified payment and applicable approval requirements."]]) if(!await one("SELECT id FROM policies WHERE code=?",[code]))await sql("INSERT INTO policies(code,title,body,version) VALUES(?,?,?,1)",[code,title,body]);
// Round 13: link product purchases to their verified payment.
if (!(await one("SELECT id FROM schema_updates WHERE code=?", ["round13-payment-link"]))) {
  await sql("ALTER TABLE purchases ADD COLUMN paymentId INT");
  await sql("INSERT INTO schema_updates(code) VALUES(?)", ["round13-payment-link"]);
}
// Round 14: payout clearing, seller notifications, seller bank details.
if (!(await one("SELECT id FROM schema_updates WHERE code=?", ["round14-payouts"]))) {
  await sql("ALTER TABLE seller_payouts ADD COLUMN paidAt VARCHAR(30)");
  await sql("ALTER TABLE seller_payouts ADD COLUMN reference VARCHAR(80)");
  await sql("CREATE TABLE IF NOT EXISTS seller_notifications (id INT AUTO_INCREMENT PRIMARY KEY, account INT, title VARCHAR(160), body VARCHAR(500), created VARCHAR(30), readAt VARCHAR(30))");
  await sql("INSERT INTO schema_updates(code) VALUES(?)", ["round14-payouts"]);
}
// Round 14 fix: seller bank details use their own table, because an older seller_bank_details table can already exist with other columns.
if (!(await one("SELECT id FROM schema_updates WHERE code=?", ["round14-bank-accounts"]))) {
  await sql("CREATE TABLE IF NOT EXISTS seller_bank_accounts (account INT PRIMARY KEY, holder VARCHAR(100), bankName VARCHAR(100), accountNumber VARCHAR(30), ifsc VARCHAR(11), updated VARCHAR(30))");
  await sql("INSERT INTO schema_updates(code) VALUES(?)", ["round14-bank-accounts"]);
}
// Round 14: settlement method for each seller payout.
if (!(await one("SELECT id FROM schema_updates WHERE code=?", ["round14-settlement"]))) {
  await sql("ALTER TABLE seller_payouts ADD COLUMN method VARCHAR(30)");
  await sql("INSERT INTO schema_updates(code) VALUES(?)", ["round14-settlement"]);
}
const shops = [
  [
    "Varnika Looms",
    "Nandini Raghavan",
    "Chennai",
    "My mother taught me to recognise a silk weave by touch. Our first collection pairs the borders she loved with lighter shades for day weddings.",
  ],
  [
    "Ayana Jewels",
    "Aparna Menon",
    "Kochi",
    "I sketched our first earrings on a train to Kochi. We still make each sample by hand to check how it moves and how it feels to wear.",
  ],
  [
    "Vaani Beauty",
    "Ishita Desai",
    "Mumbai",
    "A bottle of jasmine perfume on my grandmother’s dressing table inspired our first fragrance. Today our studio works in small batches.",
  ],
  [
    "Myra Atelier",
    "Diya Shah",
    "Bengaluru",
    "I started with a single quilted purse for a friend. Room for keys, a phone and a favourite lip colour is still my first design test.",
  ],
  [
    "Mithi Home",
    "Kavya Raj",
    "Salem",
    "Each Sunday our pottery table fills with local flowers. Their outlines find their way onto our tableware.",
  ],
  [
    "Sugandh Confections",
    "Maya Balan",
    "Chennai",
    "A dozen birthday macarons started our bakery. Our tasting boxes pair familiar Indian flavours with French pastry.",
  ],
  [
    "Anandhi Silks",
    "Anandhi R",
    "Kanchipuram",
    "Our family keeps an archive of silk borders. Each season we choose one to reinterpret in fresh colours.",
  ],
  [
    "Mitti Studio",
    "Meera Pillai",
    "Bengaluru",
    "Our wheel-thrown bowls began as a weekend workshop. We now paint the patterns together before the final firing.",
  ],
  [
    "Aruvi Crafts",
    "Lakshmi Devi",
    "Coimbatore",
    "A market tote woven for my sister became our best-loved bag. We test each new handle with a basket full of fruit.",
  ],
  [
    "Nila Kitchen",
    "Riya Devi",
    "Salem",
    "Every morning starts with fresh chutney. My aunt and I prepare breakfast in small batches from our neighbourhood kitchen.",
  ],
  [
    "Rose & Co",
    "Zoya Khan",
    "Madurai",
    "We make small gifts for big occasions. Our first order was a set of wedding favours wrapped by three generations.",
  ],
  [
    "Kaviri Collective",
    "Divya Ravi",
    "Tiruppur",
    "We design comfortable pieces for long days, from a fabric swatch to the final fit check.",
  ],
  [
    "Petal Lab",
    "Sara Jose",
    "Kochi",
    "Our studio started as a college project about colour. We still test every shade in the changing daylight.",
  ],
  [
    "Kottai Ceramics",
    "Anu G",
    "Trichy",
    "We love a mug that fits both hands. Our handles are pulled individually before glazing.",
  ],
  [
    "Ilam Studio",
    "Priya S",
    "Erode",
    "I collect shapes from old temple doors and translate them into modern pieces of jewellery.",
  ],
];
const catalog = [
  ["Lavender Kanchipuram Silk Saree", 18900, 0, 0],
  ["Heritage Pearl Chandelier Earrings", 5950, 1, 1],
  ["Lavender Bloom Eau de Parfum (50 ml)", 4250, 2, 2],
  ["Quilted Leather Shoulder Bag", 9800, 3, 3],
  ["Lavender Botanica Teacup & Saucer", 2250, 4, 4],
  ["Lavender Macaron Gift Box (6 pcs)", 1450, 5, 5],
  ["Rose Silk Saree", 12590, 0, 6],
  ["Kemp Jhumkas", 2890, 1, 14],
  ["Glow Serum", 1490, 2, 12],
  ["Blush Chain Bag", 3250, 3, 3],
  ["Hand-painted Bud Vase", 1790, 4, 7],
  ["Badam Peda Box", 650, 6, 5],
  ["Sage Kanchi Saree", 18900, 0, 6],
  ["Temple Pearl Jhumkas", 3250, 1, 1],
  ["Hand-painted Floral Bowl", 1450, 4, 7],
  ["Mogra Facial Oil", 1290, 2, 2],
  ["Kauna Tote", 2890, 3, 8],
  ["Pista Barfi (250 g)", 620, 6, 9],
  ["Orchid Ruched Bag", 2499, 3, 8],
  ["Gold Wave Hoops", 1799, 1, 14],
  ["Hibiscus Lip Oil", 899, 2, 12],
  ["Embroidered Rose Kurta", 3499, 7, 11],
  ["Lilac Wave Mug", 1249, 4, 13],
  ["Pistachio Truffles", 699, 6, 5],
  ["Sky Midi Dress", 2199, 8, 11, "u1"],
  ["Street Style Blazer", 2799, 8, 11, "u3"],
  ["Scarlet Maxi Dress", 3990, 8, 11, "u5"],
  ["Coral Mini Bag", 1950, 3, 3, "u6"],
  ["Emerald Drops", 1499, 1, 1, "u7"],
  ["Botanical Oil", 990, 2, 12, "u8"],
  ["Skin Essentials", 1490, 2, 2, "u10"],
  ["Moisture Duo", 1799, 2, 12, "u11"],
  ["Classic Pearl Necklace", 2999, 1, 14, "u12"],
  ["Soft Glam Set", 1880, 2, 2, "u16"],
  ["Creamy Masala Curry", 210, 9, 9, "u22"],
  ["Berry Cupcakes", 399, 6, 5, "u23"],
  ["Dark Chocolate Bark", 290, 6, 5, "u24"],
  ["Morning Mug Set", 690, 4, 13, "u25"],
  ["Mini Samosas", 160, 9, 9, "u26"],
  ["Idli and Chutney", 90, 9, 9, "u27"],
  ["Celebration Cake", 999, 6, 5, "u28"],
  ["Chocolate Cookies", 250, 6, 5, "u29"],
  ["Lavender Zari Silk", 8690, 0, 0, "cat0"],
  ["Pearl Bridal Choker", 7690, 1, 1, "cat1"],
  ["Lilac Day Cream", 1190, 2, 2, "cat2"],
  ["Lilac Mini Handbag", 2790, 3, 3, "cat3"],
  ["Orchid Candle", 690, 4, 4, "cat4"],
  ["Personalised Gift Hamper", 1490, 5, 10, "cat5"],
  ["Coconut Ladoo", 320, 6, 9, "cat6"],
  ["Lavender Chikankari Kurta", 1790, 7, 11, "cat7"],
];
export const categories = [
  "Sarees",
  "Jewellery",
  "Beauty",
  "Bags",
  "Home",
  "Gifts",
  "Sweets",
  "Kurtas",
  "Fashion",
  "Food",
];
const extendedCategories = {
  "Salwar sets":"Ethnic Wear", Dresses:"Western Wear", Leggings:"Western Wear", Innerwear:"Western Wear",
  Chains:"Jewellery", Earrings:"Jewellery", Bangles:"Jewellery", Skincare:"Beauty", Makeup:"Beauty", "Hair care":"Beauty",
  "Sanitary napkins":"Personal care", "Menstrual cups":"Personal care", "Personal hygiene":"Personal care", Wellness:"Personal care",
  "Handmade products":"Home", "Home and lifestyle":"Home", "Kitchen products":"Home", "Homemade foods":"Food", "Customised products":"Gifts", "Women entrepreneur products":"Gifts", "Fashion accessories":"Accessories", "Handbags":"Accessories", "Cosmetics":"Beauty", "Haircare":"Beauty", "Health and wellness":"Personal care",
  Footwear:"Accessories", "Hair clips":"Accessories", Crafts:"Home", Decor:"Home", Kitchen:"Home", Pickles:"Food", "Customised gifts":"Gifts"
};
const categoryAliases={"Hair care":"Haircare","Kitchen products":"Kitchen","Handbags":"Bags","Health and wellness":"Wellness","Home and lifestyle":"Home","Customised gifts":"Customised products"};
const retiredCategories=["Food","Homemade foods","Breakfast","Lunch","Dinner","Cooked meals",...Object.keys(categoryAliases)];

if(!await one("SELECT id FROM schema_updates WHERE code=?",["round2-category-seed-v1"])) {
for (const [name,parent] of [...categories.map(name=>[name, ({Sarees:"Ethnic Wear",Kurtas:"Ethnic Wear",Fashion:"Western Wear",Bags:"Accessories",Sweets:"Food"})[name]||""]),...[["Ethnic Wear",""],["Western Wear",""],["Personal care",""],["Accessories",""]],...Object.entries(extendedCategories)]) {
  if (!(await one("SELECT id FROM marketplace_categories WHERE name=?",[name])))
    await sql("INSERT INTO marketplace_categories(name,parent) VALUES(?,?)",[name,parent]);
}
// Non-destructive category cleanup; product IDs and historical purchases remain intact.
for(const [name,parent] of [["Sweets, Snacks & Bakery",""],["Brownies","Sweets, Snacks & Bakery"],["Cakes","Sweets, Snacks & Bakery"],["Cookies","Sweets, Snacks & Bakery"],["Snacks","Sweets, Snacks & Bakery"],["Chocolates","Sweets, Snacks & Bakery"]]){if(!await one("SELECT id FROM marketplace_categories WHERE name=?",[name]))await sql("INSERT INTO marketplace_categories(name,parent) VALUES(?,?)",[name,parent]);}
for(const name of ["Sweets","Pickles"])await sql("UPDATE marketplace_categories SET parent=? WHERE name=?",["Sweets, Snacks & Bakery",name]);
for(const [from,to] of Object.entries(categoryAliases))await sql("UPDATE products SET category=? WHERE category=?",[to,from]);

await sql("INSERT INTO schema_updates(code) VALUES(?)",["round2-category-seed-v1"]);
}

export const getCategories = async () => (await sql("SELECT c.id,c.name,c.parent,COALESCE(m.image,'') AS image,COALESCE(m.ta,'') AS ta,COALESCE(m.position,1000) AS position,COALESCE(m.active,1) AS active,COALESCE(m.homepage,1) AS homepage FROM marketplace_categories c LEFT JOIN category_presentation m ON m.category=c.id ORDER BY position,c.name")).filter(x=>!retiredCategories.includes(x.name)).map(x=>({...x,parent:categoryAliases[x.parent]||x.parent}));
export function verifyPassword(password, stored) {
  if (typeof stored === "string" && /^\$2[aby]\$/.test(stored)) return bcrypt.compareSync(password,stored);
  if (typeof stored !== "string" || !/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(stored)) return false;
  const [salt] = stored.split(":");
  return crypto.timingSafeEqual(Buffer.from(stored),Buffer.from(hash(password,salt)));
}
if (!(await one("SELECT id FROM platform_config LIMIT 1"))) await sql("INSERT INTO platform_config(commissionRate) VALUES(0)");
const demo = process.env.NODE_ENV !== "production" && process.env.SEED_DEMO === "true";
if (demo && !(await one("SELECT id FROM accounts LIMIT 1")))
  await transaction(async () => {
    const people = [
      ["", "Admin", "Chennai", ""],
      ["", "Ananya", "Salem", ""],
      ...shops,
    ];
    for (const [i, [brand, name, city, story]] of people.entries()) {
      const email =
        (["admin", "buyer", "seller"][i] || "maker" + (i - 1)) + "@thulir.test";
      await sql(
        "INSERT INTO accounts (name,email,password,kind,brand,city,status,story,address) VALUES (?,?,?,?,?,?,?,?,?)",
        [
          name,
          email,
          hash(i < 3 ? "Thulir@123" : crypto.randomUUID()),
          ["admin", "buyer"][i] || "seller",
          brand,
          city,
          "Approved",
          story,
          "",
        ],
      );
    }
    await sql(
      "INSERT INTO settings (message) VALUES ('Discover independent women-led brands')",
    );
    for (let i = 0; i < 62; i++) {
      const [title, price, c, s, img] = catalog[i % 50],
        name = i < 50 ? title : title + " · Gift edition";
      await sql(
        "INSERT INTO products (seller,title,category,price,originalPrice,stock,image,description,status) VALUES (?,?,?,?,?,?,?,?,?)",
        [
          s + 3,
          name,
          categories[c],
          price + (i >= 50 ? 250 : 0),
          i >= 6 && i < 12 ? price + 350 : 0,
          (i % 12) + 3,
          "/photos/" + (img ?? i % 50) + ".webp",
          name +
            " from " +
            shops[s][0] +
            ", " +
            shops[s][2] +
            ". " +
            (i >= 50 ? "Includes gift wrapping and a handwritten card. " : "") +
            shops[s][3],
          i < 60 ? "Live" : "Pending",
        ],
      );
    }
    for (let i = 18; i >= 0; i--)
      await sql(
        "INSERT INTO purchases (buyer,seller,product,title,image,price,qty,address,status,created) SELECT 2,seller,id,title,image,price,1,?,?,? FROM products WHERE id=?",
        [
          "Ananya, Sample Street, Salem 636001",
          i < 3 ? "Placed" : "Delivered",
          new Date(Date.now() - (i * 86400000) / 3).toISOString(),
          i % 3 === 0 ? 1 : (i % 13) + 1,
        ],
      );
  });
if (!(await one("SELECT id FROM settings LIMIT 1"))) await sql("INSERT INTO settings(message) VALUES(?)",["Discover independent women-led brands"]);
// Provision real administrators using npm run admin:create, not a shared default password.
console.log(useMysql ? "MySQL connected" : "SQLite connected");

for(const row of await sql("SELECT id,title,category,status FROM products")){if(/^(Food|Homemade foods|Breakfast|Lunch|Dinner|Cooked meals)$/i.test(row.category)){const match=/brownie|cake|cookie|biscuit|chocolate|sweet|ladoo|barfi|peda|truffle|macaron|fudge|cupcake/i.test(row.title);if(match)await sql("UPDATE products SET category=? WHERE id=?",["Sweets",row.id]);else if(row.status!=="Archived")await sql("UPDATE products SET status=? WHERE id=?",["Archived",row.id]);}}

// Expanded editable starter policies; keep custom content unchanged.
const expandedPolicies={"privacy": "1. Information we collect\nWe use account, contact, delivery and order information to operate the marketplace. Verification information is used to secure accounts.\n\n2. How information is used\nWe process information to fulfil orders, manage seller applications, provide support and prevent misuse. Marketing emails are sent to subscribers.\n\n3. Access and retention\nSellers receive information needed for their own orders. Administrators manage marketplace operations. Contact support to request access or correction and to discuss deletion where applicable.\n\n4. Preferences\nTheme, language and saved account preferences may be stored on your device. Newsletter subscriptions can be cancelled using the unsubscribe link.\n\n5. Contact\nUse the Contact us option for privacy questions.", "terms": "1. Account use\nCustomers must provide accurate information and use the marketplace responsibly. Keep your password and verification codes private.\n\n2. Products and prices\nProduct availability and final order totals are confirmed at checkout. Offers depend on the actual published prices and availability.\n\n3. Orders\nReview your order, delivery details and available payment method before placing an order. Check My Orders for status and contact support about issues.\n\n4. Returns and cancellations\nRefer to the Return and refund policy and the relevant order details.\n\n5. Marketplace conduct\nDo not submit false information, misuse discounts or interfere with other accounts. Contact support for disputes.", "seller": "1. Registration\nSellers must provide accurate business and product information, complete contact verification and submit the required application.\n\n2. Approval\nListings are subject to administrator approval. Seller access is subject to the applicable subscription and approval requirements.\n\n3. Product standards\nUse accurate images, descriptions, prices and stock. Only approved categories may be listed. Do not list cooked meals or restricted products.\n\n4. Fulfilment\nManage your own orders, stock and shipping status. Respond to return requests and support enquiries.\n\n5. Fees\nThe applicable plan and marketplace commission must be reviewed before committing. Contact support for settlement and account questions.", "subscription": "1. Seller plans\nPlan price, listing limit and validity are shown before payment. Access is subject to verified payment and applicable approval requirements.\n\n2. Renewal\nReview your expiry date and current plan before renewing through Join us. Do not assume renewal is automatic.\n\n3. Premium promotion\nEligible sellers may receive marketplace placement according to configured plan rules and actual product offers.\n\n4. Newsletter\nEmail updates are separate from paid seller subscriptions. You can unsubscribe from marketing emails using the link in each email.\n\n5. Support\nContact THULIR support for payment, renewal or cancellation enquiries."};
const previousPolicyDefaults={"privacy": "We use account, contact, delivery and order information to operate the marketplace. Newsletter subscriptions can be cancelled using the unsubscribe link. Contact THULIR support for privacy questions.", "terms": "Customers must provide accurate information and use the marketplace responsibly. Product availability and final order totals are confirmed at checkout.", "seller": "Sellers must provide accurate business and product information. Listings are subject to administrator approval.", "subscription": "Plan price, listing limit and validity are shown before payment. Access is subject to verified payment and applicable approval requirements."};
for(const [code,body] of Object.entries(expandedPolicies)){const old=await one("SELECT * FROM policies WHERE code=?",[code]);if(old&&old.version===1&&old.body===previousPolicyDefaults[code])await sql("UPDATE policies SET body=?,version=2 WHERE code=?",[body,code]);}

// Marketplace responsibilities and plan-specific visibility terms. Only upgrade known
// starter/default content; any policy edited by an administrator is left untouched.
const marketplacePolicyBodies={
 terms: "1. Using THULIR\nTHULIR operates an online marketplace that helps customers discover and purchase products offered by independent sellers. Customers and sellers must provide accurate account and order information and use the platform responsibly.\n\n2. Marketplace role\nTHULIR provides the website, seller tools and marketplace features. THULIR is a platform for selling products; it does not own, manufacture, pack, dispatch, courier or deliver products sold by independent sellers.\n\n3. Seller fulfilment and delivery\nThe seller is responsible for packing, dispatching and delivering each order, choosing and arranging its own courier or delivery partner, handling shipping costs, updating order/shipment status and communicating delivery information to the customer. THULIR does not provide delivery or courier services. Sellers must handle product-related fulfilment, return requests and customer communication in accordance with published policies and applicable law.\n\n4. Orders and payments\nCustomers should review product details, delivery address, price and payment method before confirming an order. Payments are processed using the payment method displayed at checkout. Order and seller fulfilment updates are shown through the platform where available.\n\n5. Product and account conduct\nDo not upload misleading product information, counterfeit or prohibited goods, or misuse another person's account. THULIR may review, reject, suspend or remove accounts and listings where necessary to protect the marketplace.\n\n6. Support and legal compliance\nContact THULIR support for platform or account issues and contact the seller for product-specific fulfilment questions. These terms operate subject to applicable laws and do not limit rights that cannot legally be excluded.",
 seller: "1. Platform role\nTHULIR is an online marketplace platform that enables sellers to display products and connect with customers. THULIR does not provide courier, shipping, logistics or delivery services.\n\n2. Seller delivery responsibility\nThe seller is fully responsible for packing products safely, dispatching orders on time, arranging and paying its own courier/delivery partner, ensuring delivery to the customer, updating order and shipment status, and communicating delivery-related information. Sellers must manage delivery issues, returns and product-related customer support.\n\n3. Registration and approval\nSellers must provide accurate business, contact, product and bank details and complete the required verification. Seller accounts and product listings may require administrator approval.\n\n4. Product standards and orders\nUse accurate product images, descriptions, prices and stock. Keep inventory and order status current, fulfil accepted orders and comply with applicable product and consumer laws. Do not list prohibited or restricted products.\n\n5. Seller account and payments\nManage your seller account securely and review the subscription and payment information shown before purchase. Contact THULIR support for platform, account or subscription questions; the seller remains responsible for product fulfilment and delivery.",
 subscription: "1. Subscription plans\nSubscription price, listing limit and validity are displayed before payment. A subscription gives access to seller tools and the benefits stated for the selected plan, subject to successful payment and any applicable account approval.\n\n2. ₹3,000 Growth plan promotion\nThe annual Growth plan priced at ₹3,000 includes eligibility for an approved seller product to be featured in THULIR homepage Offer Banners. The product must be approved, live and in stock. Placement is subject to available banner slots and THULIR's content and merchandising review.\n\n3. ₹6,000 Premium plan promotion\nThe annual Premium plan priced at ₹6,000 includes eligibility for an approved seller product to be featured in prominent THULIR homepage Hero Sections. The product must be approved, live and in stock. Placement is subject to available hero slots and THULIR's content and merchandising review.\n\n4. Promotion limitations\nPromotion eligibility is not a guarantee of continuous or exclusive display. THULIR may rotate, schedule or remove placements for stock, quality, policy or operational reasons. Products remain subject to normal approval and marketplace rules.\n\n5. Delivery is not included\nNo subscription includes packing, courier, shipping, warehousing or delivery services. Sellers remain fully responsible for packing, dispatching and delivering their own orders and for arranging their own delivery partners.\n\n6. Renewal and support\nReview the displayed plan price, listing limit and validity before renewing. Renewal is not automatic unless expressly stated during checkout. Contact THULIR support for subscription payment or account questions."
};
for(const [code,body] of Object.entries(marketplacePolicyBodies)){
  const existing=await one("SELECT body,version FROM policies WHERE code=?",[code]);
  if(!existing)continue;
  const isUntouchedStarter=existing.version===1&&existing.body===previousPolicyDefaults[code];
  const isPriorThulirDefault=existing.version===2&&existing.body===expandedPolicies[code];
  if(isUntouchedStarter||isPriorThulirDefault)await sql("UPDATE policies SET body=?,version=version+1 WHERE code=?",[body,code]);
}

// Preserve administrator-authored wording while appending the marketplace's required
// delivery responsibility and paid-plan placement disclosures when they are absent.
const policyAdditions={
 terms:"Marketplace delivery responsibility: THULIR is a platform for selling products and does not provide delivery or courier services. Sellers are responsible for packing, dispatching and delivering their own orders and for arranging their own courier or delivery partner.",
 seller:"Seller delivery responsibility: THULIR is only the marketplace platform and does not provide courier or delivery services. Sellers must pack, ship and deliver their own products, arrange their own delivery partners, manage shipping costs and update customers about fulfilment.",
 subscription:"Plan promotion benefits: The ₹3,000 Growth plan includes eligibility for an approved product to appear in THULIR Offer Banners. The ₹6,000 Premium plan includes eligibility for an approved product to appear in THULIR homepage Hero Sections. Placement is subject to product approval, available slots and THULIR review. Delivery is not included in either plan; sellers remain responsible for packing, shipping and delivering their own orders."
};
const policyRequirementMarkers={
 terms:["THULIR does not provide delivery or courier services"],
 seller:["does not provide courier","must pack"],
 subscription:["₹3,000 Growth plan","₹6,000 Premium plan","sellers remain"]
};
for(const [code,addition] of Object.entries(policyAdditions)){
  const existing=await one("SELECT body,version FROM policies WHERE code=?",[code]);
  if(!existing)continue;
  const current=String(existing.body||"");
  if(policyRequirementMarkers[code].every(marker=>current.toLowerCase().includes(marker.toLowerCase())))continue;
  await sql("UPDATE policies SET body=?,version=version+1 WHERE code=?",[current.trim()+"\n\n"+addition,code]);
}

