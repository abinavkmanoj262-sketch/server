require("dotenv").config();
const dns = require("dns");
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");

const server = express();
const PORT = process.env.PORT || 3001;
const DB_URI = process.env.DB;

dns.setServers(["192.168.1.1", "8.8.8.8", "1.1.1.1"]);

// Middleware
server.use(cors());
server.use(express.json());

// Schema Definition
const userSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    salary: { type: Number, required: true, min: 0 },
  },
  { timestamps: true },
);

const User = mongoose.model("User", userSchema);

function isValidUserPayload({ username, email, salary }) {
  return (
    typeof username === "string" &&
    username.trim() &&
    typeof email === "string" &&
    email.trim() &&
    salary !== undefined &&
    salary !== null &&
    salary !== "" &&
    !Number.isNaN(Number(salary))
  );
}

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

function isDatabaseConnected() {
  return mongoose.connection.readyState === 1;
}

function requireDatabase(req, res, next) {
  if (!isDatabaseConnected()) {
    return res.status(503).json({
      error: "Database is not connected",
      message: "Check your MongoDB Atlas network access, internet connection, and DB URI.",
    });
  }

  next();
}

// --- ROUTES ---

// Root
server.get("/", (req, res) => {
  res.status(200).send("<h1>SERVER STARTED</h1>");
});

server.get("/health", (req, res) => {
  res.status(200).json({
    status: "ok",
    database: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
  });
});

async function addUser(req, res) {
  const { username, email, salary } = req.body;

  if (!isValidUserPayload(req.body)) {
    return res.status(400).json({ error: "username, email, and salary are required" });
  }

  try {
    const existinguser = await User.findOne({ email });
    if (existinguser) {
      return res.status(409).json({ message: "User already exists" });
    }

    const newUser = await User.create({ username, email, salary: Number(salary) });
    res.status(201).json(newUser);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ message: "User already exists" });
    }

    res.status(500).json({ error: "Internal Server Error" });
  }
}

// Add User
server.post("/add", requireDatabase, addUser);
server.post("/users", requireDatabase, addUser);

// User List
server.get("/users", requireDatabase, async (req, res) => {
  try {
    const allusers = await User.find().sort({ createdAt: -1 });
    res.status(200).json(allusers);
  } catch (err) {
    res.status(500).json({ error: "Internal Server Error" });
  }
});

// User Edit
server.put("/users/:id", requireDatabase, async (req, res) => {
  const { username, email, salary } = req.body;
  const { id } = req.params;

  if (!isValidObjectId(id)) {
    return res.status(400).json({ error: "Invalid user id" });
  }

  if (!isValidUserPayload(req.body)) {
    return res.status(400).json({ error: "username, email, and salary are required" });
  }

  try {
    const updateuser = await User.findByIdAndUpdate(
      id,
      { username, email, salary: Number(salary) },
      { new: true, runValidators: true, context: "query" },
    );

    if (!updateuser) return res.status(404).json({ error: "User not found" });
    res.status(200).json(updateuser);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ message: "User already exists" });
    }

    res.status(500).json({ error: "Internal Server Error" });
  }
});

// User Delete
server.delete("/users/:id", requireDatabase, async (req, res) => {
  const { id } = req.params;

  if (!isValidObjectId(id)) {
    return res.status(400).json({ error: "Invalid user id" });
  }

  try {
    const removeuser = await User.findByIdAndDelete(id);
    if (!removeuser) return res.status(404).json({ error: "User not found" });
    res.status(200).json(removeuser);
  } catch (err) {
    res.status(500).json({ error: "Internal Server Error" });
  }
});

async function connectDatabase() {
  if (!DB_URI) {
    console.error("Missing DB value in .env. Server started without database.");
    return;
  }

  try {
    await mongoose.connect(DB_URI, {
      serverSelectionTimeoutMS: 5000,
    });
    console.log("DB connection success");
  } catch (err) {
    console.error("DB connection failed");
    console.error(err.message);
    console.error("Server is still running. Fix MongoDB and restart nodemon.");
  }
}

server.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});

connectDatabase();
