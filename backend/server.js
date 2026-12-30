// server.js
const dns = require("node:dns");
// Some ISP DNS resolvers refuse MongoDB Atlas SRV lookups. Use public resolvers
// so mongodb+srv connection strings can resolve their seed list.
dns.setServers(["8.8.8.8", "8.8.4.4"]);

const express = require("express");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const cors = require("cors");
const multer = require("multer");
const path = require("path");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const Razorpay = require("razorpay");
const sharp = require("sharp");
const { OAuth2Client } = require('google-auth-library');
require("dotenv").config({ path: path.join(__dirname, ".env") });

const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID || "YOUR_GOOGLE_CLIENT_ID.apps.googleusercontent.com");


const app = express();
const fs = require("fs");
const uploadsDir = path.join(__dirname, "uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
app.use(cors({
  origin: "*",
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "x-admin-email", "admin-email"],
}));
app.use(express.json());
app.use("/uploads", express.static(uploadsDir, {
  maxAge: '7d',
  etag: true,
  lastModified: true
}));
app.use("/api/uploads", express.static(uploadsDir, {
  maxAge: '7d',
  etag: true,
  lastModified: true
}));

/* ================= MONGODB ================= */
mongoose.set("bufferCommands", false);
const databaseConnection = mongoose.connect(process.env.MONGO_URI, {
  serverSelectionTimeoutMS: 15000,
});

/* ================= SCHEMAS ================= */

// USER
const addressSchema = new mongoose.Schema({
  label: String,
  address: String,
  isDefault: Boolean,
});

const userSchema = new mongoose.Schema({
  name: String,
  email: { type: String, unique: true },
  password: String,
  isAdmin: { type: Boolean, default: false },
  addresses: [addressSchema],
});

const User = mongoose.model("User", userSchema);

// CATEGORY
const categorySchema = new mongoose.Schema({
  name: { type: String, unique: true, required: true },
  image: { type: String, default: "" },
}, { timestamps: true });
const Category = mongoose.model("Category", categorySchema);

// PRODUCT
const productSchema = new mongoose.Schema({
  name: String,
  category: String,
  price: Number,
  description: String,
  image: String,
  images: [String],
  similarImages: { type: [String], default: [] },
  similarProducts: [{
    name: String,
    price: Number,
    category: String,
    description: String,
    materials: String,
    sizes: String,
    sizeStocks: [{ size: String, stock: Number }],
    colors: String,
    stock: Number,
    image: String,
    images: { type: [String], default: [] },
  }],
  businessModel: { type: String, enum: ["resell", "manufactured"], default: "resell" },
  materials: { type: String, default: "" },
  sizes: { type: [String], default: ["S", "M", "L", "XL", "XXL"] },
  sizeStocks: { type: [{ size: String, stock: Number }], default: [] },
  colors: { type: [String], default: ["Pink", "Rose", "Dusty Mauve"] },
  stock: { type: Number, default: 0 },
  supplierName: { type: String, default: "" },
  averageRating: { type: Number, default: 0 },
  ratingCount: { type: Number, default: 0 },
});
const Product = mongoose.model("Product", productSchema);

const normalizeSizeStocks = (value) => {
  let parsed = value;
  if (typeof parsed === "string") {
    try { parsed = JSON.parse(parsed); } catch { parsed = {}; }
  }
  const entries = Array.isArray(parsed)
    ? parsed.map(({ size, stock }) => [size, stock])
    : Object.entries(parsed && typeof parsed === "object" ? parsed : {});
  return entries
    .map(([size, stock]) => ({ size: String(size || "").trim(), stock: Math.max(0, Math.floor(Number(stock) || 0)) }))
    .filter(({ size }) => Boolean(size));
};

const allocateLegacyStockBySize = (sizes, stock) => {
  const sizeList = (Array.isArray(sizes) ? sizes.flatMap((size) => String(size).split(",")) : String(sizes || "").split(","))
    .map((size) => size.trim()).filter(Boolean);
  const total = Math.max(0, Math.floor(Number(stock) || 0));
  if (!sizeList.length || total <= 0) return [];
  return sizeList.map((size, index) => ({
    size,
    stock: Math.floor(total / sizeList.length) + (index < total % sizeList.length ? 1 : 0),
  }));
};


// ORDER
const orderSchema = new mongoose.Schema({
  productName: String,
  productId: String,
  supplierProductId: { type: String, default: "" },
  quantity: Number,
  price: Number,
  size: { type: String, default: "" },
  userEmail: String,
  userName: String,
  phone: { type: String, default: "" },
  shippingAddress: {
    firstName: String,
    lastName: String,
    email: String,
    phone: String,
    address: String,
  },
  shippingMethod: { type: String, default: "standard" },
  paymentMethod: { type: String, default: "cod" },
  razorpayOrderId: { type: String, default: "" },
  razorpayPaymentId: { type: String, default: "" },
  status: { type: String, default: "Ordered" },
  createdAt: { type: Date, default: Date.now },
});


orderSchema.index({ createdAt: -1 });
const Order = mongoose.model("Order", orderSchema);

const paymentCheckoutSchema = new mongoose.Schema({
  razorpayOrderId: { type: String, unique: true, required: true },
  razorpayPaymentId: { type: String, default: "" },
  userEmail: String,
  shippingInfo: mongoose.Schema.Types.Mixed,
  shippingMethod: String,
  items: [{ productId: String, supplierProductId: String, quantity: Number, size: String, price: Number, name: String }],
  amount: Number,
  orderIds: [mongoose.Schema.Types.ObjectId],
  status: { type: String, default: "pending" },
}, { timestamps: true });
const PaymentCheckout = mongoose.model("PaymentCheckout", paymentCheckoutSchema);

// CART
const cartSchema = new mongoose.Schema({
  userEmail: String,
  productId: String,
  supplierProductId: { type: String, default: "" },
  name: String,
  unitPrice: Number,
  price: Number,
  stock: Number,
  img: String,
  size: { type: String, default: "" },
  qty: { type: Number, default: 1 },
});
const Cart = mongoose.model("Cart", cartSchema);

// WISHLIST
const wishlistSchema = new mongoose.Schema({
  userEmail: String,
  productId: String,
  name: String,
  price: Number,
  image: String,
});
const Wishlist = mongoose.model("Wishlist", wishlistSchema);

// REVIEW
const reviewSchema = new mongoose.Schema({
  productId: String,
  userEmail: String,
  userName: String,
  rating: Number,
  comment: String,
  images: [String],
  createdAt: { type: Date, default: Date.now },
});
const Review = mongoose.model("Review", reviewSchema);

// HERO SLIDE
const heroSlideSchema = new mongoose.Schema({
  slideId: { type: Number, required: true, unique: true },
  img: { type: String, required: true },
});
const HeroSlide = mongoose.model("HeroSlide", heroSlideSchema);

// CUSTOMER FAVOURITES
const customerFavouriteSchema = new mongoose.Schema({
  productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true, unique: true },
  createdAt: { type: Date, default: Date.now },
});
const CustomerFavourite = mongoose.model("CustomerFavourite", customerFavouriteSchema);

// CUSTOMER SUPPORT
// CUSTOMER SUPPORT CHAT
const messageSchema = new mongoose.Schema({
  sender: { type: String, enum: ["user", "admin"] },
  text: String,
  image: String,
  timestamp: { type: Date, default: Date.now },
});

