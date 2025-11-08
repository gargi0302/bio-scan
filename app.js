const express = require("express");
const session = require("express-session");
const app = express();
const moment = require("moment");
const mongoose = require("mongoose");
const path = require("path");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const cookieParser = require("cookie-parser");
const { google } = require("googleapis");
require("dotenv").config();


const userModel = require("./models/user");
const labModel = require("./models/lab");
const labAppointment = require("./models/labAppointment");
const labRoutes = require("./routes/labRoutes");

const fetch = (...args) => import("node-fetch").then(({ default: fetch }) => fetch(...args));

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, "public")));
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

app.use(
  session({
    secret: "bioscan_secret",
    resave: false,
    saveUninitialized: false,
  })
);

app.use("/lab", labRoutes);

// MongoDB Connection
mongoose
  .connect("mongodb://127.0.0.1:27017/testuserdb")
  .then(() => console.log("Mongoose connected successfully"))
  .catch((err) => console.error("Mongoose connection error:", err));
// JWT Middleware
function isLoggedIn(req, res, next) {
  const token = req.cookies.token;
  if (!token) return res.redirect("/login");

  try {
    const decoded = jwt.verify(token, "shhhhhhhhhh");
    req.user = decoded;
    next();
  } catch (err) {
    console.error("JWT verification failed:", err);
    res.redirect("/login");
  }
}
// Home Page
app.get("/", (req, res) => res.render("index"));
// Signup
app.post("/create", async (req, res) => {
  try {
    const boolify = (val) => val === "True";
    const userData = {
      name: req.body.name,
      email: req.body.email,
      password: await bcrypt.hash(req.body.password, 12),
      age: req.body.age,
      phonenumber: req.body.phonenumber,
      gender: req.body.gender,
      bloodgrp: req.body.bloodgrp,
      pastdiseasehistory: boolify(req.body.pastdiseasehistory),
      pastdiseasedetails: req.body.pastdiseasedetails,
      allergies: boolify(req.body.allergies),
      allergydetails: req.body.allergydetails,
      mobility: req.body.mobility,
      dietaryrestrictions: boolify(req.body.dietaryrestrictions),
      address: req.body.address,
    };
    const user = await userModel.create(userData);
    res.render("success", { name: user.name });
  } catch (err) {
    console.error("Error creating user:", err);
    res.status(500).send("Error creating user");
  }
});
// Login
app.get("/login", (req, res) => res.render("login"));

