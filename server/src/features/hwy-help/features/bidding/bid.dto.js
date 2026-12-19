export function computeMarketSummary(bids) {
  if (!bids.length) {
    return {
      totalBids: 0,
      lowestBid: null,
      averageBid: null,
      highestBid: null,
      fastestEta: null,
    };
  }
  const prices = bids.map((b) => Number(b.bidPrice));
  const lowestBid = Math.min(...prices);
  const highestBid = Math.max(...prices);
  const averageBid = Number((prices.reduce((acc, p) => acc + p, 0) / prices.length).toFixed(2));
  const fastestEta = Math.min(...bids.map((b) => Number(b.etaMinutes)));
  return {
    totalBids: bids.length,
    lowestBid,
    averageBid,
    highestBid,
    fastestEta,
  };
}

export function buildBidListResponse(sosCode, bids) {
  const marketSummary = computeMarketSummary(bids);
  return {
    success: true,
    sosCode,
    totalBids: bids.length,
    lowestPrice: marketSummary.lowestBid,
    averagePrice: marketSummary.averageBid,
    highestPrice: marketSummary.highestBid,
    fastestEta: marketSummary.fastestEta,
    marketSummary,
    bids,
  };
}

export function buildCommitBidResponse({ sos, winningBid }) {
  return {
    success: true,
    message: `Deal Done! ${winningBid.providerName} locked at $${winningBid.bidPrice} CAD and is on the way!`,
    winningBid,
    sos,
  };
}
