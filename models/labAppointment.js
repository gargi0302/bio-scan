const mongoose = require("mongoose");

const LabAppointmentSchema = new mongoose.Schema({
  // Basic patient info
  patientName: {
    type: String,
    default: "N/A",
  },
  gender: {
  type: String,
  enum: ["Male", "Female", "Other", "male", "female", "other"],
  default: "Other",
},
  age: Number,
  contact: String,
  address: String,

  // Test details
  testType: {
    type: String,
    required: true,
  },
  status: {
    type: String,
    enum: ["pending", "accepted", "rejected", "reportGenerated"],
    default: "pending",
  },
  date: {
    type: Date,
    default: Date.now,
  },

  // References
  labId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Lab",
    required: true,
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
  },
  originalAppointmentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Appointment",
  },

  // Test report data
  report: [
    {
      label: String,
      value: Number,
      unit: String,
      min: Number,
      max: Number,
      status: {
        type: String,
        enum: ["Low", "Normal", "High"],
        default: "Normal",
      },
    },
  ],

  // Doctor's note
  doctorsNote: {
    type: String,
    default: "",
  },
});

module.exports =
  mongoose.models.LabAppointment ||
  mongoose.model("LabAppointment", LabAppointmentSchema);