const supportSchema = new mongoose.Schema({
  userEmail: String,
  userName: String,
  subject: String, // First message snippet
  messages: [messageSchema],
  lastUpdated: { type: Date, default: Date.now },
  unreadByUser: { type: Boolean, default: false },
  unreadByAdmin: { type: Boolean, default: false },
});
const Support = mongoose.model("Support", supportSchema);

/* ================= IMAGE UPLOAD ================= */
const storage = multer.diskStorage({
  destination: uploadsDir,
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, uniqueSuffix + path.extname(file.originalname).toLowerCase());
  },
});
const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith("image/")) {
      cb(null, true);
    } else {
      cb(new Error("Only image files (JPG, PNG, WEBP) are allowed!"), false);
    }
  },
});

/* Compress image after upload — resize to 900px wide, ~82% quality */
const compressImage = async (filePath) => {
  try {
    const dir = path.dirname(filePath);
    const ext = path.extname(filePath);
    const tempPath = path.join(dir, `_tmp_${Date.now()}${ext}`);
    await sharp(filePath)
      .rotate()                                        // auto-fix phone photo rotation (EXIF)
      .resize({ width: 900, withoutEnlargement: true })
      .jpeg({ quality: 82, progressive: true })
      .toFile(tempPath);
    // Small delay to release file lock on Windows
    await new Promise(r => setTimeout(r, 80));
    fs.unlinkSync(filePath);
    fs.renameSync(tempPath, filePath);
  } catch (err) {
    // Non-fatal — image still served, just not compressed
    console.warn("Image compression skipped:", path.basename(filePath), "-", err.code || err.message);
  }
};

/* Compress all existing uploads on startup */
(async () => {
  try {
    const files = require("fs").readdirSync(uploadsDir);
    for (const file of files) {
      if (/\.(jpg|jpeg|png|webp)$/i.test(file)) {
        const fullPath = path.join(uploadsDir, file);
        const stat = require("fs").statSync(fullPath);
        if (stat.size > 300 * 1024) { // only compress if > 300KB
          await compressImage(fullPath);
          console.log(`Compressed: ${file}`);
        }
      }
    }
    console.log("Image optimization complete.");
  } catch (e) {
    console.error("Startup compression error:", e.message);
  }
})();

/* ================= AUTH ================= */
const verifyAdmin = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(" ")[1];
    if (token) {
      let decoded;
      try {
        decoded = jwt.verify(token, "SECRET_KEY");
      } catch (tokenErr) {
        return res.status(401).json({ message: "Your session has expired. Please log in again." });
      }

      const account = decoded?.id
        ? await User.findById(decoded.id).select("name email isAdmin")
        : null;
      if (account?.isAdmin) {
        req.user = { id: account._id, name: account.name, email: account.email, isAdmin: true };
        return next();
      }
      return res.status(403).json({ message: "Admin access is required." });
    }
    const emailHeader = req.headers["x-admin-email"] || req.headers["admin-email"];
    if (emailHeader === "admin@gmail.com" || req.body?.email === "admin@gmail.com") {
      req.user = { isAdmin: true, name: "Admin", email: "admin@gmail.com" };
      return next();
    }
    return res.status(401).json({ message: "Please log in to continue." });
  } catch (err) {
    return res.status(401).json({ message: "Invalid token" });
  }
};

// ... (Existing Login/Signup routes remain unchanged) ...

/* ================= SUPPORT CHAT ================= */

// START NEW CHAT (USER)
app.post("/support/start", upload.single("image"), async (req, res) => {
  try {
    const { userEmail, userName, message } = req.body;
    const initialMessage = {
      sender: "user",
      text: message,
      image: req.file ? `/uploads/${req.file.filename}` : "",
    };

    const support = await Support.create({
      userEmail,
      userName,
      subject: message.substring(0, 50) + (message.length > 50 ? "..." : ""),
      messages: [initialMessage],
      unreadByUser: false,
      unreadByAdmin: true,
    });
    res.json(support);
  } catch (err) {
    res.status(500).json({ message: "Failed to start chat" });
  }
});

// GET USER CHATS
app.get("/support/user/:email", async (req, res) => {
  try {
    const chats = await Support.find({ userEmail: req.params.email }).sort({ lastUpdated: -1 });
    res.json(chats);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch chats" });
  }
});

// GET ALL CHATS (ADMIN)
app.get("/support/admin", verifyAdmin, async (req, res) => {
  try {
    const chats = await Support.find().sort({ lastUpdated: -1 });
    res.json(chats);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch chats" });
  }
});

// SEND MESSAGE (BOTH USER & ADMIN)
app.put("/support/:id/message", upload.single("image"), async (req, res) => {
  try {
    const { sender, text } = req.body; // sender: 'user' or 'admin'
    const newMessage = {
      sender,
      text,
      image: req.file ? `/uploads/${req.file.filename}` : "",
    };

    const update = {
      $push: { messages: newMessage },
      lastUpdated: new Date(),
    };
    if (sender === "user") {
      update.unreadByUser = false;
      update.unreadByAdmin = true;
    } else if (sender === "admin") {
      update.unreadByUser = true;
      update.unreadByAdmin = false;
    }

    await Support.findByIdAndUpdate(req.params.id, update);

    res.json(newMessage);
  } catch (err) {
    res.status(500).json({ message: "Failed to send message" });
  }
});

// MARK SUPPORT CHAT AS READ
app.put("/support/:id/read", async (req, res) => {
  try {
    const { role } = req.body; // 'user' or 'admin'
    const update = {};
    if (role === "user") {
      update.unreadByUser = false;
    } else if (role === "admin") {
      update.unreadByAdmin = false;
    }
    await Support.findByIdAndUpdate(req.params.id, update);
    res.json({ message: "Chat marked as read" });
  } catch (err) {
    res.status(500).json({ message: "Failed to mark as read" });
  }
});

// DELETE CHAT (ADMIN)
app.delete("/admin/support/:id", verifyAdmin, async (req, res) => {
  try {
    await Support.findByIdAndDelete(req.params.id);
    res.json({ message: "Chat deleted" });
  } catch (err) {
    res.status(500).json({ message: "Failed to delete chat" });
  }
});

/* ================= SERVER ================= */
const PORT = process.env.PORT || 5011;

