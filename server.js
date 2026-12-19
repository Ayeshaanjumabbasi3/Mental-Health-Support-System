const express = require("express");
const path = require("node:path");
const { rateLimit } = require("express-rate-limit");
const db = require("./config/db");
const auth = require("./middleware/jwtAuth");
const app = express();
const root = path.join(__dirname, "public");
const page = (file) => (req, res) => res.sendFile(path.join(root, file));
const limit = (max) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Too many requests. Please try again in 15 minutes." },
  });

app.disable("x-powered-by");
app.use((req, res, next) => {
  res.set({
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy":
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'",
  });
  next();
});
app.use("/api", (req, res, next) => {
  if (
    ["POST", "PUT", "DELETE", "PATCH"].includes(req.method) &&
    (!req.is("application/json") || req.get("Sec-Fetch-Site") === "cross-site")
  ) {
    return res.status(415).json({ message: "Use same-site JSON requests." });
  }
  next();
});
app.use(express.json({ limit: "32kb" }));
app.use(["/api/login", "/api/signup"], limit(30));
app.use("/api", require("./routes/userRoutes"));
app.post("/api/contact", auth, limit(5), require("./controllers/contactUsController").handleContactForm);
app.use("/api/mental", require("./routes/mhMoodRoutes"));
app.use("/api/mental", require("./routes/mhAssessmentRoutes"));
app.use("/api/mental/practice", auth, require("./routes/practice").practiceRouter(db));
app.use("/api/mental", require("./routes/reflectionRoutes"));
app.use("/api", (req, res) => res.status(404).json({ message: "Unknown endpoint." }));

app.use("/assets", express.static(path.join(root, "assets")));
app.use("/hub", express.static(path.join(root, "hub"), { index: false }));
app.get("/", page("html/welcomePage.html"));
app.get("/registration", page("html/registration.html"));
app.get(
  [
    "/dashboard",
    "/practice",
    "/mental/mood",
    "/mental/assessments",
    "/contactUs",
    "/journal",
    "/goals",
    "/breathing",
    "/resources",
    "/sounds",
    "/profile",
    "/courses",
    "/appointment",
    "/articles",
    "/support",
    "/chatbot",
    "/settings",
    "/crisis",
  ],
  auth,
  page("html/hub.html"),
);
app.get(
  "/adminDashboard",
  auth,
  (req, res, next) => {
    if (req.user.role === "User") return res.redirect("/dashboard");
    next();
  },
  page("html/hub.html"),
);

// Keep bookmarks working without exposing the unprotected prototype files.
const aliases = {
  index: "/",
  home: "/dashboard",
  login: "/registration",
  signin: "/registration",
  signup: "/registration?signup",
  moodtracking: "/mental/mood",
  assessment: "/mental/assessments",
  therapist: "/adminDashboard",
};
for (const key of [
  "dashboard",
  "journal",
  "goals",
  "breathing",
  "sounds",
  "profile",
  "courses",
  "appointment",
  "articles",
  "support",
  "chatbot",
  "settings",
  "crisis",
])
  aliases[key] = "/" + key;
for (const [file, target] of Object.entries(aliases))
  app.get("/" + file + ".html", (req, res) => res.redirect(target));
app.get("/favicon.ico", (req, res) => res.status(204).end());
app.use((req, res) => res.status(404).send("Page not found"));
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = [400, 413, 415].includes(err.status) ? err.status : 500;
  console.error("Request error", err.code || err.type || status);
  res
    .status(status)
    .json({
      message: status === 500 ? "Unable to complete the request. Try again later." : "Invalid request.",
    });
});

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  db.query("SELECT 1 FROM HubSession LIMIT 1")
    .then(() => {
      app.listen(port, () => console.log("MindWell Hub running on port " + port));
    })
    .catch((error) => {
      console.error("Check DB settings and run db script.sql before starting.", error.code);
      process.exitCode = 1;
      db.end();
    });
}
module.exports = app;
