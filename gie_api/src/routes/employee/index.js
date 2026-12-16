import { Router } from "express";
import profileRoutes from "./profile.js";
import congesRoutes from "./conges.js";
import bulletinsRoutes from "./bulletins.js";
import notificationsRoutes from "./notifications.js";

const router = Router();

router.use("/me", profileRoutes);
router.use("/conges", congesRoutes);
router.use("/bulletins", bulletinsRoutes);
router.use("/notifications", notificationsRoutes);

export default router;
