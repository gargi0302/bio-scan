const fs = require("fs");
const path = require("path");
const { google } = require("googleapis");

const SCOPES = ["https://www.googleapis.com/auth/calendar"];
const CREDENTIALS_PATH = path.join(__dirname, "credentials.json");
const TOKEN_PATH = path.join(__dirname, "token.json");

function loadCredentials() {
  if (!fs.existsSync(CREDENTIALS_PATH)) {
    throw new Error("❌ Missing credentials.json file in your project folder.");
  }
  return JSON.parse(fs.readFileSync(CREDENTIALS_PATH, "utf-8"));
}

// If 'code' is passed → exchange it for a token, else show auth URL
async function authorize(code) {
  const credentials = loadCredentials();
  const data = credentials.installed || credentials.web;
const { client_secret, client_id, redirect_uris } = data;

  const oAuth2Client = new google.auth.OAuth2(client_id, client_secret, redirect_uris[0]);

  // If no code → show auth URL
  if (!code) {
    const authUrl = oAuth2Client.generateAuthUrl({
      access_type: "offline",
      scope: SCOPES,
    });
    console.log("\n📢 Authorize this app by visiting this URL:\n", authUrl, "\n");
    return oAuth2Client;
  }

  // Exchange code for tokens
  const { tokens } = await oAuth2Client.getToken(code);
  oAuth2Client.setCredentials(tokens);
  fs.writeFileSync(TOKEN_PATH, JSON.stringify(tokens));
  console.log("✅ Token stored to", TOKEN_PATH);
  return oAuth2Client;
}

// Add event to Google Calendar
async function addCalendarEvent(eventData) {
  const fs = require("fs");
  const { google } = require("googleapis");
  const TOKEN_PATH = path.join(__dirname, "token.json");

  // Load stored token
  if (!fs.existsSync(TOKEN_PATH)) throw new Error("❌ Missing token.json. Please reauthorize Google Calendar.");

  const credentials = JSON.parse(fs.readFileSync(path.join(__dirname, "credentials.json"), "utf8"));
  const data = credentials.installed || credentials.web;
  const { client_secret, client_id, redirect_uris } = data;

  const token = JSON.parse(fs.readFileSync(TOKEN_PATH, "utf8"));
  const oAuth2Client = new google.auth.OAuth2(client_id, client_secret, redirect_uris[0]);
  oAuth2Client.setCredentials(token);

  const calendar = google.calendar({ version: "v3", auth: oAuth2Client });

  // Event structure
  const event = {
    summary: eventData.title,
    location: eventData.location || "BioScan+ Diagnostic Center",
    description: eventData.description || "Medical test appointment from BioScan+",
    start: {
      dateTime: eventData.startTime,
      timeZone: "Asia/Kolkata",
    },
    end: {
      dateTime: eventData.endTime,
      timeZone: "Asia/Kolkata",
    },
  };

  // Insert event into the user's primary calendar
  const response = await calendar.events.insert({
    calendarId: "primary",
    resource: event,
  });

  console.log("✅ Event created on Google Calendar:", response.data.htmlLink);
  return response.data;
}

module.exports = { authorize, addCalendarEvent };


module.exports = { authorize };
