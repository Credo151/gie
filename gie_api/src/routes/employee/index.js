import { Router } from "express";
import profileRoutes from "./profile.js";
import congesRoutes from "./conges.js";
import bulletinsRoutes from "./bulletins.js";

const router = Router();

router.use("/me", profileRoutes);
router.use("/conges", congesRoutes);
router.use("/bulletins", bulletinsRoutes);

export default router;
