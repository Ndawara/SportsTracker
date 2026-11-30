const express = require("express");
const mongoose = require("mongoose");
const path = require("path");
require("dotenv").config();

const teamRoutes = require("./routes/teamRoutes");

const app = express();
const port = process.env.PORT || 5000;

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, "public")));

mongoose.connect(process.env.MONGO_CONNECTION_STRING)
    .then(() => console.log("Connected to MongoDB"))
    .catch((err) => console.error("MongoDB connection error:", err));

app.use("/", teamRoutes);

app.listen(port, () => {
    console.log(`Server running on http://localhost:${port}`);
});