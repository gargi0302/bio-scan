const express = require("express");
const router = express.Router();
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const cookieParser = require("cookie-parser");
const PDFDocument = require("pdfkit");
const mongoose = require("mongoose");
const Appointment = require("../models/Appointment");
const LabAppointment = require("../models/labAppointment");
const labModel = require("../models/lab");

// Google Calendar helper
const { addCalendarEvent } = require("../calendarService");

router.use(cookieParser());

// Middleware: verify lab token
function verifyLabToken(req, res, next) {
  const token = req.cookies?.labToken;
  if (!token) return res.redirect("/lab/labLogin");

  try {
    const decoded = jwt.verify(token, "shhhhhhhhhh");
    req.lab = decoded;
    next();
  } catch (err) {
    console.error("Invalid token:", err);
    res.redirect("/lab/labLogin");
  }
}

// Register Lab
router.get("/register", (req, res) => res.render("lab/register"));

router.post("/register", async (req, res) => {
  try {
    const hashedPassword = await bcrypt.hash(req.body.password, 10);
    const {
      labname,
      email,
      phone,
      ownerName,
      licenseNumber,
      city,
      pincode,
      servicesOffered,
      address,
    } = req.body;

    const newLab = new labModel({
      labname,
      email,
      password: hashedPassword,
      phone,
      ownerName,
      licenseNumber,
      city,
      pincode,
      servicesOffered: Array.isArray(servicesOffered)
        ? servicesOffered
        : [servicesOffered],
      address,
    });

    await newLab.save();
    res.redirect("/lab/labLogin");
  } catch (err) {
    console.error("Error registering lab:", err);
    res.status(500).send("Error registering lab");
  }
});

// Login Lab
router.get("/labLogin", (req, res) => res.render("lab/labLogin"));

router.post("/labLogin", async (req, res) => {
  try {
    const { email, password } = req.body;
    const lab = await labModel.findOne({ email });
    if (!lab) return res.status(400).send("Lab not found");

    const isPasswordValid = await bcrypt.compare(password, lab.password);
    if (!isPasswordValid) return res.status(400).send("Invalid credentials");

    const token = jwt.sign({ id: lab._id, labname: lab.labname }, "shhhhhhhhhh");
    res.cookie("labToken", token, { httpOnly: true });
    res.redirect("/lab/labdash");
  } catch (err) {
    console.error("Error logging in:", err);
    res.status(500).send("Error logging in");
  }
});

// Lab Dashboard
router.get("/labdash", verifyLabToken, async (req, res) => {
  try {
    const labObjectId = new mongoose.Types.ObjectId(req.lab.id);
    const total = await LabAppointment.countDocuments({ labId: labObjectId });
    const pending = await LabAppointment.countDocuments({
      labId: labObjectId,
      status: "pending",
    });
    const confirmed = await LabAppointment.countDocuments({
      labId: labObjectId,
      status: "accepted",
    });
    const completed = await LabAppointment.countDocuments({
      labId: labObjectId,
      status: "reportGenerated",
    });

    const appointments = await LabAppointment.find({ labId: labObjectId })
      .sort({ date: -1 })
      .limit(10)
      .lean();

    res.render("lab/labdash", {
      labname: req.lab.labname,
      total,
      pending,
      confirmed,
      completed,
      appointments,
    });
  } catch (err) {
    console.error("Error fetching dashboard:", err);
    res.status(500).send("Error fetching dashboard");
  }
});

// Pending Appointments
router.get("/pendingAppointments", verifyLabToken, async (req, res) => {
  try {
    const pending = await LabAppointment.find({
      labId: new mongoose.Types.ObjectId(req.lab.id),
      status: "pending",
    });
    res.render("lab/pendingAppointments", { pendingAppointments: pending });
  } catch (err) {
    console.error("Error fetching pending appointments:", err);
    res.status(500).send("Error fetching pending appointments");
  }
});

