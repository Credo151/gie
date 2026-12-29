import { Router } from "express";
import profileRoutes from "./profile.js";
import entrepriseRoutes from "./entreprise.js";
import congesRoutes from "./conges.js";
import bulletinsRoutes from "./bulletins.js";
import notificationsRoutes from "./notifications.js";
import projetsRoutes from "./projets.js";
import assignmentsRoutes from "./assignments.js";

const router = Router();

router.use("/me", profileRoutes);
router.use("/entreprise", entrepriseRoutes);
router.use("/conges", congesRoutes);
router.use("/bulletins", bulletinsRoutes);
router.use("/notifications", notificationsRoutes);
router.use("/projets", projetsRoutes);
router.use("/assignments", assignmentsRoutes);

export default router;
