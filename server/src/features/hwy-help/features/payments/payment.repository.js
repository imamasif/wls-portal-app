import { PaymentModel } from "./payment.model.js";

export const paymentRepository = {
  async create(data) {
    return PaymentModel.create(data);
  },

  async findBySosCode(sosCode) {
    return PaymentModel.findOne({ sosCode }).sort({ createdAt: -1 });
  },

  async findAll(filter = {}) {
    return PaymentModel.find(filter).sort({ createdAt: -1 });
  },

  async findBySosCodes(sosCodes) {
    return PaymentModel.find({ sosCode: { $in: sosCodes } }).sort({ createdAt: -1 });
  },
};