// Accept Appointment
router.post("/accept/:id", verifyLabToken, async (req, res) => {
  try {
    const appointment = await LabAppointment.findByIdAndUpdate(
      req.params.id,
      { status: "accepted" },
      { new: true }
    );

    if (!appointment) {
      return res.status(404).send("Appointment not found");
    }

    // Optional sync: update in user-side collection too
    await Appointment.findOneAndUpdate(
      { _id: appointment.originalAppointmentId },
      { status: "accepted" }
    );

    // Try to create Google Calendar event (do not block on failure)
    try {
      // Decide event start time:
      // - If appointment.date exists and is a valid date use that
      // - Else fallback to 2 hours from now
      let start = appointment.date ? new Date(appointment.date) : null;
      if (!start || isNaN(start.getTime())) {
        start = new Date(Date.now() + 2 * 60 * 60 * 1000);
      }
      const end = new Date(start.getTime() + 60 * 60 * 1000); // 1 hour slot

      await addCalendarEvent({
        title: `Lab Test: ${appointment.testType}`,
        location: "BioScan+ Diagnostic Lab",
        description: `Appointment for ${appointment.patientName} (${appointment.gender || "N/A"}, ${appointment.age || "N/A"})`,
        startTime: start.toISOString(),
        endTime: end.toISOString(),
      });

      console.log("Calendar event created (or requested) for appointment:", appointment._id);
    } catch (calErr) {
      console.error("Failed to create Google Calendar event:", calErr);
      // continue without failing the accept flow
    }

    res.redirect("/lab/pendingAppointments");
  } catch (err) {
    console.error("Error accepting appointment:", err);
    res.status(500).send("Error accepting appointment");
  }
});

// Reject Appointment
router.post("/reject/:id", verifyLabToken, async (req, res) => {
  try {
    await LabAppointment.findByIdAndUpdate(req.params.id, {
      status: "rejected",
    });
    res.redirect("/lab/pendingAppointments");
  } catch (err) {
    console.error("Error rejecting appointment:", err);
    res.status(500).send("Error rejecting appointment");
  }
});

// Accepted Appointments
router.get("/acceptedAppointments", verifyLabToken, async (req, res) => {
  try {
    const accepted = await LabAppointment.find({
      labId: req.lab.id,
      status: "accepted",
    });
    res.render("lab/acceptedAppointments", { appointments: accepted });
  } catch (err) {
    console.error("Error fetching accepted appointments:", err);
    res.status(500).send("Error fetching accepted appointments");
  }
});

// Report Field Logic
function getReportFieldsForTest(testType) {
  const fields = {
    "Thyroid Panel — ₹699": [
      { name: "TSH", label: "TSH", unit: "mIU/L", min: 0.4, max: 4.0 },
      { name: "T3", label: "T3", unit: "ng/dL", min: 80, max: 200 },
      { name: "T4", label: "T4", unit: "µg/dL", min: 5, max: 12 },
    ],
    "Sugar (Glucose) Test — ₹299": [
      { name: "Glucose", label: "Glucose", unit: "mg/dL", min: 70, max: 110 },
    ],
    "Diabetes Profile — ₹599": [
      { name: "HbA1c", label: "HbA1c", unit: "%", min: 4, max: 5.6 },
      {
        name: "Fasting Glucose",
        label: "Fasting Glucose",
        unit: "mg/dL",
        min: 70,
        max: 100,
      },
    ],
    "Lipid Profile — ₹499": [
      { name: "LDL", label: "LDL Cholesterol", unit: "mg/dL", min: 0, max: 100 },
      {
        name: "HDL",
        label: "HDL Cholesterol",
        unit: "mg/dL",
        min: 40,
        max: 60,
      },
      {
        name: "Triglycerides",
        label: "Triglycerides",
        unit: "mg/dL",
        min: 0,
        max: 150,
      },
    ],
    "Full Body Checkup — ₹999": [
      { name: "Hemoglobin", label: "Hemoglobin", unit: "g/dL", min: 13, max: 17 },
      { name: "WBC", label: "White Blood Cells", unit: "10^9/L", min: 4, max: 11 },
      { name: "Platelets", label: "Platelets", unit: "10^9/L", min: 150, max: 400 },
    ],
  };
  return fields[testType] || [];
}

function normalizeTestType(testType) {
  const map = {
    thyroid: "Thyroid Panel — ₹699",
    sugar: "Sugar (Glucose) Test — ₹299",
    diabetes: "Diabetes Profile — ₹599",
    lipid: "Lipid Profile — ₹499",
    fullbody: "Full Body Checkup — ₹999",
  };
  return map[testType.toLowerCase()] || testType;
}

// Add Details Page
router.get("/addDetails/:id", verifyLabToken, async (req, res) => {
  try {
    const appointment = await LabAppointment.findById(req.params.id);
    if (!appointment) return res.status(404).send("Appointment not found");

    const normalizedType = normalizeTestType(appointment.testType);
    const reportFields = getReportFieldsForTest(normalizedType);

    res.render("lab/addDetails", { appointment, reportFields });
  } catch (error) {
    console.error("Error loading report details page:", error);
    res.status(500).send("Server error");
  }
});

