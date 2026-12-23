import express from "express";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { verifyToken, requireRole } from "../middlewares/auth.js";

const router = express.Router();

const generateToken = (user) =>
  jwt.sign({ id: user._id, email: user.email, role: user.role }, process.env.JWT_SECRET, { expiresIn: "7d" });

const isText = (...values) => values.every(v => typeof v === "string" && v.trim() !== "");

// POST /api/auth/register — réservé aux admins connectés
router.post("/register", verifyToken, requireRole("admin"), async (req, res) => {
  try {
    const { name, email, password, role } = req.body;
    if (!isText(name, email, password))
      return res.status(400).json({ message: "Tous les champs sont requis." });

    if (await User.findOne({ email }))
      return res.status(400).json({ message: "Email déjà utilisé." });

    const assignedRole = role === "admin" ? "admin" : "receptionniste";
    await User.create({ name, email, password, role: assignedRole });

    res.status(201).json({ message: "Compte créé avec succès." });
  } catch (err) {
    console.error("Erreur register:", err);
    res.status(500).json({ message: "Erreur serveur." });
  }
});

// POST /api/auth/login
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!isText(email, password))
      return res.status(400).json({ message: "Email et mot de passe requis." });

    const user = await User.findOne({ email });
    // Même message dans les deux cas : on ne révèle pas quels emails existent
    if (!user || !(await user.comparePassword(password)))
      return res.status(401).json({ message: "Email ou mot de passe incorrect." });

    res.json({
      token: generateToken(user),
      user: { id: user._id, name: user.name, email: user.email, role: user.role },
    });
  } catch (err) {
    console.error("Erreur login:", err);
    res.status(500).json({ message: "Erreur serveur." });
  }
});

export default router;