// PROFILE
app.get("/user/:email", async (req, res) => {
  try {
    const email = decodeURIComponent(req.params.email).trim();
    const user = await User.findOne({ email: { $regex: `^${email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" } })
      .select("-password")
      .lean();
    if (!user) return res.status(404).json({ message: "User not found" });
    res.json(user);
  } catch (err) {
    console.error("Failed to fetch profile:", err);
    res.status(500).json({ message: "Failed to fetch profile" });
  }
});

app.post("/user/address", async (req, res) => {
  try {
    const { email, label, address } = req.body;
    if (!email || !address?.trim()) {
      return res.status(400).json({ message: "Email and address are required" });
    }
    const user = await User.findOneAndUpdate(
      { email: email.trim() },
      { $push: { addresses: { label: label || "Other", address: address.trim() } } },
      { returnDocument: "after", runValidators: true }
    ).select("-password");
    if (!user) return res.status(404).json({ message: "User not found" });
    res.json(user);
  } catch (err) {
    console.error("Failed to add delivery address:", err);
    res.status(500).json({ message: "Failed to add address" });
  }
});

app.put("/user/update-password", async (req, res) => {
  try {
    const { email, currentPassword, newPassword } = req.body;
    if (!email || !currentPassword || !newPassword) {
      return res.status(400).json({ message: "Email and both passwords are required" });
    }
    const user = await User.findOne({ email: email.trim() });
    if (!user) return res.status(404).json({ message: "User not found" });
    const matches = await bcrypt.compare(currentPassword, user.password);
    if (!matches) return res.status(400).json({ message: "Current password is incorrect" });
    user.password = await bcrypt.hash(newPassword, 10);
    await user.save();
    res.json({ message: "Password updated successfully" });
  } catch (err) {
    console.error("Failed to update password:", err);
    res.status(500).json({ message: "Failed to update password" });
  }
});

// SIGNUP
app.post("/signup", async (req, res) => {
  try {
    const { name, email, password } = req.body;
    const hashed = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email, password: hashed });

    const jwtToken = jwt.sign(
      { id: user._id, isAdmin: user.isAdmin },
      "SECRET_KEY",
      { expiresIn: "1d" }
    );

    res.json({
      message: "Signup successful",
      token: jwtToken,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        isAdmin: user.isAdmin,
      },
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({ 
        message: "An account with this email already exists. Please Log In.", 
        alreadyRegistered: true 
      });
    }
    console.error("Signup Error:", err);
    res.status(500).json({ message: "Signup failed. Please try again." });
  }
});

// GOOGLE LOGIN
app.post("/google-login", async (req, res) => {
  try {
    const { token } = req.body;
    const ticket = await client.verifyIdToken({
        idToken: token,
        audience: process.env.GOOGLE_CLIENT_ID || "YOUR_GOOGLE_CLIENT_ID.apps.googleusercontent.com",
    });
    const payload = ticket.getPayload();
    const { email, name, sub: googleId } = payload;

    let user = await User.findOne({ email });
    if (!user) {
        // Create user with googleId as dummy password
        const hashed = await bcrypt.hash(googleId, 10);
        user = await User.create({ name, email, password: hashed, isAdmin: false });
    }

    const jwtToken = jwt.sign(
      { id: user._id, isAdmin: user.isAdmin },
      "SECRET_KEY",
      { expiresIn: "1d" }
    );

    res.json({
      token: jwtToken,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        isAdmin: user.isAdmin,
      },
    });
  } catch (err) {
    console.error("Google Login Error:", err);
    res.status(500).json({ message: "Google login failed" });
  }
});

// LOGIN
app.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    // Hardcoded Admin Auto-creation
    if (email === "admin@gmail.com" && password === "admin123") {
      let admin = await User.findOne({ email });
      if (!admin) {
        const hashed = await bcrypt.hash(password, 10);
        admin = await User.create({ name: "Admin", email, password: hashed, isAdmin: true });
      } else if (!admin.isAdmin) {
        // The reserved admin login must stay privileged even if this account
        // was originally created through the regular signup flow.
        admin.isAdmin = true;
        await admin.save();
      }
      
      const token = jwt.sign(
        { id: admin._id, isAdmin: admin.isAdmin },
        "SECRET_KEY",
        { expiresIn: "1d" }
      );

      return res.json({
        token,
        user: {
          id: admin._id,
          name: admin.name,
          email: admin.email,
          isAdmin: admin.isAdmin,
        },
      });
    }

    const cleanEmail = (email || "").trim();
    const user = await User.findOne({ email: { $regex: new RegExp(`^${cleanEmail}$`, "i") } });
    if (!user) {
      return res.status(404).json({ 
        message: "No account found with this email. Please sign up first!", 
        notRegistered: true 
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ 
        message: "Incorrect password. Please check and try again." 
      });
    }

    const token = jwt.sign(
      { id: user._id, isAdmin: user.isAdmin },
      "SECRET_KEY",
      { expiresIn: "1d" }
    );

    res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        isAdmin: user.isAdmin,
      },
    });
  } catch (err) {
    console.error("Login Error:", err);
    res.status(500).json({ message: "Login failed" });
  }
});

/* ================= CART ================= */

app.get("/cart/:email", async (req, res) => {
  try {
    const cart = await Cart.find({ userEmail: req.params.email });
    res.json(cart);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch cart" });
  }
});

app.post("/cart", async (req, res) => {
  try {
    const { userEmail, productId, supplierProductId = "", name, price, unitPrice, stock, img, size, qty } = req.body;
    const itemSize = size || "";
    const availableStock = Number(stock);
    if (Number.isFinite(availableStock) && availableStock <= 0) {
      return res.status(409).json({ message: "This size is out of stock." });
    }
    const requestedQty = Math.max(1, Math.floor(Number(qty) || 1));
    const addQty = Number.isFinite(availableStock) ? Math.min(requestedQty, availableStock) : requestedQty;
    const cartItemFilter = { userEmail, productId, size: itemSize };
    if (supplierProductId) cartItemFilter.supplierProductId = supplierProductId;
    else cartItemFilter.$or = [{ supplierProductId: "" }, { supplierProductId: { $exists: false } }];
    
    let item = await Cart.findOne(cartItemFilter);
    if (item) {
      item.qty = Number.isFinite(availableStock)
        ? Math.min(availableStock, Math.max(0, Number(item.qty) || 0) + addQty)
        : (Number(item.qty) || 0) + addQty;
      item.name = name || item.name;
      item.price = price ?? item.price;
      item.unitPrice = unitPrice ?? price ?? item.unitPrice;
      item.stock = stock ?? item.stock;
      item.img = img || item.img;
      await item.save();
    } else {
      item = await Cart.create({ userEmail, productId, supplierProductId, name, price, unitPrice: unitPrice ?? price, stock, img, size: itemSize, qty: addQty });
    }
    res.json(item);
  } catch (err) {
    res.status(500).json({ message: "Failed to add to cart" });
  }
});

app.post("/cart/update-qty", async (req, res) => {
  try {
    const { userEmail, productId, supplierProductId = "", size = "", qty } = req.body;
    const itemFilter = { userEmail, productId };
    itemFilter.size = size || "";
    if (supplierProductId) itemFilter.supplierProductId = supplierProductId;
    else itemFilter.$or = [{ supplierProductId: "" }, { supplierProductId: { $exists: false } }];
    const item = await Cart.findOne(itemFilter);
    if (item) {
      const requestedQty = Math.max(1, Math.floor(Number(qty) || 1));
      item.qty = Number.isFinite(Number(item.stock)) ? Math.min(requestedQty, Math.max(0, Number(item.stock))) : requestedQty;
      await item.save();
    }
    res.json({ message: "Quantity updated" });
  } catch (err) {
    res.status(500).json({ message: "Failed to update quantity" });
  }
});

app.delete("/cart/:email/:productId", async (req, res) => {
  try {
    const itemFilter = { userEmail: req.params.email, productId: req.params.productId };
    itemFilter.size = String(req.query.size || "");
    const supplierProductId = String(req.query.supplierProductId || "");
    if (supplierProductId) itemFilter.supplierProductId = supplierProductId;
    else itemFilter.$or = [{ supplierProductId: "" }, { supplierProductId: { $exists: false } }];
    await Cart.deleteOne(itemFilter);
    res.json({ message: "Item removed from cart" });
  } catch (err) {
    res.status(500).json({ message: "Failed to remove from cart" });
  }
});

/* ================= ADMIN ================= */

// HERO BANNERS
app.post("/admin/hero/:slideId", verifyAdmin, upload.single("image"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: "No image provided" });
    const slideId = Number(req.params.slideId);
    const imgPath = `/uploads/${req.file.filename}`;
    
    const slide = await HeroSlide.findOneAndUpdate(
      { slideId },
      { img: imgPath },
      { returnDocument: "after", upsert: true }
    );
    res.json(slide);
  } catch (err) {
    console.error("Hero Update Error:", err);
    res.status(500).json({ message: "Failed to update hero slide" });
  }
});

// CUSTOMER FAVOURITES
app.post("/admin/customer-favourites", verifyAdmin, async (req, res) => {
  try {
    const { productId } = req.body;
    if (!mongoose.isValidObjectId(productId)) {
      return res.status(400).json({ message: "Choose a valid product" });
    }
    const product = await Product.findById(productId);
    if (!product) return res.status(404).json({ message: "Product not found" });
    const favourite = await CustomerFavourite.findOneAndUpdate(
      { productId },
      { productId },
      { returnDocument: "after", upsert: true, setDefaultsOnInsert: true }
    );
    res.json(favourite);
  } catch (err) {
    console.error("Customer Favourite Add Error:", err);
    res.status(500).json({ message: "Failed to add Customer Favourite" });
  }
});

app.delete("/admin/customer-favourites/:productId", verifyAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.productId)) {
      return res.status(400).json({ message: "Invalid product" });
    }
    await CustomerFavourite.findOneAndDelete({ productId: req.params.productId });
    res.json({ message: "Customer Favourite removed" });
  } catch (err) {
    res.status(500).json({ message: "Failed to remove Customer Favourite" });
  }
});

app.delete("/admin/hero/:slideId", verifyAdmin, async (req, res) => {
  try {
    const slideId = Number(req.params.slideId);
    const slide = await HeroSlide.findOneAndDelete({ slideId });
    if (slide && slide.img && slide.img.startsWith("/uploads/")) {
      const fullPath = path.join(__dirname, slide.img);
      if (fs.existsSync(fullPath)) {
        try { fs.unlinkSync(fullPath); } catch (e) {}
      }
    }
    res.json({ message: "Slide removed" });
  } catch (err) {
    res.status(500).json({ message: "Failed to remove hero slide" });
  }
});

// CATEGORY
app.post("/admin/category", upload.single("image"), verifyAdmin, async (req, res) => {
  try {
    const name = (req.body.name || "").trim();
    if (!name) {
      return res.status(400).json({ message: "Category name is required" });
    }
    const image = req.file ? `/uploads/${req.file.filename}` : (req.body.image || "");
    const category = await Category.create({ name, image });
    res.json(category);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({ message: "Category already exists" });
    }
    console.error("Create Category Error:", err);
    res.status(500).json({ message: "Failed to create category" });
  }
});

app.put("/admin/category/:id", upload.single("image"), verifyAdmin, async (req, res) => {
  try {
    const category = await Category.findById(req.params.id);
    if (!category) {
      return res.status(404).json({ message: "Category not found" });
    }

    const oldName = category.name;
    if (req.body.name && req.body.name.trim()) {
      category.name = req.body.name.trim();
    }

    if (req.file) {
      category.image = `/uploads/${req.file.filename}`;
    } else if (req.body.image !== undefined) {
      category.image = req.body.image;
    }

    await category.save();

    // If category name changed, update all products belonging to old category name
    if (oldName && category.name && oldName !== category.name) {
      await Product.updateMany(
        { category: { $regex: new RegExp(`^${oldName}$`, "i") } },
        { category: category.name }
      );
    }

    res.json(category);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({ message: "Category name already exists" });
    }
    console.error("Update Category Error:", err);
    res.status(500).json({ message: "Failed to update category" });
  }
});

app.delete("/admin/category/:id", verifyAdmin, async (req, res) => {
  try {
    const category = await Category.findByIdAndDelete(req.params.id);
    if (!category) {
      return res.status(404).json({ message: "Category not found" });
    }
    if (category.image && category.image.startsWith("/uploads/")) {
      const fullPath = path.join(__dirname, category.image);
      if (fs.existsSync(fullPath)) {
        try { fs.unlinkSync(fullPath); } catch (e) {}
      }
    }
    res.json({ message: "Category deleted successfully", category });
  } catch (err) {
    console.error("Delete Category Error:", err);
    res.status(500).json({ message: "Failed to delete category" });
  }
});

app.get("/categories", async (req, res) => {
  try {
    res.json(await Category.find());
  } catch (err) {
    console.error("Fetch categories error:", err);
    res.status(500).json({ message: "Failed to fetch categories" });
  }
});

const productImageUpload = upload.fields([
  { name: "image", maxCount: 1 },
  { name: "images", maxCount: 5 },
  { name: "similarImages" },
  { name: "similarProductImages" },
  { name: "similarProductGalleryImages" },
]);

// PRODUCT
app.post("/admin/product", verifyAdmin, productImageUpload, async (req, res) => {
  try {
    let data = { ...req.body };
    const imageFiles = [
      ...(req.files?.images || []),
      ...(req.files?.image || []),
    ];
    // Compression handled safely by background startup script
    const imagePaths = imageFiles.map((file) => `/uploads/${file.filename}`);
    const similarImagePaths = (req.files?.similarImages || []).map((file) => `/uploads/${file.filename}`);
    data.similarImages = [...new Set(similarImagePaths)];
    if (req.body.similarProducts) {
      const similarProductData = JSON.parse(req.body.similarProducts);
      const similarProductFiles = req.files?.similarProductImages || [];
      const similarProductGalleryFiles = req.files?.similarProductGalleryImages || [];
      data.similarImages = [];
      data.similarProducts = similarProductData.map(({ imageIndex, galleryImageIndexes, ...item }) => {
        const sizeStocks = normalizeSizeStocks(item.sizeStocks);
        const galleryImages = (Array.isArray(galleryImageIndexes) ? galleryImageIndexes : [])
          .map((index) => similarProductGalleryFiles[Number(index)]?.filename)
          .filter(Boolean)
          .map((filename) => `/uploads/${filename}`);
        return {
          ...item,
          sizeStocks,
          stock: sizeStocks.length ? sizeStocks.reduce((total, entry) => total + entry.stock, 0) : item.stock,
          image: Number.isInteger(Number(imageIndex)) && imageIndex !== undefined
            ? `/uploads/${similarProductFiles[Number(imageIndex)]?.filename || ""}`
            : item.image || "",
          images: [...new Set([...(Array.isArray(item.images) ? item.images : []), ...galleryImages])],
        };
      }).filter((item) => item.image || item.images.length > 0 || item.name || item.category);
    }
    if (imagePaths.length > 0) {
      data.images = [...new Set(imagePaths)];
      data.image = data.images[0];
    }
    if (data.sizes) {
      if (typeof data.sizes === "string") {
        data.sizes = data.sizes.split(",").map(s => s.trim()).filter(Boolean);
      } else if (Array.isArray(data.sizes)) {
        data.sizes = data.sizes.flatMap(s => typeof s === "string" ? s.split(",") : s).map(s => String(s).trim()).filter(Boolean);
      }
    }
    if (data.colors && typeof data.colors === "string") {
      data.colors = data.colors.split(",").map(c => c.trim()).filter(Boolean);
    }
    if (Object.prototype.hasOwnProperty.call(data, "sizeStocks")) {
      data.sizeStocks = normalizeSizeStocks(data.sizeStocks);
      if (data.sizeStocks.length) data.stock = data.sizeStocks.reduce((total, entry) => total + entry.stock, 0);
    }
    if (data.price) data.price = Number(data.price);
    if (Object.prototype.hasOwnProperty.call(data, "stock")) {
      data.stock = data.stock === "" ? 0 : Number(data.stock);
      if (!Number.isFinite(data.stock)) data.stock = 0;
    }

    const product = await Product.create(data);
    res.json(product);
  } catch (err) {
    console.error("Create Product Error:", err);
    res.status(500).json({ message: "Failed to create product" });
  }
});

app.delete("/admin/product/:id", verifyAdmin, async (req, res) => {
  try {
    const product = await Product.findByIdAndDelete(req.params.id);
    if (product) {
      const allImgs = [
        ...(product.images || []),
        ...(product.similarImages || []),
        ...(product.similarProducts || []).map((item) => item.image),
        ...(product.similarProducts || []).flatMap((item) => item.images || []),
        product.image,
      ].filter(Boolean);
      allImgs.forEach((imgPath) => {
        if (typeof imgPath === "string" && imgPath.startsWith("/uploads/")) {
          const fullPath = path.join(__dirname, imgPath);
          if (fs.existsSync(fullPath)) {
            try { fs.unlinkSync(fullPath); } catch (e) {}
          }
        }
      });
    }
    res.json({ message: "Product deleted" });
  } catch (err) {
    res.status(500).json({ message: "Failed to delete product" });
  }
});

app.put("/admin/product/:id", verifyAdmin, productImageUpload, async (req, res) => {
  try {
    const data = { ...req.body };
    const imageFiles = [
      ...(req.files?.images || []),
      ...(req.files?.image || []),
    ];
    let finalImages = [];
    if (req.body.existingImages) {
      try {
        const parsed = typeof req.body.existingImages === "string"
          ? JSON.parse(req.body.existingImages)
          : req.body.existingImages;
        if (Array.isArray(parsed)) {
          finalImages.push(...parsed);
        }
      } catch (e) {
        if (typeof req.body.existingImages === "string" && req.body.existingImages.trim()) {
          finalImages.push(req.body.existingImages.trim());
        }
      }
    } else if (req.body.images && typeof req.body.images === "string" && req.body.images.startsWith("/uploads/")) {
      finalImages.push(req.body.images);
    }

    if (imageFiles.length > 0) {
      const imagePaths = imageFiles.map((file) => `/uploads/${file.filename}`);
      finalImages.push(...imagePaths);
    }

    if (Object.prototype.hasOwnProperty.call(req.body, "existingSimilarImages") || (req.files?.similarImages || []).length > 0) {
      let finalSimilarImages = [];
      try {
        const parsed = typeof req.body.existingSimilarImages === "string"
          ? JSON.parse(req.body.existingSimilarImages)
          : req.body.existingSimilarImages;
        if (Array.isArray(parsed)) finalSimilarImages.push(...parsed);
      } catch (e) {
        if (typeof req.body.existingSimilarImages === "string" && req.body.existingSimilarImages.trim()) {
          finalSimilarImages.push(req.body.existingSimilarImages.trim());
        }
      }
      finalSimilarImages.push(...(req.files?.similarImages || []).map((file) => `/uploads/${file.filename}`));
      data.similarImages = [...new Set(finalSimilarImages)];
    }

    if (Object.prototype.hasOwnProperty.call(req.body, "similarProducts")) {
      const similarProductData = JSON.parse(req.body.similarProducts || "[]");
      const similarProductFiles = req.files?.similarProductImages || [];
      const similarProductGalleryFiles = req.files?.similarProductGalleryImages || [];
      data.similarImages = [];
      data.similarProducts = similarProductData.map(({ imageIndex, galleryImageIndexes, ...item }) => {
        const sizeStocks = normalizeSizeStocks(item.sizeStocks);
        const galleryImages = (Array.isArray(galleryImageIndexes) ? galleryImageIndexes : [])
          .map((index) => similarProductGalleryFiles[Number(index)]?.filename)
          .filter(Boolean)
          .map((filename) => `/uploads/${filename}`);
        return {
          ...item,
          sizeStocks,
          stock: sizeStocks.length ? sizeStocks.reduce((total, entry) => total + entry.stock, 0) : item.stock,
          image: Number.isInteger(Number(imageIndex)) && imageIndex !== undefined
            ? `/uploads/${similarProductFiles[Number(imageIndex)]?.filename || ""}`
            : item.image || "",
          images: [...new Set([...(Array.isArray(item.images) ? item.images : []), ...galleryImages])],
        };
      }).filter((item) => item.image || item.images.length > 0 || item.name || item.category);
    }

    if (finalImages.length > 0) {
      data.images = [...new Set(finalImages)];
      data.image = data.images[0];
    }
    if (data.sizes) {
      if (typeof data.sizes === "string") {
        data.sizes = data.sizes.split(",").map(s => s.trim()).filter(Boolean);
      } else if (Array.isArray(data.sizes)) {
        data.sizes = data.sizes.flatMap(s => typeof s === "string" ? s.split(",") : s).map(s => String(s).trim()).filter(Boolean);
      }
    }
    if (data.colors && typeof data.colors === "string") {
      data.colors = data.colors.split(",").map(c => c.trim()).filter(Boolean);
    }
    if (Object.prototype.hasOwnProperty.call(data, "sizeStocks")) {
      data.sizeStocks = normalizeSizeStocks(data.sizeStocks);
      if (data.sizeStocks.length) data.stock = data.sizeStocks.reduce((total, entry) => total + entry.stock, 0);
    }
    if (data.price) data.price = Number(data.price);
    if (Object.prototype.hasOwnProperty.call(data, "stock")) {
      data.stock = data.stock === "" ? 0 : Number(data.stock);
      if (!Number.isFinite(data.stock)) data.stock = 0;
    }

    const product = await Product.findByIdAndUpdate(req.params.id, data, { returnDocument: "after" });
    res.json(product);
  } catch (err) {
    console.error("Update Product Error:", err);
    res.status(500).json({ message: "Failed to update product" });
  }
});


// ✅ ADMIN ORDERS (ALL ORDERS, NO LIMIT)
app.get("/admin/orders", verifyAdmin, async (req, res) => {
  try {
    const query = {};

    if (req.query.from && req.query.to) {
      query.createdAt = {
        $gte: new Date(req.query.from),
        $lte: new Date(req.query.to + "T23:59:59"),
      };
    }

    const orders = await Order.find(query)
      .sort({ createdAt: -1 })
      .lean();

    res.json({ orders });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});


app.put("/admin/orders/:id", verifyAdmin, async (req, res) => {
  await Order.findByIdAndUpdate(req.params.id, { status: req.body.status });
  res.json({ message: "Status updated" });
});

// USERS (Customers)
app.get("/admin/users", verifyAdmin, async (req, res) => {
  try {
    const users = await User.find().select("-password").lean();
    res.json(users);
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

/* ================= USER ================= */

// HERO BANNERS
app.get("/hero", async (req, res) => {
  try {
    const slides = await HeroSlide.find();
    res.json(slides);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch hero slides" });
  }
});

app.get("/customer-favourites", async (req, res) => {
  try {
    const favourites = await CustomerFavourite.find().sort({ createdAt: 1 }).lean();
    const products = await Promise.all(favourites.map(({ productId }) => Product.findById(productId).lean()));
    res.json(products.filter(Boolean));
  } catch (err) {
    console.error("Customer Favourite Fetch Error:", err);
    res.status(500).json({ message: "Failed to fetch Customer Favourites" });
  }
});

// PRODUCTS
app.get("/products", async (req, res) => {
  try {
    res.json(await Product.find());
  } catch (err) {
    console.error("Fetch products error:", err);
    res.status(500).json({ message: "Failed to fetch products" });
  }
});
app.get("/products/:id", async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ message: "Product not found" });
    res.json(product);
  } catch (err) {
    res.status(500).json({ message: "Invalid product ID or server error" });
  }
});
// PRODUCTS BY CATEGORY
app.get("/products/category/:category", async (req, res) => {
  try {
    const rawCategory = req.params.category || "";
    const cleanCategory = rawCategory.trim().toLowerCase();

    let query = {};
    if (cleanCategory === "all" || cleanCategory === "all collection" || cleanCategory === "all collections") {
      query = {};
    } else if (cleanCategory === "eve's era" || cleanCategory === "eves era") {
      query = { businessModel: "manufactured" };
    } else {
      query = { category: { $regex: new RegExp(`^${rawCategory}$`, "i") } };
    }

    const products = await Product.find(query);
    res.json(products);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// ORDERS
app.post(["/orders/whatsapp-checkout", "/api/orders/whatsapp-checkout"], async (req, res) => {
  const decrementedStock = [];
  let createdOrderIds = [];
  try {
    const { items, shippingInfo, shippingMethod, paymentMethod, userEmail } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: "Your cart is empty. Add an item before placing your order." });
    }
    if (typeof userEmail !== "string" || !userEmail.trim()) {
      return res.status(400).json({ message: "Please sign in again before placing your order." });
    }
    if (!shippingInfo?.firstName?.trim() || !shippingInfo?.address?.trim() || !shippingInfo?.phone?.trim()) {
      return res.status(400).json({ message: "Please provide your name, address, and phone number." });
    }

    // Older cart rows may not have supplierProductId. Recover it from the
    // saved supplier name and price so checkout validates the correct stock.
    const normalizedItems = [];
    for (const item of items) {
      const productId = String(item.productId || "");
      let supplierProductId = String(item.supplierProductId || "");
      const quantity = Number(item.quantity);
      if (!mongoose.Types.ObjectId.isValid(productId) || (supplierProductId && !mongoose.Types.ObjectId.isValid(supplierProductId)) || !Number.isInteger(quantity) || quantity < 1) {
        return res.status(400).json({ message: "Invalid product or quantity in order." });
      }
      if (!supplierProductId && item.name) {
        const parent = await Product.findById(productId).select("similarProducts");
        const name = String(item.name).trim().toLowerCase();
        const price = Number(item.price);
        let matches = (parent?.similarProducts || []).filter((supplier) =>
          String(supplier.name || "").trim().toLowerCase() === name &&
          Number(supplier.price) === price
        );
        if (matches.length > 1 && item.image) {
          const image = String(item.image).trim();
          matches = matches.filter((supplier) => String(supplier.image || "").trim() === image);
        }
        if (matches.length === 1) supplierProductId = String(matches[0]._id);
      }
      normalizedItems.push({ ...item, productId, supplierProductId, quantity });
    }

    const quantitiesByProduct = new Map();
    for (const item of normalizedItems) {
      const { productId, supplierProductId, quantity } = item;
      const size = String(item.size || "").trim();
      const itemKey = `${productId}:${supplierProductId}:${size}`;
      const previous = quantitiesByProduct.get(itemKey);
      quantitiesByProduct.set(itemKey, { productId, supplierProductId, size, quantity: (previous?.quantity || 0) + quantity });
    }

    const productsByItemKey = new Map();
    for (const [itemKey, { productId, supplierProductId, size, quantity }] of quantitiesByProduct) {
      if (size) {
        const current = await Product.findById(productId).select("stock sizes sizeStocks similarProducts");
        if (supplierProductId) {
          const supplier = current?.similarProducts.id(supplierProductId);
          const legacySizeStocks = supplier && !(supplier.sizeStocks || []).length
            ? allocateLegacyStockBySize(supplier.sizes, supplier.stock ?? current.stock)
            : [];
          if (legacySizeStocks.length) {
            await Product.updateOne(
              { _id: productId, similarProducts: { $elemMatch: { _id: supplierProductId, "sizeStocks.0": { $exists: false } } } },
              { $set: { "similarProducts.$.sizeStocks": legacySizeStocks } }
            );
          }
        } else if (!(current?.sizeStocks || []).length) {
          const legacySizeStocks = allocateLegacyStockBySize(current?.sizes, current?.stock);
          if (legacySizeStocks.length) {
            await Product.updateOne(
              { _id: productId, "sizeStocks.0": { $exists: false } },
              { $set: { sizeStocks: legacySizeStocks } }
            );
          }
        }
      }
      let updatedProduct;
      let usedSizeStock = false;
      if (supplierProductId) {
        const hasSupplierSizeStocks = Boolean(size) && await Product.exists({
          _id: productId,
          similarProducts: { $elemMatch: { _id: supplierProductId, "sizeStocks.0": { $exists: true } } },
        });
        if (hasSupplierSizeStocks) {
          updatedProduct = await Product.findOneAndUpdate(
            { _id: productId, similarProducts: { $elemMatch: { _id: supplierProductId, sizeStocks: { $elemMatch: { size, stock: { $gte: quantity } } } } } },
            { $inc: { "similarProducts.$[supplier].stock": -quantity, "similarProducts.$[supplier].sizeStocks.$[sizeStock].stock": -quantity } },
            { returnDocument: "after", arrayFilters: [{ "supplier._id": supplierProductId }, { "sizeStock.size": size, "sizeStock.stock": { $gte: quantity } }] }
          );
          usedSizeStock = true;
        } else {
          updatedProduct = await Product.findOneAndUpdate(
            { _id: productId, similarProducts: { $elemMatch: { _id: supplierProductId, stock: { $gte: quantity } } } },
            { $inc: { "similarProducts.$.stock": -quantity } },
            { returnDocument: "after" }
          );
        }
      } else if (size && await Product.exists({ _id: productId, "sizeStocks.0": { $exists: true } })) {
        updatedProduct = await Product.findOneAndUpdate(
          { _id: productId, sizeStocks: { $elemMatch: { size, stock: { $gte: quantity } } } },
          { $inc: { stock: -quantity, "sizeStocks.$.stock": -quantity } },
          { returnDocument: "after" }
        );
        usedSizeStock = true;
      } else {
        updatedProduct = await Product.findOneAndUpdate(
          { _id: productId, stock: { $gte: quantity } },
          { $inc: { stock: -quantity } },
          { returnDocument: "after" }
        );
      }
      if (!updatedProduct) {
        const currentProduct = await Product.findById(productId).select("name stock similarProducts sizeStocks");
        const supplier = supplierProductId ? currentProduct?.similarProducts.id(supplierProductId) : null;
        const sizeEntry = !supplier && size
          ? (currentProduct?.sizeStocks?.length ? currentProduct.sizeStocks : allocateLegacyStockBySize(currentProduct?.sizes, currentProduct?.stock)).find((entry) => entry.size === size)
          : null;
        const supplierSizeEntry = supplier && size
          ? (supplier.sizeStocks?.length ? supplier.sizeStocks : allocateLegacyStockBySize(supplier.sizes, supplier.stock ?? currentProduct?.stock)).find((entry) => entry.size === size)
          : null;
        const available = supplierSizeEntry
          ? Math.max(0, Number(supplierSizeEntry.stock) || 0)
          : sizeEntry
          ? Math.max(0, Number(sizeEntry.stock) || 0)
          : supplier ? Math.max(0, Number(supplier.stock) || 0) : Math.max(0, Number(currentProduct?.stock) || 0);
        const name = supplier?.name || currentProduct?.name;
        const message = currentProduct
          ? `${name}${size ? ` (${size})` : ""} has only ${available} left in stock. Please update your cart.`
          : "An item in your cart is no longer available. Please update your cart.";
        throw Object.assign(new Error(message), { statusCode: 409 });
      }
      decrementedStock.push({ productId, supplierProductId, size, quantity, usedSizeStock });
      productsByItemKey.set(itemKey, updatedProduct);
    }

    const orders = normalizedItems.map((item) => {
      const productId = String(item.productId);
      const supplierProductId = String(item.supplierProductId || "");
      const size = String(item.size || "").trim();
      const itemKey = `${productId}:${supplierProductId}:${size}`;
      const product = productsByItemKey.get(itemKey);
      const supplier = supplierProductId ? product.similarProducts.id(supplierProductId) : null;
      return new Order({
        productName: supplier?.name || product.name,
        productId,
        supplierProductId,
        quantity: Number(item.quantity),
        price: supplier?.price ?? product.price,
        size: item.size || "",
        userEmail,
        userName: `${shippingInfo.firstName} ${shippingInfo.lastName || ""}`.trim(),
        phone: shippingInfo.phone,
        shippingAddress: shippingInfo,
        shippingMethod: shippingMethod || "standard",
        paymentMethod: paymentMethod || "whatsapp",
        status: "Ordered",
      });
    });

    createdOrderIds = orders.map((order) => order._id);
    await Order.insertMany(orders);
    return res.status(201).json({ message: "Order recorded and stock updated." });
  } catch (err) {
    if (createdOrderIds.length) {
      await Order.deleteMany({ _id: { $in: createdOrderIds } }).catch(() => {});
    }
    for (const { productId, supplierProductId, size, quantity, usedSizeStock } of decrementedStock.reverse()) {
      if (supplierProductId) {
        if (usedSizeStock) {
          await Product.updateOne(
            { _id: productId, "similarProducts._id": supplierProductId },
            { $inc: { "similarProducts.$[supplier].stock": quantity, "similarProducts.$[supplier].sizeStocks.$[sizeStock].stock": quantity } },
            { arrayFilters: [{ "supplier._id": supplierProductId }, { "sizeStock.size": size }] }
          ).catch(() => {});
        } else {
          await Product.updateOne(
            { _id: productId, "similarProducts._id": supplierProductId },
            { $inc: { "similarProducts.$.stock": quantity } }
          ).catch(() => {});
        }
      } else if (usedSizeStock) {
        await Product.updateOne(
          { _id: productId, "sizeStocks.size": size },
          { $inc: { stock: quantity, "sizeStocks.$.stock": quantity } }
        ).catch(() => {});
      } else {
        await Product.updateOne({ _id: productId }, { $inc: { stock: quantity } }).catch(() => {});
      }
    }
    return res.status(err.statusCode || 500).json({ message: err.statusCode ? err.message : "Could not place the order. Please try again." });
  }
});

app.post("/orders", async (req, res) => {
  try {
    const order = await Order.create(req.body);
    res.json(order);
  } catch (err) {
    res.status(500).json({ message: "Failed to create order" });
  }
});

app.get("/orders/:email", async (req, res) => {
  res.json(await Order.find({ userEmail: req.params.email }));
});

// RAZORPAY ENDPOINTS
const recordPaidCheckout = async (razorpayOrderId, razorpayPaymentId) => {
  const session = await mongoose.startSession();
  let orderIds;
  try {
    await session.withTransaction(async () => {
      const checkout = await PaymentCheckout.findOne({ razorpayOrderId }).session(session);
      if (!checkout) throw Object.assign(new Error("Payment checkout not found."), { statusCode: 404 });
      if (checkout.status === "ordered") {
        orderIds = checkout.orderIds;
        return;
      }

      const orders = [];
      for (const item of checkout.items) {
        const product = await Product.findById(item.productId).session(session);
        const selected = item.supplierProductId
          ? product?.similarProducts.id(item.supplierProductId)
          : product;
        if (!selected) throw Object.assign(new Error("A product is no longer available."), { statusCode: 409 });

        const size = item.size || "";
        const stock = Math.max(0, Number(selected.stock ?? product.stock) || 0);
        if (size && !selected.sizeStocks?.length) {
          selected.sizeStocks = allocateLegacyStockBySize(selected.sizes, stock);
        }
        const sizeStock = size
          ? selected.sizeStocks?.find(entry => String(entry.size || "").trim().toLowerCase() === size.toLowerCase())
          : null;
        const available = size ? Number(sizeStock?.stock || 0) : stock;
        if (available < item.quantity || stock < item.quantity) {
          throw Object.assign(new Error("Stock changed after payment. Please contact support."), { statusCode: 409 });
        }
        selected.stock = stock - item.quantity;
        if (sizeStock) sizeStock.stock -= item.quantity;
        await product.save({ session });
        orders.push({
          productName: item.name, productId: item.productId,
          supplierProductId: item.supplierProductId, quantity: item.quantity,
          price: item.price, size, userEmail: checkout.userEmail,
          userName: `${checkout.shippingInfo.firstName} ${checkout.shippingInfo.lastName || ""}`.trim(),
          phone: checkout.shippingInfo.phone, shippingAddress: checkout.shippingInfo,
          shippingMethod: checkout.shippingMethod, paymentMethod: "razorpay",
          razorpayOrderId, razorpayPaymentId, status: "Ordered",
        });
      }
      const saved = await Order.insertMany(orders, { session });
      orderIds = saved.map(order => order._id);
      checkout.orderIds = orderIds;
      checkout.razorpayPaymentId = razorpayPaymentId;
      checkout.status = "ordered";
      await checkout.save({ session });
    });
    return orderIds;
  } finally {
    await session.endSession();
  }
};

app.post("/create-razorpay-order", async (req, res) => {
  let stage = "cart lookup";
  try {
    const { items, shippingMethod = "standard", shippingInfo, userEmail } = req.body;
    if (!Array.isArray(items) || !items.length || shippingMethod !== "standard" ||
        typeof userEmail !== "string" || !userEmail.trim() ||
        !shippingInfo?.firstName?.trim() || !shippingInfo?.address?.trim() || !shippingInfo?.phone?.trim()) {
      return res.status(400).json({ message: "Please provide a cart and valid shipping method." });
    }

    // Match the standard shipping cost shown at checkout.
    let amount = 5000;
    const checkoutItems = [];
    for (const item of items) {
      const quantity = Number(item.quantity);
      const supplierProductId = item.supplierProductId || "";
      if (!mongoose.Types.ObjectId.isValid(item.productId) ||
          (supplierProductId && !mongoose.Types.ObjectId.isValid(supplierProductId)) ||
          !Number.isSafeInteger(quantity) || quantity < 1) {
        return res.status(400).json({ message: "Invalid product or quantity in cart." });
      }
      const product = await Product.findById(item.productId).select("name price similarProducts");
      const selected = supplierProductId ? product?.similarProducts.id(supplierProductId) : product;
      const price = Number(selected?.price);
      if (!selected || !Number.isFinite(price) || price < 0) {
        return res.status(400).json({ message: "An item is no longer available." });
      }
      amount += Math.round(price * 100) * quantity;
      checkoutItems.push({
        productId: String(item.productId), supplierProductId, quantity,
        size: String(item.size || "").trim(), price, name: selected.name,
      });
    }
    if (!Number.isSafeInteger(amount) || amount < 100) {
      return res.status(400).json({ message: "Invalid order amount." });
    }

    stage = "payment provider";
    const instance = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET,
    });

    const options = {
      amount,
      currency: "INR",
      receipt: "receipt_order_" + Date.now(),
    };

    const order = await instance.orders.create(options);
    if (!order) return res.status(500).json({ message: "Could not create payment order." });
    stage = "checkout storage";
    await PaymentCheckout.create({
      razorpayOrderId: order.id, userEmail: userEmail.trim(), shippingInfo,
      shippingMethod, items: checkoutItems, amount,
    });
    res.json({ order, order_id: order.id, amount: order.amount, currency: order.currency, key_id: process.env.RAZORPAY_KEY_ID });
  } catch (error) {
    console.error("Razorpay order creation failed", {
      stage,
      errorType: error?.name || "Error",
      statusCode: error?.statusCode || error?.status,
      code: typeof error?.code === "number" ? error.code : undefined,
    });
    const message = stage === "checkout storage"
      ? "Could not save checkout details. Please try again."
      : stage === "cart lookup"
      ? "Could not load cart details. Please try again."
      : "Could not create payment order with Razorpay. Please try again.";
    res.status(500).json({ message });
  }
});

app.post("/verify-razorpay-payment", async (req, res) => {
  try {
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    } = req.body || {};

    if (
      typeof razorpay_order_id !== "string" || !razorpay_order_id.trim() ||
      typeof razorpay_payment_id !== "string" || !razorpay_payment_id.trim() ||
      typeof razorpay_signature !== "string" || !razorpay_signature.trim()
    ) {
      return res.status(400).json({ message: "Missing payment verification details." });
    }

    const sign = razorpay_order_id + "|" + razorpay_payment_id;
    const expectedSign = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(sign.toString())
      .digest("hex");

    const receivedSigBuf = Buffer.from(razorpay_signature, "utf8");
    const expectedSigBuf = Buffer.from(expectedSign, "utf8");
    const isValidSignature =
      receivedSigBuf.length === expectedSigBuf.length &&
      crypto.timingSafeEqual(receivedSigBuf, expectedSigBuf);

    if (isValidSignature) {
      const orderIds = await recordPaidCheckout(razorpay_order_id, razorpay_payment_id);
      return res.status(200).json({ message: "Payment verified successfully", orderIds });
    } else {
      return res.status(400).json({ message: "Invalid signature sent!" });
    }
  } catch (error) {
    res.status(error.statusCode || 500).json({
      message: error.statusCode ? error.message : "Order recording is pending. Please contact support.",
    });
  }
});

/* ================= REVIEWS ================= */

// GET REVIEWS FOR A PRODUCT
app.get("/reviews/:productId", async (req, res) => {
  try {
    const reviews = await Review.find({ productId: req.params.productId }).sort({ createdAt: -1 });
    res.json(reviews);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch reviews" });
  }
});

// POST A NEW REVIEW
app.post("/reviews", upload.array("images", 5), async (req, res) => {
  try {
    const { productId, userEmail, userName, rating, comment } = req.body;
    
    // Save images if any
    const images = req.files ? req.files.map(file => `/uploads/${file.filename}`) : [];

    // Create review
    const review = await Review.create({
      productId,
      userEmail,
      userName,
      rating: Number(rating),
      comment,
      images
    });

    // Update Product averageRating and ratingCount
    const allReviews = await Review.find({ productId });
    const count = allReviews.length;
    const avg = allReviews.reduce((sum, r) => sum + r.rating, 0) / count;

    await Product.findByIdAndUpdate(productId, {
      averageRating: avg,
      ratingCount: count
    });

    res.json(review);
  } catch (err) {
    console.error("Review Error:", err);
    res.status(500).json({ message: "Failed to submit review" });
  }
});

/* ================= SUPPORT ================= */

// SUBMIT SUPPORT REQUEST
app.post("/support", upload.single("image"), async (req, res) => {
  try {
    const { userEmail, userName, message } = req.body;
    const support = await Support.create({
      userEmail,
      userName,
      message,
      image: req.file ? `/uploads/${req.file.filename}` : "",
    });
    res.json({ message: "Support request submitted", support });
  } catch (err) {
    res.status(500).json({ message: "Failed to submit request" });
  }
});

// GET SUPPORT REQUESTS (ADMIN)
app.get("/admin/support", verifyAdmin, async (req, res) => {
  try {
    const requests = await Support.find().sort({ createdAt: -1 });
    res.json(requests);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch support requests" });
  }
});

// ADMIN REPLY
app.put("/admin/support/:id/reply", verifyAdmin, async (req, res) => {
  try {
    await Support.findByIdAndUpdate(req.params.id, {
      reply: req.body.reply,
      replyAt: new Date(),
    });
    res.json({ message: "Reply sent" });
  } catch (err) {
    res.status(500).json({ message: "Failed to send reply" });
  }
});

// GET USER SUPPORT HISTORY
app.get("/support/history/:email", async (req, res) => {
  try {
    const history = await Support.find({ userEmail: req.params.email }).sort({ createdAt: -1 });
    res.json(history);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch history" });
  }
});

/* ================= ERROR HANDLER ================= */
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({ message: "Image size too large! Maximum allowed size is 10MB per image." });
    }
    return res.status(400).json({ message: `Upload error: ${err.message}` });
  } else if (err) {
    console.error("Unhandled API error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
  next();
});

databaseConnection
  .then(() => {
    console.log("MongoDB Connected");
    app.listen(PORT, "127.0.0.1", () => console.log(`Server running on port ${PORT}`));
  })
  .catch((err) => {
    console.error("MongoDB connection failed:", err.message);
    process.exitCode = 1;
  });

