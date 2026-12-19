import { Router } from "express";
import { validate } from "../../shared/validate.js";
import { bidController } from "./bid.controller.js";
import {
  counterBidSchema,
  respondCounterSchema,
  submitBidSchema,
  updateBidPriceSchema,
} from "./bid.schema.js";

const router = Router();

router.get("/sos/:sosCode", bidController.listBySos);
router.post("/sos/:sosCode/request-offers", bidController.requestOffers);
router.post("/", validate(submitBidSchema, "body"), bidController.submit);
router.post("/:bidCode/commit", bidController.commit);
router.post("/:bidCode/counter", validate(counterBidSchema, "body"), bidController.counter);
router.post(
  "/:bidCode/respond-counter",
  validate(respondCounterSchema, "body"),
  bidController.respondCounter
);
router.patch("/:bidCode/price", validate(updateBidPriceSchema, "body"), bidController.updatePrice);

export default router;
