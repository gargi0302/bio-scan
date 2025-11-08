const express = require("express");
const router = express.Router();
const appointmentModel = require("../models/appointmentModel");
const labModel = require("../models/lab");
const userModel = require("../models/user");

// ✅ BOOK APPOINTMENT
router.post("/book", async (req, res) => {
  try {
    const { userId, labId, testType } = req.body;

    // Fetch user and lab details
    const user = await userModel.findById(userId);
    const lab = await labModel.findById(labId);
    if (!user || !lab)
      return res.status(400).json({ message: "Invalid user or lab" });

    const priceMap = { sugar: 399, thyroid: 599, lipid: 799 };
    const newAppointment = await appointmentModel.create({
      userId,
      labId,
      patientName: user.name,
      gender: user.gender || "N/A",
      age: user.age || 0,
      contact: user.phonenumber || "N/A",
      address: user.address || "N/A",
      testType,
      amount: priceMap[testType.toLowerCase()] || 0,
      status: "pending",
    });

    console.log("✅ Appointment booked successfully:", newAppointment);
    res.status(200).json({ message: "Appointment booked successfully!" });
  } catch (err) {
    console.error("❌ Error booking appointment:", err);
    res.status(500).json({ message: "Error booking appointment" });
  }
});

// ✅ GET USER APPOINTMENTS (for profile page)
router.get("/user/:userId", async (req, res) => {
  try {
    const appointments = await appointmentModel
      .find({ userId: req.params.userId })
      .populate("labId", "name")
      .sort({ date: -1 });
    res.json(appointments);
  } catch (err) {
    console.error("❌ Error fetching user appointments:", err);
    res.status(500).json({ message: "Error fetching user appointments" });
  }
});

// ✅ GET LAB APPOINTMENTS (for lab dashboard)
router.get("/lab/:labId", async (req, res) => {
  try {
    const appointments = await appointmentModel
      .find({ labId: req.params.labId })
      .populate("userId", "name email phonenumber")
      .sort({ date: -1 });
    res.json(appointments);
  } catch (err) {
    console.error("❌ Error fetching lab appointments:", err);
    res.status(500).json({ message: "Error fetching lab appointments" });
  }
});

module.exports = router;
