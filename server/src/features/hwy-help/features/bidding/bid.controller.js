import { bidUseCase } from "./bid.usecase.js";

export const bidController = {
  async listBySos(req, res, next) {
    try {
      const result = await bidUseCase.listBySos(req.params.sosCode);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async submit(req, res, next) {
    try {
      const result = await bidUseCase.submitBid(req.validated.body);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  },

  async requestOffers(req, res, next) {
    try {
      const result = await bidUseCase.requestNearbyOffers(req.params.sosCode);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  },

  async commit(req, res, next) {
    try {
      const result = await bidUseCase.commitAndLockBid(req.params.bidCode);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async counter(req, res, next) {
    try {
      const result = await bidUseCase.proposeCounter(req.params.bidCode, req.validated.body);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async respondCounter(req, res, next) {
    try {
      const result = await bidUseCase.respondToCounter(req.params.bidCode, req.validated.body);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },

  async updatePrice(req, res, next) {
    try {
      const result = await bidUseCase.updateBidPrice(req.params.bidCode, req.validated.body);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
};
