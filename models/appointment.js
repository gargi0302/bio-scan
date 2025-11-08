const mongoose = require("mongoose");

const appointmentSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "user",
    required: true,
  },
  labId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "lab",
    required: true,
  },
  patientName: { type: String, required: true },
  gender: {
  type: String,
  enum: ["Male", "Female", "Other", "male", "female", "other"],
  default: "Other",
},

  age: { type: Number, default: 0 },
  contact: { type: String, default: "N/A" },
  address: { type: String, default: "N/A" },
  testType: { type: String, required: true },
  slot: { type: String, default: "Morning" },
  amount: { type: Number, default: 0 },
  status: {
    type: String,
    enum: ["pending", "accepted", "completed", "reportGenerated", "rejected"],
    default: "pending",
  },
  report: { type: Array, default: [] },
  date: { type: Date, default: Date.now },
});

// ✅ Safe export to prevent OverwriteModelError
module.exports = mongoose.models.appointment || mongoose.model("appointment", appointmentSchema);
