import { TowBidModel } from "./bid.model.js";

export const bidRepository = {
  async findBySosCode(sosCode) {
    return TowBidModel.find({ sosCode }).sort({ bidPrice: 1, etaMinutes: 1 });
  },

  async findBySosCodes(sosCodes) {
    return TowBidModel.find({ sosCode: { $in: sosCodes } }).sort({ bidPrice: 1 });
  },

  async findByCode(bidCode) {
    return TowBidModel.findOne({ bidCode });
  },

  async create(data) {
    return TowBidModel.create(data);
  },

  async updateByCode(bidCode, updates) {
    return TowBidModel.findOneAndUpdate({ bidCode }, updates, { new: true });
  },

  async markBidAcceptedAndRejectOthers(sosCode, winningBidCode) {
    await TowBidModel.updateMany(
      { sosCode, bidCode: { $ne: winningBidCode } },
      { $set: { status: "NOT_SELECTED" } }
    );
    return TowBidModel.findOneAndUpdate(
      { bidCode: winningBidCode },
      { $set: { status: "ACCEPTED", negotiationStatus: "AGREED" } },
      { new: true }
    );
  },
};