// Doctor's Note Generator
function generateDoctorsNote(reportArray) {
  const flagged = reportArray.filter((r) => r.status !== "Normal");
  if (flagged.length === 0) {
    return "All test results are within normal range. Maintain a healthy lifestyle and routine checkups.";
  }

  const summaryLines = flagged.map((r) => {
    const direction = r.status === "High" ? "above" : "below";
    return `• ${r.label} is ${direction} the normal range (${r.value} ${r.unit}, expected ${r.min}–${r.max} ${r.unit}).`;
  });

  return `
Some test values require attention:

${summaryLines.join("\n")}

It is advised to consult a physician for further evaluation. This report is for informational purposes and should be interpreted by a qualified medical professional.
  `.trim();
}

// Generate Report
router.post("/addDetails/:id", verifyLabToken, async (req, res) => {
  try {
    const { age, gender, contact, address, ...testValues } = req.body;
    const appointment = await LabAppointment.findById(req.params.id);
    if (!appointment) return res.status(404).send("Appointment not found");

    appointment.age = age;
    appointment.gender = gender;
    appointment.contact = contact;
    appointment.address = address;

    const normalizedType = normalizeTestType(appointment.testType);
    const reportFields = getReportFieldsForTest(normalizedType);

    const structuredReport = reportFields.map((field) => {
      const rawValue = parseFloat(testValues[field.name]);
      let status = "Normal";
      if (rawValue < field.min) status = "Low";
      else if (rawValue > field.max) status = "High";

      return {
        label: field.label,
        value: rawValue,
        unit: field.unit,
        min: field.min,
        max: field.max,
        status,
      };
    });

    const generatedNote = generateDoctorsNote(structuredReport);
    appointment.report = structuredReport;
    appointment.doctorsNote = generatedNote;
    appointment.status = "reportGenerated";

    await appointment.save();
    res.redirect(`/lab/reportGenerated/${appointment._id}`);
  } catch (err) {
    console.error("Error generating report:", err);
    res.status(500).send("Error generating report");
  }
});

// Download PDF Report
router.get("/downloadReport/:id", verifyLabToken, async (req, res) => {
  try {
    const appointment = await LabAppointment.findById(req.params.id).lean();
    if (!appointment || !appointment.report)
      return res.status(404).send("Report not found");

    const doc = new PDFDocument({ size: "A4" });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename=${appointment.patientName || "report"}_Report.pdf`
    );

    doc.pipe(res);
    doc.fontSize(20).text("Diagnosis Report", { align: "center" }).moveDown();
    doc.fontSize(14)
      .text(`Patient Name: ${appointment.patientName || "N/A"}`)
      .text(`Gender: ${appointment.gender || "N/A"}`)
      .text(`Age: ${appointment.age || "N/A"}`)
      .text(`Contact: ${appointment.contact || "N/A"}`)
      .text(`Address: ${appointment.address || "N/A"}`)
      .text(`Test Type: ${appointment.testType || "N/A"}`)
      .moveDown();

    doc.fontSize(14).text("Test Results:", { underline: true }).moveDown();
    appointment.report.forEach((r) => {
      doc
        .fontSize(12)
        .text(
          `${r.label}: ${r.value} ${r.unit} — ${r.status} (Normal Range: ${r.min}–${r.max} ${r.unit})`
        )
        .moveDown(0.5);
    });

    doc.moveDown();
    doc.fontSize(14).text("Doctor's Note:", { underline: true });
    doc
      .fontSize(12)
      .text(appointment.doctorsNote || "No note available.", { align: "left" });

    doc.end();
  } catch (err) {
    console.error("Error downloading report:", err);
    res.status(500).send("Error downloading report");
  }
});

// Report Generated List
router.get("/reportGenerated", verifyLabToken, async (req, res) => {
  try {
    const reports = await LabAppointment.find({
      labId: req.lab.id,
      status: "reportGenerated",
    }).populate("userId").lean();
    res.render("lab/reportGenerated", { reports });
  } catch (err) {
    console.error("Error fetching reports:", err);
    res.status(500).send("Error fetching reports");
  }
});

// Single Generated Report
router.get("/reportGenerated/:id", verifyLabToken, async (req, res) => {
  try {
    const appointment = await LabAppointment.findById(req.params.id);
    if (!appointment)
      return res.status(404).send("Report not found or not generated yet");

    res.render("lab/reportGenerated", { appointment });
  } catch (err) {
    console.error("Error fetching report:", err);
    res.status(500).send("Error loading report");
  }
});

// Logout
router.get("/logout", (req, res) => {
  res.clearCookie("labToken");
  res.redirect("/lab/labLogin");
});

module.exports = router;