app.post("/login", async (req, res) => {
  const user = await userModel.findOne({ email: req.body.email });
  if (!user) return res.send("User not found");

  const match = await bcrypt.compare(req.body.password, user.password);
  if (!match) return res.send("Incorrect password");

  const token = jwt.sign({ email: user.email }, "shhhhhhhhhh");
  res.cookie("token", token);
  res.redirect("/dashboard");
});
// Dashboard
app.get("/dashboard", isLoggedIn, async (req, res) => {
  try {
    const user = await userModel.findOne({ email: req.user.email });
    if (!user) return res.redirect("/login");

    const upcomingAppointment = await labAppointment
      .findOne({ userId: user._id, status: { $in: ["pending", "accepted"] } })
      .sort({ date: 1 })
      .lean();

    const latestReport = await labAppointment
      .findOne({
        $or: [
          { userId: user._id },
          { patientName: user.name },
          { patientName: "N/A" },
        ],
        status: "reportGenerated",
      })
      .populate("labId")
      .sort({ date: -1 })
      .lean();

    const healthTips = [
      "Drink a glass of water right after waking up.",
      "Exercise 30 minutes daily.",
      "Sleep at least 7 hours every night.",
      "Limit sugary drinks and stay hydrated.",
      "Spend 10 minutes in sunlight for Vitamin D.",
      "Eat more whole foods and fewer processed items.",
    ];
    const randomTip = healthTips[Math.floor(Math.random() * healthTips.length)];

    res.render("dashboard", { user, upcomingAppointment, latestReport, randomTip });
  } catch (err) {
    console.error("Error loading dashboard:", err);
    res.status(500).send("Error loading dashboard");
  }
});
// Book Appointment Page
app.get("/bookAppointment", isLoggedIn, async (req, res) => {
  try {
    const user = await userModel.findOne({ email: req.user.email });
    const labs = await labModel.find();

    if (!labs || labs.length === 0) {
      console.warn("No labs found in database — rendering booking page safely");
      return res.render("bookAppointment", { user, labs: [], error: null });
    }

    res.render("bookAppointment", { user, labs, error: null });
  } catch (err) {
    console.error("Error loading booking page:", err);
    res.status(500).send("Error loading booking page");
  }
});
// Handle Appointment Booking
app.post("/bookAppointment", isLoggedIn, async (req, res) => {
  console.log("Received appointment booking request:", req.body);

  const priceMap = {
    thyroid: 699,
    sugar: 299,
    diabetes: 599,
    lipid: 499,
    "full-body": 999,
  };

  try {
    const user = await userModel.findOne({ email: req.user.email });
    if (!user)
      return res.status(400).json({ success: false, error: "User not found" });

    const selectedLab = await labModel.findById(req.body.labId);
    if (!selectedLab)
      return res.status(400).json({ success: false, error: "Lab not found" });

    const newAppointment = new labAppointment({
      userId: user._id,
      labId: req.body.labId,
      patientName: user.name,
      gender: user.gender || "N/A",
      age: user.age || 0,
      contact: user.phonenumber || "N/A",
      address: user.address || "N/A",
      testType: req.body.testType,
      slot: req.body.slot,
      amount:
        req.body.price ||
        priceMap[req.body.testType.toLowerCase()] ||
        0,
      status: "pending",
      date: req.body.appointmentDate
        ? new Date(req.body.appointmentDate)
        : new Date(),
    });

    await newAppointment.save();

    console.log("Appointment saved successfully:", newAppointment._id);
    res.status(200).json({ success: true });
  } catch (err) {
    console.error("Error booking appointment:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});
// Upcoming Appointments
app.get("/upcomingAppointment", isLoggedIn, async (req, res) => {
  try {
    const user = await userModel.findOne({ email: req.user.email });
    if (!user) return res.redirect("/login");

    const appointments = await labAppointment
      .find({ userId: user._id, status: { $in: ["pending", "accepted"] } })
      .populate("labId")
      .sort({ date: 1 })
      .lean();

    res.render("upcomingAppointment", { user, appointments: appointments || [] });
  } catch (err) {
    console.error("Error loading upcomingAppointment:", err);
    res.status(500).send("Error loading upcoming appointments page");
  }
});
// View Reports
app.get("/viewReport", isLoggedIn, async (req, res) => {
  try {
    const user = await userModel.findOne({ email: req.user.email });
    if (!user) return res.redirect("/login");

    const reports = await labAppointment
      .find({
        $or: [
          { userId: user._id },
          { patientName: user.name },
          { patientName: "N/A" },
        ],
        status: "reportGenerated",
      })
      .populate("labId")
      .sort({ date: -1 })
      .lean();

    res.render("viewReport", { user, reports });
  } catch (err) {
    console.error("Error loading reports:", err);
    res.status(500).send("Error loading reports");
  }
});
// Profile
app.get("/profile", isLoggedIn, async (req, res) => {
  try {
    const user = await userModel.findOne({ email: req.user.email });
    if (!user) return res.redirect("/login");

    const appointments = await labAppointment
      .find({ userId: user._id })
      .populate("labId", "labname")
      .sort({ date: -1 })
      .lean();

    const latestReport =
      appointments.find((a) => a.status === "reportGenerated") || null;

    const transactions = appointments.map((a) => ({
      testType: a.testType,
      amount: a.amount || 0,
    }));

    res.render("profile", {
      user,
      appointments,
      reports: appointments,
      latestReport,
      transactions,
    });
  } catch (err) {
    console.error("Error loading profile:", err);
    res.status(500).send("Error loading profile");
  }
});
// Find Doctors (Dummy Google Maps API)
const cityCoordinates = {
  Mumbai: { lat: 19.076, lng: 72.8777 },
  Pune: { lat: 18.5204, lng: 73.8567 },
  Nagpur: { lat: 21.1458, lng: 79.0882 },
  Thane: { lat: 19.2183, lng: 72.9781 },
  Nashik: { lat: 19.9975, lng: 73.7898 },
  Aurangabad: { lat: 19.8762, lng: 75.3433 },
  Akola: { lat: 20.7059, lng: 77.0219 },
};

app.get("/findDoctors", isLoggedIn, async (req, res) => {
  const user = await userModel.findOne({ email: req.user.email });
  res.render("findDoctors", {
    user,
    googleApiKey: process.env.GOOGLE_MAPS_API_KEY,
  });
});

app.get("/api/doctors", async (req, res) => {
  try {
    const { city = "Thane" } = req.query;
    const coords = cityCoordinates[city] || cityCoordinates["Thane"];

    function randomNearby(lat, lng, offset = 0.02) {
      const rLat = lat + (Math.random() - 0.5) * offset;
      const rLng = lng + (Math.random() - 0.5) * offset;
      return { lat: rLat, lng: rLng };
    }

    const specialties = [
      "Cardiologist",
      "Dermatologist",
      "Pediatrician",
      "Orthopedic Surgeon",
      "General Physician",
      "Neurologist",
      "ENT Specialist",
      "Dentist",
      "Gynecologist",
      "Psychiatrist",
    ];

    const doctors = Array.from({ length: 8 }).map((_, i) => {
      const loc = randomNearby(coords.lat, coords.lng);
      return {
        name: `Dr. ${["Ananya", "Karan", "Meera", "Rohit", "Isha", "Vikram", "Tanya", "Amit"][i]} ${
          ["Patel", "Sharma", "Desai", "Menon", "Bhatia", "Joshi", "Kapoor", "Iyer"][i]
        }`,
        specialty: specialties[Math.floor(Math.random() * specialties.length)],
        address: `Clinic No. ${Math.floor(Math.random() * 90) + 10}, ${city}, Maharashtra`,
        rating: (4 + Math.random()).toFixed(1),
        openHours: Math.random() > 0.5 ? "Open till 10 PM" : "Open 24 hours",
        location: loc,
      };
    });

    res.json({ city, doctors });
  } catch (err) {
    console.error("Error generating doctor data:", err);
    res.status(500).json({ error: "Failed to generate doctors" });
  }
});
// Google Calendar Routes
const { authorize } = require("./calendarService");

app.get("/google/auth", async (req, res) => {
  try {
    await authorize();
    res.send(`
      <h2>Check your terminal for the Google Authorization URL</h2>
      <p>Click it, allow access, then visit:</p>
      <b>http://localhost:3001/google/callback?code=YOUR_CODE_HERE</b>
    `);
  } catch (err) {
    console.error("Error in /google/auth:", err);
    res.status(500).send("Error starting Google authorization");
  }
});

app.get("/google/callback", async (req, res) => {
  try {
    const { code } = req.query;
    if (!code) return res.send("No authorization code found");
    await authorize(code);
    res.send("<h2>Google Calendar access granted!</h2>");
  } catch (err) {
    console.error("Error handling Google callback:", err);
    res.status(500).send("Error completing Google authorization");
  }
});
// Logout
app.get("/logout", (req, res) => {
  try {
    res.clearCookie("token");
    if (req.session) {
      req.session.destroy((err) => {
        if (err) console.error("Error destroying session:", err);
        return res.redirect("/login");
      });
    } else {
      return res.redirect("/login");
    }
  } catch (err) {
    console.error("Error during logout:", err);
    return res.redirect("/login");
  }
});
// Start Server
app.listen(3001, () => console.log("Server running on http://localhost:3001"));
