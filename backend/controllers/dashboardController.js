import * as DashboardModel from '../models/dashboardModel.js';
import { round2, round3 } from '../utils/math.js';
import { optionalPositiveInt } from '../middleware/validate.js';

export async function getSummary(req, res) {
  const branchId = optionalPositiveInt(req.query.branchId);
  const period = String(req.query.period || 'month');
  const today = new Date().toISOString().slice(0, 10);

  let dateFrom = today;
  if (period === 'week') {
    dateFrom = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  } else if (period === 'month') {
    dateFrom = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  } else if (period === 'year') {
    dateFrom = new Date(Date.now() - 365 * 86400000).toISOString().slice(0, 10);
  } else if (req.query.dateFrom) {
    dateFrom = String(req.query.dateFrom);
  }
  const dateTo = req.query.dateTo ? String(req.query.dateTo) : today;

  const metrics = await DashboardModel.getDashboardSummaryMetrics({ branchId, today, dateFrom, dateTo });

  const goldOrnaments = metrics.ornamentStock.find((x) => x.metal_name === 'Gold');
  const silverOrnaments = metrics.ornamentStock.find((x) => x.metal_name === 'Silver');
  const goldBullion = metrics.bullionMetalStock.find((x) => x.metal_name === 'Gold');
  const silverBullion = metrics.bullionMetalStock.find((x) => x.metal_name === 'Silver');

  const totalGoldStockGm = round3((goldOrnaments?.net_weight || 0) + (goldBullion?.gross_weight || 0));
  const totalSilverStockGm = round3((silverOrnaments?.net_weight || 0) + (silverBullion?.gross_weight || 0));
  const totalStockValue = round2(
    metrics.ornamentStock.reduce((s, x) => s + Number(x.market_value || 0), 0) +
      metrics.bullionMetalStock.reduce((s, x) => s + Number(x.cost_value || 0), 0) +
      Number(metrics.stoneStockVal?.total_value || 0)
  );

  res.json({
    kpis: {
      todaySales: round2(metrics.todaySales?.total || 0),
      todayBills: Number(metrics.todaySales?.bills || 0),
      todayCustomers: Number(metrics.todaySales?.customers || 0),
      periodSales: round2(metrics.periodSales?.total || 0),
      periodBills: Number(metrics.periodSales?.bills || 0),
      periodProfit: round2(metrics.periodProfit?.profit || 0),
      periodPurchases: round2(metrics.todayPurchases?.total || 0),
      todayCollection: round2(metrics.todayCollection?.total || 0),
      goldStockGm: totalGoldStockGm,
      silverStockGm: totalSilverStockGm,
      diamondStockCt: round2(metrics.stoneStockVal?.total_ct || 0),
      totalStockValue,
      receivables: round2(metrics.receivables?.total || 0),
      payables: round2(metrics.payables?.total || 0),
      pendingRepairs: Number(metrics.pendingRepairs?.cnt || 0),
      karigarGoldOutstandingGm: round3(metrics.karigarOutstanding?.metal_gm || 0),
      karigarCashOutstanding: round2(metrics.karigarOutstanding?.cash || 0),
      pendingHallmarks: Number(metrics.pendingHallmarks?.cnt || 0),
      pendingApprovals: Number(metrics.pendingApprovals?.cnt || 0),
      lowStockCount: metrics.lowStockCategories.length,
    },
    lowStockCategories: metrics.lowStockCategories,
    charts: {
      salesByMetal: metrics.salesByMetal,
      salesByCategory: metrics.salesByCategory,
      branchPerformance: metrics.branchPerformance,
      dailyTrend: metrics.dailyTrend,
    },
    recentOrnaments: metrics.recentOrnaments,
  });
}
